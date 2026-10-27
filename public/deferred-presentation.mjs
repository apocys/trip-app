/** Authority must be revoked by the caller before queueing presentation.
 * Each controller gets its own cancellable task so another edit can interleave. */
export function createDeferredPresentation(steps,{delayMs=250,setTimer=globalThis.setTimeout.bind(globalThis),clearTimer=globalThis.clearTimeout.bind(globalThis),requestIdle=globalThis['requestIdleCallback']?.bind(globalThis),cancelIdle=globalThis['cancelIdleCallback']?.bind(globalThis),onError=error=>console.error(error)}={}){
 let timer=null,idle=null,revision=0,next=0,pending=false;
 function cancel(){revision++;if(timer!==null)clearTimer(timer);if(idle!==null)cancelIdle?.(idle);timer=null;idle=null;pending=false;}
 function schedule(delay,current){
  timer=setTimer(()=>{
   if(current!==revision)return;timer=null;
   const run=()=>{
    if(current!==revision)return;idle=null;
    const step=steps[next++];try{step();}catch(error){onError(error);}
    if(current!==revision)return;
    if(next<steps.length)schedule(0,current);else pending=false;
   };
   if(requestIdle)idle=requestIdle(run,{timeout:1000});else run();
  },delay);
 }
 function queue(){cancel();if(!steps.length)return;pending=true;next=0;schedule(delayMs,revision);}
 function expedite(){if(!pending)return;const position=next;cancel();pending=true;next=position;schedule(0,revision);}
 return {queue,cancel,expedite};
}
