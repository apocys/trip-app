import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdir,lstat,readdir,readFile,copyFile,writeFile,rename,symlink,readlink,rm,realpath} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const roots=['public','shared','server'];
const legacyOperatorScripts=['init-provider-budget.mjs','init-google-venue-admissions.mjs','provider-preflight.mjs','shared-host-check.mjs','shared-host-release.mjs','shared-host-proxy.mjs'];
const operatorScripts=[...legacyOperatorScripts,'admin-setup.mjs'];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
async function hashFile(filename){const hash=createHash('sha256');for await(const bytes of createReadStream(filename))hash.update(bytes);return hash.digest('hex');}
async function statOrNull(filename){try{return await lstat(filename);}catch(error){if(error.code==='ENOENT')return null;throw error;}}
async function privateDirectory(filename){
 const existing=await statOrNull(filename);
 if(!existing)await mkdir(filename,{mode:0o700});
 const stats=await lstat(filename);
 if(!stats.isDirectory()||stats.isSymbolicLink()||stats.uid!==process.getuid()||(stats.mode&0o077)!==0)throw new Error('Deployment directories must be owned, private directories.');
}
async function filesBelow(root,relative){
 const filename=path.join(root,relative),stats=await lstat(filename);
 if(stats.isSymbolicLink())throw new Error('Release inputs must not contain symbolic links.');
 if(stats.isFile())return[relative];
 if(!stats.isDirectory())throw new Error('Release inputs must contain only files and directories.');
 const names=(await readdir(filename)).sort(),result=[];
 for(const name of names){if(name.startsWith('.'))throw new Error('Hidden release inputs are prohibited.');result.push(...await filesBelow(root,path.join(relative,name)));}
 return result;
}
export async function runtimeFiles(source,schema=2){
 if(![1,2].includes(schema))throw new Error('Unsupported release schema.');
 const result=['package.json'];
 for(const root of roots)result.push(...await filesBelow(source,root));
 for(const script of schema===1?legacyOperatorScripts:operatorScripts){const filename=path.join('scripts',script);if(!(await lstat(path.join(source,filename))).isFile())throw new Error('Operator script is not a regular file.');result.push(filename);}
 result.push('deployment/shared-host/caddy-route.json');
 for(const filename of result){const stats=await lstat(path.join(source,filename));if(!stats.isFile()||stats.isSymbolicLink())throw new Error('Release inputs must be regular files.');if(/^(server|shared)\//.test(filename)&&!filename.endsWith('.mjs')&&!filename.endsWith('.md'))throw new Error('Provider state and configuration are prohibited in runtime source directories.');}
 return result.sort();
}
async function manifestFor(source,commit,schema=2){
 if(!/^[a-f0-9]{40}$/.test(commit))throw new Error('A full source commit is required.');
 const files={};for(const filename of await runtimeFiles(source,schema))files[filename]=await hashFile(path.join(source,filename));
 return{schema,commit,runtimeSha256:sha(JSON.stringify(files)),files};
}
const releaseId = manifest => `${manifest.commit.slice(0,12)}-${manifest.runtimeSha256.slice(0,16)}`;
async function directories(root){
 await privateDirectory(root);for(const sub of ['releases','shared','shared/state'])await privateDirectory(path.join(root,sub));
}
export async function verifyRelease(release,{expectedId=path.basename(path.resolve(release))}={}){
 const stats=await lstat(release);if(!stats.isDirectory()||stats.isSymbolicLink())throw new Error('Release must be a real directory.');
 const inventory=await filesBelow(release,'');
 const manifest=JSON.parse(await readFile(path.join(release,'release.json'),'utf8'));
 if(![1,2].includes(manifest.schema))throw new Error('Unsupported release schema.');
 const actual=await manifestFor(release,manifest.commit,manifest.schema);
 if(manifest.runtimeSha256!==actual.runtimeSha256||JSON.stringify(manifest.files)!==JSON.stringify(actual.files))throw new Error('Release fingerprint mismatch.');
 if(expectedId!==releaseId(manifest))throw new Error('Release identity differs from its selected directory.');
 const expectedFiles=[...Object.keys(actual.files),'release.json'].sort();
 if(JSON.stringify(inventory.sort())!==JSON.stringify(expectedFiles))throw new Error('Release contains unexpected files.');
 return manifest;
}
/** Copy only the runtime allowlist. Shared provider state is never copied or reset. */
export async function stageRelease(source,root,commit){
 source=path.resolve(source);root=path.resolve(root);
 if(root===source)throw new Error('Deployment state must be outside the source root.');
 for(const entry of roots)if(root===path.join(source,entry)||root.startsWith(path.join(source,entry)+path.sep))throw new Error('Deployment state must be outside public runtime inputs.');
 await directories(root);
 const manifest=await manifestFor(source,commit),id=releaseId(manifest);
 const destination=path.join(root,'releases',id),staging=path.join(root,'releases',`.stage-${randomUUID()}`);
 if(await statOrNull(destination)){const existing=await verifyRelease(destination);if(existing.runtimeSha256!==manifest.runtimeSha256)throw new Error('An immutable release already exists with different bytes.');return{id,release:destination,...manifest};}
 await mkdir(staging,{mode:0o700});
 try{
  for(const filename of Object.keys(manifest.files)){const target=path.join(staging,filename);await mkdir(path.dirname(target),{recursive:true,mode:0o700});await copyFile(path.join(source,filename),target);}
  await writeFile(path.join(staging,'release.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
  await verifyRelease(staging,{expectedId:id});await rename(staging,destination);
 }catch(error){await rm(staging,{recursive:true,force:true});throw error;}
 return{id,release:destination,...manifest};
}
async function managedLink(root,name){
 const filename=path.join(root,name),stats=await statOrNull(filename);if(!stats)return null;
 if(!stats.isSymbolicLink())throw new Error('Activation links must be symbolic links.');
 const target=await readlink(filename);
 if(!/^releases\/[a-f0-9]{12}-[a-f0-9]{16}$/.test(target))throw new Error('Activation link is not an owned release.');
 return target;
}
async function replaceLink(root,name,target){const temporary=path.join(root,`.${name}-${randomUUID()}`);try{await symlink(target,temporary);await rename(temporary,path.join(root,name));}finally{await rm(temporary,{force:true});}}
/** Activation changes release links only. Stop/start and readiness checks remain explicit. */
export async function activateRelease(root,id,{allowLegacyBaseConfigRollback=false}={}){
 root=path.resolve(root);if(!/^[a-f0-9]{12}-[a-f0-9]{16}$/.test(id))throw new Error('Invalid release identity.');
 await directories(root);const target=`releases/${id}`,manifest=await verifyRelease(path.join(root,target));
 const current=await managedLink(root,'current');await managedLink(root,'previous');
 if(current&&current!==target){
  const active=await verifyRelease(path.join(root,current));
  if(active.schema===2&&manifest.schema===1&&!allowLegacyBaseConfigRollback)throw new Error('Legacy runtime ignores owner settings. Reconcile the effective base configuration before an explicitly reviewed legacy rollback.');
  await replaceLink(root,'previous',current);
 }
 await replaceLink(root,'current',target);return{id,runtimeSha256:manifest.runtimeSha256,previous:current};
}

const invocation=process.argv[1]?await realpath(process.argv[1]).catch(()=>null):null;
if(invocation&&import.meta.url===pathToFileURL(invocation).href){
 try{
  const [command,...args]=process.argv.slice(2);let result;
  if(command==='stage'&&args.length===3)result=await stageRelease(...args);
  else if(command==='verify'&&args.length===1)result=await verifyRelease(args[0]);
  else if(command==='activate'&&args.length===2)result=await activateRelease(...args);
  else if(command==='activate-legacy-reviewed'&&args.length===2)result=await activateRelease(args[0],args[1],{allowLegacyBaseConfigRollback:true});
  else throw new Error('Usage: stage SOURCE PRIVATE_APP_ROOT FULL_COMMIT | verify RELEASE | activate PRIVATE_APP_ROOT RELEASE_ID | activate-legacy-reviewed PRIVATE_APP_ROOT RELEASE_ID');
  console.log(JSON.stringify(result,null,2));
 }catch(error){console.error(error.message);process.exitCode=1;}
}
