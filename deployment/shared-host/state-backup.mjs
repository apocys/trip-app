import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { chmod, copyFile, lstat, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function checkPrivateDirectory(directory) {
  const stat = await lstat(directory);
  if (!stat.isDirectory() || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0) {
    throw new Error('Use a private directory owned by the operator.');
  }
}

// Walk only real entries. Manifest paths from disk never select what is copied.
async function inventory(directory, destination, relative = '') {
  const current = path.join(directory, relative);
  await checkPrivateDirectory(current);
  const entries = [];
  for (const name of (await readdir(current)).sort()) {
    const entry = path.join(relative, name);
    const source = path.join(directory, entry);
    const target = destination && path.join(destination, entry);
    const stat = await lstat(source);
    if (stat.isDirectory()) {
      if (target) await mkdir(target, {mode: 0o700});
      entries.push([entry, 'directory'], ...await inventory(directory, destination, entry));
    } else {
      if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0) {
        throw new Error('State must contain only private, owned regular files and directories.');
      }
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(source)) hash.update(chunk);
      entries.push([entry, hash.digest('hex')]);
      if (target) {
        await copyFile(source, target);
        await chmod(target, 0o600);
      }
    }
  }
  return entries;
}

export async function copyPrivateState(action, input, outputParent) {
  if (!['backup', 'restore-drill'].includes(action)) throw new Error('Unknown operation.');
  await checkPrivateDirectory(input);
  await checkPrivateDirectory(outputParent);
  const source = await realpath(input);
  const parent = await realpath(outputParent);
  if (parent === source || parent.startsWith(source + path.sep)) throw new Error('Destination must be outside the input directory.');
  const restoring = action === 'restore-drill';
  const privateState = restoring ? path.join(source, 'shared') : source;
  let expected;
  if (restoring) {
    const manifest = path.join(source, 'inventory.json');
    const stat = await lstat(manifest);
    if (!stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0) {
      throw new Error('Invalid backup inventory.');
    }
    const parsed = JSON.parse(await readFile(manifest, 'utf8'));
    if (parsed.version !== 1 || !Array.isArray(parsed.entries)) throw new Error('Invalid backup inventory.');
    expected = JSON.stringify(parsed.entries);
  }
  const result = await mkdtemp(path.join(parent, restoring ? 'restore-drill-' : 'backup-'));
  try {
    const target = path.join(result, 'shared');
    await mkdir(target, {mode: 0o700});
    const entries = await inventory(privateState, target);
    const copied = JSON.stringify(entries);
    if ((restoring && expected !== copied) ||
        copied !== JSON.stringify(await inventory(target)) ||
        copied !== JSON.stringify(await inventory(privateState))) {
      throw new Error('State changed or differs from its private inventory.');
    }
    if (!restoring) {
      // A snapshot is complete only once the verified inventory exists.
      await writeFile(path.join(result, 'inventory.json'), JSON.stringify({version: 1, entries}), {flag:'wx', mode:0o600});
    }
    return result;
  } catch (error) {
    await rm(result, {recursive: true, force: true});
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    if (process.argv.length !== 5) throw new Error('Invalid arguments.');
    console.log(await copyPrivateState(...process.argv.slice(2)));
  } catch {
    console.error('Private state operation failed. Check permissions, free space, source stability and backup integrity.');
    process.exitCode = 1;
  }
}
