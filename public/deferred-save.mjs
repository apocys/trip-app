/** Keep validated storage work outside active typing; explicit lifecycle saves can still flush. */
export function createDeferredSave(save,{delayMs=750,setTimer=globalThis.setTimeout.bind(globalThis),clearTimer=globalThis.clearTimeout.bind(globalThis),requestIdle=globalThis['requestIdleCallback']?.bind(globalThis),cancelIdle=globalThis['cancelIdleCallback']?.bind(globalThis)}={}){
 let timer=null,idle=null,revision=0,pending=false;
 function cancel(){revision++;if(timer!==null)clearTimer(timer);if(idle!==null)cancelIdle?.(idle);timer=null;idle=null;pending=false;}
 function queue(){
  cancel();pending=true;const current=revision;
  timer=setTimer(()=>{
   timer=null;if(current!==revision)return;
   const run=()=>{if(current!==revision)return;idle=null;pending=false;save();};
   if(requestIdle)idle=requestIdle(run,{timeout:1500});else run();
  },delayMs);
 }
 function flush(){if(!pending)return;cancel();save();}
 return {queue,cancel,flush};
}
