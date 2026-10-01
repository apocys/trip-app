/** Fixed-quantity fuel comparison. Toll changes, range and tank capacity remain unknown. */
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
function milli(value,min,max){
  if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max)throw new TypeError('Use a bounded quantity with at most three decimals.');
  const scaled=value*1000,rounded=Math.round(scaled);
  if(Math.abs(scaled-rounded)>1e-8)throw new TypeError('Use at most three decimals.');
  return rounded;
}
function metrics(route){
  if(!route||!integer(route.distanceMeters,0,50000000)||!integer(route.durationSeconds,0,31536000))throw new TypeError('Use whole provider road metrics.');
}
function round(numerator,denominator){
  const sign=numerator<0n?-1:1,absolute=numerator<0n?-numerator:numerator;
  const result=Number((absolute+denominator/2n)/denominator)*sign;
  if(!Number.isSafeInteger(result))throw new RangeError('Estimate exceeds integer cents.');
  return result===0?0:result;
}
/** Signed differences are intentional: the provider's via route may be shorter or faster. */
export function assessFuelDetour(baseline,candidate,options){
  metrics(baseline);metrics(candidate);
  const {stationId,stationPriceMilliEurosPerLitre:price,baselinePriceMilliEurosPerLitre:reference,valueOfTimeCentsPerHour:timeValue,maxExtraMinutes,serviceMinutes}=options??{};
  if(typeof stationId!=='string'||!stationId.trim()||stationId.length>100||!integer(price,1,9999)||!integer(reference,1,9999)||!integer(timeValue,0,100000)||!integer(maxExtraMinutes,0,180)||!integer(serviceMinutes,0,60))throw new TypeError('Invalid fuel comparison preferences.');
  const quantity=milli(options.litres,0.1,150),consumption=milli(options.consumptionPer100,0.001,50);
  const extraDistanceMeters=candidate.distanceMeters-baseline.distanceMeters,extraDrivingSeconds=candidate.durationSeconds-baseline.durationSeconds,extraSeconds=extraDrivingSeconds+serviceMinutes*60;
  const purchaseSavingsCents=round(BigInt(quantity)*BigInt(reference-price),10000n);
  const extraEnergyCents=round(BigInt(extraDistanceMeters)*BigInt(consumption)*BigInt(price),1000000000n);
  const fuelSavingsCents=purchaseSavingsCents-extraEnergyCents,timePenaltyCents=round(BigInt(extraSeconds)*BigInt(timeValue),3600n),benefitCents=fuelSavingsCents-timePenaltyCents;
  const withinTimeLimit=extraSeconds<=maxExtraMinutes*60;
  return {status:'ready',stationId,currency:'EUR',purchaseSavingsCents,extraEnergyCents,fuelSavingsCents,extraDistanceMeters,extraDrivingSeconds,extraSeconds,timePenaltyCents,benefitCents,withinTimeLimit,eligible:withinTimeLimit,totalTripCostCents:null,unknownComponents:['toll-difference'],scope:'selected-stations-fuel-and-time-only',
    assumptions:{litres:options.litres,consumptionPer100:options.consumptionPer100,baselinePriceMilliEurosPerLitre:reference,stationPriceMilliEurosPerLitre:price,valueOfTimeCentsPerHour:timeValue,serviceMinutes,maxExtraMinutes,priceBasis:'reported-station-price',referencePriceBasis:'user-input',referenceStopRoute:'not-modelled',referenceStopTime:'not-modelled',traffic:'not-modelled',range:'not-modelled',tankCapacity:'not-modelled'}};
}
/** Staying on the original route is the zero-benefit option; unknown results cannot win. */
export function rankFuelDetours(results){
  if(!Array.isArray(results)||results.length>3||results.some(item=>!item||typeof item.stationId!=='string')||new Set(results.map(item=>item.stationId)).size!==results.length)throw new TypeError('Compare at most three unique stations.');
  const ready=results.filter(item=>item.status==='ready'&&item.eligible===true&&Number.isSafeInteger(item.benefitCents)&&Number.isSafeInteger(item.extraSeconds));
  const ranked=[...ready].sort((a,b)=>b.benefitCents-a.benefitCents||a.extraSeconds-b.extraSeconds||(a.stationId<b.stationId?-1:a.stationId>b.stationId?1:0));
  const recommendedStationId=ranked[0]?.benefitCents>0?ranked[0].stationId:null;
  return {recommendedStationId,recommendation:recommendedStationId?'station':'stay-on-route',rankedStationIds:ranked.map(item=>item.stationId),scope:'selected-stations-fuel-and-time-only',totalTripCostCents:null,unknownStationIds:results.filter(item=>item.status!=='ready').map(item=>item.stationId)};
}
