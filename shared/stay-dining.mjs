/** Dining and reviewed walking are busy time, never uninterrupted overnight rest. */
export function assessStayDining({events,restStartInstant,readyInstant,nextDepartureInstant,restSeconds}) {
 const epoch=value=>typeof value==='string'?Date.parse(value):NaN,ready=epoch(readyInstant),next=epoch(nextDepartureInstant),restStart=epoch(restStartInstant);
 const base={status:'unknown',issues:[],events:[],rest:null,accessBasis:'traveller-reviewed-walk',availability:'unknown'};
 if(!Number.isFinite(ready)||!Number.isFinite(next)||!Number.isFinite(restStart)||!Number.isSafeInteger(restSeconds)||restSeconds<0||!Array.isArray(events))return base;
 const occupied=[],rows=[];
 for(const event of events){
  const start=epoch(event.startInstant),end=epoch(event.endInstant),from=epoch(event.windowStartInstant),to=epoch(event.windowEndInstant),out=start-event.outboundSeconds*1000,back=end+event.returnSeconds*1000;
  if(![start,end,from,to,out,back].every(Number.isFinite)||![event.outboundSeconds,event.returnSeconds,event.minimumSeconds].every(value=>Number.isSafeInteger(value)&&value>=0))return base;
  if(end-start<event.minimumSeconds*1000)return {...base,status:'conflict',issues:['meal-too-short']};
  if(start<from||end>to)return {...base,status:'conflict',issues:['meal-outside-window']};
  if(out<ready||back>next)return {...base,status:'conflict',issues:['stay-dining-outside-stay']};
  occupied.push({start:out,end:back});rows.push({id:event.id,status:'fits',startInstant:event.startInstant,endInstant:event.endInstant,outboundStartInstant:new Date(out).toISOString(),returnEndInstant:new Date(back).toISOString(),timingOnly:true,accessBasis:'traveller-reviewed-walk',availability:'unknown'});
 }
 occupied.sort((a,b)=>a.start-b.start);
 if(occupied.some((row,index)=>index>0&&row.start<occupied[index-1].end))return {...base,status:'conflict',issues:['stay-dining-overlap']};
 const restEnd=restStart+restSeconds*1000;
 if(restStart<ready||restEnd>next||occupied.some(row=>restStart<row.end&&restEnd>row.start))return {...base,status:'conflict',issues:['overnight-rest-dining-conflict']};
 return {...base,status:'fits',events:rows,rest:{startInstant:restStartInstant,endInstant:new Date(restEnd).toISOString(),seconds:restSeconds,uninterrupted:true,userAssumption:true}};
}
