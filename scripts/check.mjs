import {verifyShell} from './shell-release-lib.mjs';
await verifyShell(process.cwd());
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
const roots=['public','server','shared','scripts','tests'];
const files=[];
async function collect(path) { for(const entry of await readdir(path,{withFileTypes:true})) {const file=join(path,entry.name);if(entry.isDirectory())await collect(file);else if(/\.(m?js|json|webmanifest)$/.test(file))files.push(file);} }
for(const root of roots)await collect(root);
const problems=[];
for(const file of files) {
  const source=await readFile(file,'utf8');
  if(/\.(json|webmanifest)$/.test(file)){try{JSON.parse(source);}catch{problems.push(`${file}: invalid JSON`);}continue;}
  const result=spawnSync(process.execPath,['--check',file],{encoding:'utf8'});
  if(result.status!==0)problems.push(`${file}: ${result.stderr.trim()}`);
  if(/\beval\s*\(|\bnew\s+Function\s*\(|document\.write\s*\(/.test(source))problems.push(`${file}: executable-string API requires review`);
  if(file.startsWith('public') && /(?:sk-proj-|ghp_)[A-Za-z0-9]{12,}/.test(source))problems.push(`${file}: possible credential in public code`);
}
if(problems.length){console.error(problems.join('\n'));process.exitCode=1;}else console.log(`Syntax, JSON and source-hygiene checks passed for ${files.length} files.`);
