import {chargingStationPoint} from './charging-search.mjs';
const dense=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,i)=>Object.hasOwn(value,i)).every(Boolean);
const samePoint=(a,b)=>a?.label===b?.label&&dense(a?.coordinates)&&dense(b?.coordinates)&&a.coordinates.length===2&&b.coordinates.length===2&&a.coordinates.every((v,i)=>Number.isFinite(v)&&v===b.coordinates[i]);
const instant=value=>{if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return NaN;const time=Date.parse(value);return Number.isFinite(time)&&new Date(time).toISOString()===value?time:NaN;};

/** Detached, exact existing-stop selector. Never infer a station or a road prefix. */
export function captureEvArrival(current,station,{now=Date.now()}={}){
 try{
  const snapshot=current?.snapshot,journey=current?.journey,energy=journey?.energy,context=journey?.context,point=chargingStationPoint(station);
  const fetched=instant(snapshot?.result?.fetchedAt),expires=Math.min(instant(current?.sourceExpiry),instant(snapshot?.result?.quoteExpiresAt),fetched+900000),stationAt=instant(station?.fetchedAt);
  if(!point||current?.energyDraft?.joint!==true||snapshot?.result?.status!=='ready'||snapshot.result.dataMode!=='provider-reference'||!Number.isFinite(expires)||expires<=now||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(stationAt)||stationAt>now||stationAt+600000<=now||energy?.vehicle?.kind!=='ev'||!Number.isSafeInteger(energy.vehicle.capacityMilliUnits)||energy.vehicle.capacityMilliUnits<=0||energy.vehicle.capacityMilliUnits>1000000000||!dense(energy.routeIds)||energy.routeIds.length!==1||energy.routeIds[0]!==snapshot.selectedRouteId||energy.quoteToken!==snapshot.result.quoteToken||typeof energy.quoteToken!=='string'||!/^[A-Za-z0-9_-]{32,200}$/.test(energy.quoteToken)||!dense(snapshot.result.routes)||snapshot.result.routes.filter(route=>route?.id===snapshot.selectedRouteId).length!==1||!dense(snapshot.result.waypoints)||snapshot.result.waypoints.length!==snapshot.stops?.length||Object.hasOwn(energy,'evSessions')||Object.hasOwn(energy,'fuelPrices')||!dense(snapshot.stops)||snapshot.stops.length>8||!dense(context?.stops)||!dense(energy.stops)||context.stops.length!==snapshot.stops.length||energy.stops.length!==snapshot.stops.length)return null;
  if(new Set(snapshot.stops.map(stop=>stop?.id)).size!==snapshot.stops.length||!snapshot.stops.every((stop,index)=>stop?.id===context.stops[index]?.id&&stop.id===energy.stops[index]?.id&&samePoint(stop.point,snapshot.result.waypoints[index])&&samePoint(stop.point,context.stops[index]?.point)&&samePoint(stop.point,energy.stops[index]?.point)&&energy.stops[index]?.energyRequired===false&&dense(energy.stops[index]?.energyOffers)&&energy.stops[index].energyOffers.length===0))return null;
  const matches=snapshot.stops.filter(stop=>samePoint(stop.point,point));
  if(matches.length!==1||matches[0].kind!=='break'||context.stops.find(stop=>stop.id===matches[0].id)?.kind!=='break'||!/^([A-Za-z0-9][A-Za-z0-9_.:-]{0,99})$/.test(matches[0].id)||context.meals?.meals?.some(meal=>meal.stopId===matches[0].id)||typeof context.schedule?.timeZone!=='string')return null;
  new Intl.DateTimeFormat('en',{timeZone:context.schedule.timeZone});
  return {request:{journey:structuredClone(journey),stopId:matches[0].id},fingerprint:JSON.stringify(current),stationFingerprint:JSON.stringify(station),capacityMilliUnits:energy.vehicle.capacityMilliUnits,stopLabel:matches[0].point.label,timeZone:context.schedule.timeZone,roadExpiresAt:expires,expiresAt:Math.min(expires,stationAt+600000)};
 }catch{return null;}
}

/** Verify exact inventory and selected trip-clock minute rather than trusting rounded text. */
export function validateEvArrival(data,capture,{now=Date.now()}={}){
 try{
  const assessed=instant(data?.assessedAt),expires=instant(data?.quoteExpiresAt),arrival=instant(data?.arrivalInstant),start=instant(data?.chargingStartInstant);
  if(!capture||capture.expiresAt<=now||data?.status!=='ready'||data.fullProductReady!==false||data.payableQuote!==false||data.arrivalTariffVerified!==false||data.stopId!==capture.request.stopId||data.stopLabel!==capture.stopLabel||data.capacityMilliUnits!==capture.capacityMilliUnits||!Number.isSafeInteger(data.fromMilliUnits)||data.fromMilliUnits<0||data.fromMilliUnits>capture.capacityMilliUnits||typeof data.socStart!=='number'||!Number.isFinite(data.socStart)||data.socStart<0||data.socStart>100||!Number.isFinite(assessed)||assessed>now||assessed>expires||!Number.isFinite(expires)||expires<=now||expires>capture.roadExpiresAt||!Number.isFinite(arrival)||!Number.isFinite(start)||start<arrival||data.timeZone!==capture.timeZone||data.startTimePrecision!=='minute')return null;
  // Keep the exact decimal session contract; binary multiplication cannot prove Wh.
  const text=String(data.socStart);if(!/^\d+(?:\.\d+)?$/.test(text))return null;
  const [whole,fraction='']=text.split('.'),denominator=10n**BigInt(fraction.length),numerator=BigInt(whole+fraction);
  if(BigInt(data.fromMilliUnits)*100n*denominator!==BigInt(capture.capacityMilliUnits)*numerator)return null;
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:capture.timeZone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(start)).map(row=>[row.type,row.value]));
  const date=`${parts.year}-${parts.month}-${parts.day}`,time=`${parts.hour}:${parts.minute}`;
  if(data.localDate!==date||data.localTime!==time||data.startTimeMinutes!==Number(parts.hour)*60+Number(parts.minute))return null;
  return {socStart:text,startTime:time,localDate:date,timeZone:capture.timeZone,expiresAt:Math.min(expires,capture.expiresAt)};
 }catch{return null;}
}
