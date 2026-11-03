import http from 'node:http';
import {createHash} from 'node:crypto';
import {readFile,lstat,realpath} from 'node:fs/promises';
import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {pathToFileURL} from 'node:url';

export const MANAGED_HOST='miloroute.spawnkit.ai';
export const MANAGED_ID='miloroute-staging-route-v1';
export const ROUTE_DIGEST='840ff50b7e686bd9834d781bdf288adc0b85d615398776db9b1b3905c606beea';
const ROUTES='/config/apps/http/servers/srv0/routes';
const ENABLED_TEXT='miloroute-staging-v1\n';

export function validateManagedRoute(route){
 const digest=createHash('sha256').update(JSON.stringify(route)).digest('hex');
 if(route?.['@id']!==MANAGED_ID||digest!==ROUTE_DIGEST)throw new Error('Managed route differs from its reviewed exact-host definition.');
 return route;
}
function matchingHost(pattern){
 if(typeof pattern!=='string')return false;
 if(pattern==='*')return true;
 const expression=pattern.toLowerCase().split('*').map(part=>part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[^.]+');
 return new RegExp(`^${expression}$`).test(MANAGED_HOST);
}
function touchesManagedRoute(value){
 if(!value||typeof value!=='object')return false;
 if(value['@id']===MANAGED_ID||Array.isArray(value.host)&&value.host.some(matchingHost))return true;
 return Object.values(value).some(touchesManagedRoute);
}
export function classifyRoutes(routes,expected){
 if(!Array.isArray(routes))throw new Error('Caddy route scope is invalid.');
 const matches=routes.filter(touchesManagedRoute);
 if(matches.length===0)return'absent';
 if(matches.length===1&&isDeepStrictEqual(matches[0],expected))return'present';
 return'conflict';
}
/** Use node:http: Caddy 2.6 supplies its ETag in HTTP trailers, not initial headers. */
/** @returns {Promise<{status:number,etag:string|null,json:any}>} */
export function loopbackJson({port,pathname,method='GET',body=undefined,etag=undefined,timeoutMs=3000},{requestImpl=http.request}={}){
 if(![2019,34193].includes(port)||!pathname.startsWith('/'))return Promise.reject(new Error('Invalid local administration request.'));
 return new Promise((resolve,reject)=>{
  const bytes=body===undefined?null:Buffer.from(JSON.stringify(body));
  const request=requestImpl({hostname:'127.0.0.1',port,path:pathname,method,agent:false,headers:{...(bytes?{'Content-Type':'application/json','Content-Length':bytes.length}:{}),...(etag?{'If-Match':etag}:{})}},response=>{
   let total=0;const chunks=[];
   response.on('data',chunk=>{total+=chunk.length;if(total>512*1024){response.destroy(new Error('Local metadata exceeds its bound.'));return;}chunks.push(chunk);});
   response.on('error',reject);
   response.on('end',()=>{
    try{const text=Buffer.concat(chunks).toString('utf8');resolve({status:response.statusCode,etag:response.headers.etag??response.trailers.etag??null,json:text?JSON.parse(text):null});}catch{reject(new Error('Local metadata is invalid.'));}
   });
  });
  const deadline=setTimeout(()=>request.destroy(new Error('Local administration timed out.')),timeoutMs);
  request.on('close',()=>clearTimeout(deadline));request.on('error',reject);if(bytes)request.write(bytes);request.end();
 });
}
export async function managedEnabled(root){
 const filename=path.join(root,'shared','managed.enabled');
 let stats;try{stats=await lstat(filename);}catch(error){if(error.code==='ENOENT')return false;throw error;}
 if(!stats.isFile()||stats.isSymbolicLink()||stats.uid!==process.getuid()||(stats.mode&0o077)!==0||stats.size>128)throw new Error('Managed enable flag must be an app-owned private file.');
 return await readFile(filename,'utf8')===ENABLED_TEXT;
}
/** One invocation issues at most one scoped mutation; it never replaces a server/config. */
export async function reconcileProxy({route,enabled,request=loopbackJson}){
 validateManagedRoute(route);
 if(!await enabled())return{status:'disabled',productionDurable:false};
 const live=await request({port:34193,pathname:'/api/health'});
 if(live.status!==200||live.json?.status!=='ok'||live.json?.scope!=='process-liveness'||live.json?.schemaVersion!==1)return{status:'app-unhealthy',productionDurable:false};
 const listen=await request({port:2019,pathname:'/config/apps/http/servers/srv0/listen'});
 if(listen.status!==200||!isDeepStrictEqual(listen.json,[':443']))return{status:'unexpected-server',productionDurable:false};
 const before=await request({port:2019,pathname:ROUTES});
 if(before.status!==200)return{status:'proxy-unavailable',productionDurable:false};
 const state=classifyRoutes(before.json,route);
 if(state==='conflict')return{status:'conflict',productionDurable:false};
 if(state==='present')return{status:'present',productionDurable:false};
 const identity=await request({port:2019,pathname:'/id/'+MANAGED_ID});
 if(identity.status===200)return{status:'conflict',productionDurable:false};
 if(identity.status!==404)return{status:'proxy-unavailable',productionDurable:false};
 if(typeof before.etag!=='string'||!/^"\/config\/apps\/http\/servers\/srv0\/routes [a-fA-F0-9]+"$/.test(before.etag))return{status:'missing-etag',productionDurable:false};
 const freshLive=await request({port:34193,pathname:'/api/health'});
 if(freshLive.status!==200||freshLive.json?.status!=='ok'||freshLive.json?.scope!=='process-liveness'||freshLive.json?.schemaVersion!==1)return{status:'app-unhealthy',productionDurable:false};
 if(!await enabled())return{status:'disabled',productionDurable:false};
 const inserted=await request({port:2019,pathname:ROUTES+'/0',method:'PUT',body:route,etag:before.etag});
 if(inserted.status===412)return{status:'concurrent-change',productionDurable:false};
 if(!Number.isInteger(inserted.status)||inserted.status<200||inserted.status>=300)return{status:'insert-failed',productionDurable:false};
 const after=await request({port:2019,pathname:ROUTES});
 if(after.status!==200||classifyRoutes(after.json,route)!=='present')return{status:'verification-failed',productionDurable:false};
 const remaining=after.json.filter(item=>!isDeepStrictEqual(item,route));
 return{status:isDeepStrictEqual(remaining,before.json)?'inserted':'inserted-concurrent-change',productionDurable:false};
}

const invocation=process.argv[1]?await realpath(process.argv[1]).catch(()=>null):null;
if(invocation&&import.meta.url===pathToFileURL(invocation).href){
 try{
  if(process.argv.length!==3||!path.isAbsolute(process.argv[2]))throw new Error('An absolute app root is required.');
  const route=JSON.parse(await readFile(new URL('../deployment/shared-host/caddy-route.json',import.meta.url),'utf8'));
  const result=await reconcileProxy({route,enabled:()=>managedEnabled(process.argv[2])});
  console.log(JSON.stringify({checkedAt:new Date().toISOString(),...result}));
  if(!['disabled','present','inserted'].includes(result.status))process.exitCode=1;
 }catch{console.error('Miloroute proxy reconciliation failed; no configuration dump was logged.');process.exitCode=1;}
}
