/** Continues one deliberate Easy request from a road to its matching stop context.
 * No polling, supplier calls or application of a plan occurs in this controller.
 */
export function createGuidedTripFlow({getContext,getSources,planRoad,onContinue,onState=(_state)=>{}}){
 let pending=null,sequence=0,destroyed=false;
 const context=()=>{try{const value=getContext();return value===null?null:JSON.stringify(value);}catch{return null;}};
 function finish(state){pending=null;onState(state);}
 function cancel(state='idle'){sequence++;if(pending)finish(state);}
 function refresh(){
  if(!pending||destroyed)return;
  if(context()!==pending.context){cancel('changed');return;}
  if(pending.phase!=='stops')return;
  let sources;try{sources=getSources();}catch{finish('inputs');return;}
  if(sources===null||sources===undefined){finish('inputs');return;}
  if(sources.sourceBusy)return;
  if(!sources?.areas||!Number.isFinite(sources.areas.expiry)||sources.areas.expiry<=Date.now()){finish('unavailable');return;}
  // Remove authority before invoking the host: synchronous redraws cannot reenter.
  pending=null;
  try{onState(onContinue(sources)===true?'ready':'inputs');}catch{onState('inputs');}
 }
 async function start(){
  if(destroyed)return false;
  const captured=context();cancel();
  if(captured===null){onState('inputs');return false;}
  const active={id:++sequence,context:captured,phase:'road'};pending=active;onState('routing');
  let result;try{result=await planRoad();}catch{result='failed';}
  if(pending!==active||destroyed)return false;
  if(context()!==active.context){cancel('changed');return false;}
  if(result!=='success'){finish(result==='cancelled'?'idle':'unavailable');return false;}
  active.phase='stops';onState('stops');refresh();return true;
 }
 return {start,refresh,cancel,revokeContext(){const active=Boolean(pending);sequence++;pending=null;return active;},destroy(){cancel();destroyed=true;}};
}
