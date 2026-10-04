/** Deterministic public-shell binding; no network, secrets, dependencies or deployment. */
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
export function shellPaths(worker){
 const match=worker.match(/const SHELL = (\[.*?\]);/);
 const paths=JSON.parse(match?.[1].replaceAll("'",'"')??'null');
 if(!Array.isArray(paths)||!paths.length||paths.length!==new Set(paths).size||paths.some(url=>typeof url!=='string'||!/^\/(?!\/)[a-zA-Z0-9/_.-]*$/.test(url)||url.includes('..')))throw Error('Invalid shell paths.');
 return paths;
}
/** Common literal executable imports and document script/style/manifest links belong to the shell.
 * Computed runtime resource URLs remain a separately reviewed dependency boundary.
 */
export function verifyLiteralDependencies(url,text,paths){
 const specs=url.endsWith('.js')||url.endsWith('.mjs')?[...text.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/(?:\b(?:import|export)\s+(?:\{[^}]*\}|\*\s*(?:as\s+\w+)?|[\w$]+(?:\s*,\s*(?:\{[^}]*\}|\*\s+as\s+[\w$]+))?)\s+from\s*|\bimport\s*(?:\(\s*)?)['"]([^'"]+)['"]/g)].map(match=>match[1]):url==='/'||url==='/index.html'?[...text.matchAll(/<(?:script|link)\b[^>]*(?:src|href)=["']([^"']+)["']/g)].map(match=>match[1]):[];
 for(const spec of specs){const dependency=new URL(spec,'https://shell.test'+url);if(dependency.origin!=='https://shell.test'||!paths.includes(dependency.pathname))throw Error(`Unlisted shell dependency: ${url} -> ${spec}`);}
}
export async function shellManifest(root){
 const worker=await readFile(path.join(root,'public/sw.js'),'utf8'),assets={};
 const paths=shellPaths(worker);
 for(const url of paths){const bytes=await readFile(path.join(root,url.startsWith('/shared/')?url.slice(1):'public'+(url==='/'?'/index.html':url)));verifyLiteralDependencies(url,bytes.toString('utf8'),paths);assets[url]=digest(bytes);}
 return JSON.stringify({schemaVersion:1,assets},null,2)+'\n';
}
export async function refreshShell(root){
 const bytes=await shellManifest(root),release=digest(bytes),file=path.join(root,'public/sw.js'),worker=await readFile(file,'utf8');
 if(!/const RELEASE = '[^']+';/.test(worker))throw Error('Worker release binding is missing.');
 await writeFile(path.join(root,'public/shell-manifest.json'),bytes);
 const tag=worker.match(/const CACHE = '(miloroute-shell-v[0-9]+)(?:-[a-f0-9]+)?'/)?.[1];
 if(!tag)throw Error('Invalid production shell cache tag.');
 await writeFile(file,worker.replace(/const RELEASE = '[^']+';/,`const RELEASE = '${release}';`).replace(/const CACHE = '[^']+';/,`const CACHE = '${tag}-${release}';`));return release;
}
export async function verifyShell(root){
 const expected=await shellManifest(root),actual=await readFile(path.join(root,'public/shell-manifest.json'),'utf8'),worker=await readFile(path.join(root,'public/sw.js'),'utf8');
 if(!worker.match(/const CACHE = '[^']+'/)?.[0].includes(digest(actual))||actual!==expected||worker.match(/const RELEASE = '([^']+)'/)?.[1]!==digest(actual))throw Error('Public shell changed. Run npm run shell:refresh before verification/build.');
 return digest(actual);
}
