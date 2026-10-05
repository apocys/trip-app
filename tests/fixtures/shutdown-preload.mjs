// TEST ONLY: actual entrypoint and filesystem, synthetic routing, no upstream calls.
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import path from 'node:path';
import {initializeProviderBudget} from '../../server/provider-budget.mjs';
const mode=process.env.TEST_SHUTDOWN_HOLD,filename=process.env.TRIP_PROVIDER_BUDGET_FILE;
await initializeProviderBudget(filename,{fairness:true});
let release,held=false;
const gate=new Promise(resolve=>{release=resolve;});
process.on('message',message=>{if(message==='release')release();});
const hold=async stage=>{if(held)return;held=true;process.send?.({stage});await gate;process.send?.({stage:'released'});};
const originalOpen=fs.open,originalRename=fs.rename,originalRmdir=fs.rmdir;
fs.open=async(...args)=>{
 const handle=await originalOpen(...args);
 if(['sync','sync-hang'].includes(mode)&&String(args[0]).includes('.tmp-')||mode==='directory-sync'&&String(args[0])===path.dirname(filename)){
  const sync=handle.sync.bind(handle);handle.sync=async()=>{await hold(mode);return sync();};
 }
 return handle;
};
fs.rename=async(...args)=>{if(['rename','rename-fail'].includes(mode)&&args[1]===filename){await hold(mode);if(mode==='rename-fail')throw Error('TEST ONLY rename failed');}return originalRename(...args);};
fs.rmdir=async(...args)=>{if(['lock-release','lock-fail','status-lock-fail'].includes(mode)&&args[0]===`${filename}.lock`){await hold(mode);if(['lock-fail','status-lock-fail'].includes(mode))throw Error('TEST ONLY lock release failed');}return originalRmdir(...args);};
syncBuiltinESMExports();
globalThis.fetch=async(_url,options)=>{
 process.send?.({stage:'supplier',aborted:options.signal.aborted});
 if(mode==='supplier'||mode==='hang')await hold('supplier-held');
 return Response.json({routes:[]});
};
if(mode==='hang'||mode==='sync-hang'){
 // TEST ONLY shorten the entrypoint's unchanged ten-second deadline.
 const timer=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>timer(fn,ms===10000?250:ms,...args);
}
