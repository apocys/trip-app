import {readFileSync,statSync} from 'node:fs';
import {resolve,relative,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const directory=dirname(fileURLToPath(import.meta.url));
export const RELEASED_ORIGINS=Object.freeze(JSON.parse(readFileSync(resolve(directory,'../released-origins.json'),'utf8')));
export function migrationOrigins(values,target){
 if(!Array.isArray(values)||values.length>4||new Set(values).size!==values.length||values.some(value=>!RELEASED_ORIGINS.includes(value)||value===target)||values.length&&!target)throw new Error('Migration sources must be distinct fixed released HTTPS origins, different from the configured target');
 return values.slice();
}
/** Package the existing normalizers with their relative module graph; no app entry point or network import. */
export function migrationModuleFiles(repo){
 const pending=['public/origin-migration.mjs'],seen=new Set();
 while(pending.length){const file=pending.pop();if(seen.has(file))continue;
  if(!/^(?:public|shared)\/[A-Za-z0-9_./-]+\.(?:mjs|js)$/.test(file)||file.split('/').includes('..')||file==='public/app.js')throw new Error('Unsupported migration module dependency');
  const absolute=resolve(repo,file);if(!statSync(absolute).isFile())throw new Error('Missing migration schema module');
  const text=readFileSync(absolute,'utf8');seen.add(file);
  for(const match of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['"]([^'"]+)['"]/g)){
   if(!match[1].startsWith('.'))throw new Error('Migration modules cannot import external code');
   pending.push(relative(repo,resolve(dirname(absolute),match[1])).replaceAll('\\','/'));
  }
 }
 return [...seen].sort();
}
