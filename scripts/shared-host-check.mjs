import {pathToFileURL} from 'node:url';

/** Bounded, metadata-only monitoring. This does not call trip providers. */
export async function checkDeployment(origin,{fetchImpl=fetch,timeoutMs=3000}={}) {
 const base=new URL(origin);
 if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw new Error('Use the loopback app origin.');
 const result={checkedAt:new Date().toISOString(),liveness:0,readiness:0,ready:false};
 for(const [key,path]of [['liveness','/api/health'],['readiness','/api/readiness']]){
  try{const response=await fetchImpl(new URL(path,base),{signal:AbortSignal.timeout(timeoutMs),redirect:'error'});result[key]=response.status;await response.body?.cancel();}catch{/* A status of zero records transport failure without logging private URLs. */}
 }
 result.ready=result.liveness===200&&result.readiness===200;
 return result;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const result=await checkDeployment(process.argv[2]);console.log(JSON.stringify(result));if(!result.ready)process.exitCode=1;}
 catch{console.error('Miloroute monitor configuration is invalid.');process.exitCode=1;}
}
