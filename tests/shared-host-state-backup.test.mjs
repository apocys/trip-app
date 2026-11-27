import test from 'node:test';
import assert from 'node:assert/strict';
import {chmod, mkdir, mkdtemp, readFile, readdir, rm, stat, symlink, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {copyPrivateState} from '../deployment/shared-host/state-backup.mjs';

async function fixture(t) {
  const root=await mkdtemp(path.join(os.tmpdir(),'milo-state-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const source=path.join(root,'shared'), store=path.join(root,'backups');
  for(const directory of [source,store,path.join(source,'state'),path.join(source,'admin')]) await mkdir(directory,{mode:0o700});
  await writeFile(path.join(source,'production.env'),'TEST ONLY',{mode:0o600});
  await writeFile(path.join(source,'state','usage.json'),'{"spent":12}',{mode:0o600});
  return {source,store};
}
test('a private offline backup restores exact state to a fresh drill directory and preserves live counters',async t=>{
  const {source,store}=await fixture(t);
  const copy=await copyPrivateState('backup',source,store);
  await writeFile(path.join(source,'state','usage.json'),'{"spent":15}');
  const drill=await copyPrivateState('restore-drill',copy,store);
  const restored=path.join(drill,'shared');
  assert.equal(await readFile(path.join(restored,'state','usage.json'),'utf8'),'{"spent":12}');
  assert.equal(await readFile(path.join(source,'state','usage.json'),'utf8'),'{"spent":15}');
  assert.equal(await readFile(path.join(restored,'production.env'),'utf8'),'TEST ONLY');
  assert.equal((await stat(path.join(restored,'production.env'))).mode & 0o777,0o600);
  assert.equal((await stat(path.join(restored,'admin'))).mode & 0o777,0o700);
  await writeFile(path.join(copy,'shared','state','usage.json'),'{}');
  await assert.rejects(()=>copyPrivateState('restore-drill',copy,store),/inventory/);
  assert.equal((await readdir(store)).length,2);
});
test('backup rejects nested destinations, unsafe state entries and public storage without leaving partial copies',async t=>{
  const {source,store}=await fixture(t);
  await assert.rejects(()=>copyPrivateState('backup',source,source),/outside/);
  await symlink(store,path.join(source,'external'));
  await assert.rejects(()=>copyPrivateState('backup',source,store),/regular/);
  assert.deepEqual(await readdir(store),[]);
  await chmod(store,0o755);
  await assert.rejects(()=>copyPrivateState('backup',source,store),/private directory/);
});
