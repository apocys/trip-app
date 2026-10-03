const zones=['Europe/Paris','Europe/Madrid','Europe/London','UTC'];
const minute=value=>Number.isInteger(value)&&value>=0&&value<1440;
const canonical=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
/** Independently replay the modeled minute; matching does not certify future tariffs. */
export function evSessionClockExpected(source,action,timeZone){
 if(!zones.includes(timeZone))throw new TypeError('ev-clock');
 const modeledStartTimeMinutes=source?.status==='estimated'&&minute(source.startTimeMinutes)?source.startTimeMinutes:null;
 let plannedStartTimeMinutes=null,localDate=null;
 if(canonical(action?.startInstant)){
  const fields=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(action.startInstant)).map(row=>[row.type,row.value]));
  plannedStartTimeMinutes=Number(fields.hour)*60+Number(fields.minute);localDate=`${fields.year}-${fields.month}-${fields.day}`;
 }
 return {status:modeledStartTimeMinutes===null||plannedStartTimeMinutes===null?'unchecked':modeledStartTimeMinutes===plannedStartTimeMinutes?'matched':'mismatched',modeledStartTimeMinutes,plannedStartTimeMinutes,localDate,timeZone,precision:'minute'};
}
/** Plan-specific estimate. Keep original source metadata separate from this price. */
export function evSessionActionPrice(source,action,timeZone){
 const clock=evSessionClockExpected(source,action,timeZone);
 if(clock.status==='matched')return {clock,costCents:source.costCents,unknownComponents:[...source.unknownComponents]};
 const costCents=source.extraCostCents??null;
 return {clock,costCents,unknownComponents:['charging-fees','arrival-tariff',...(costCents!==null?['session-price']:[]),...(source.extraCostCents===null?['extra-cost']:[])]};
}
export function evSessionClockCurrent(actual,expected){
 const keys=Object.keys(expected);
 return actual!==null&&typeof actual==='object'&&!Array.isArray(actual)&&Reflect.ownKeys(actual).length===keys.length&&keys.every(key=>actual[key]===expected[key]);
}
