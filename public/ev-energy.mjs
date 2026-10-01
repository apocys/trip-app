export const EV_ENERGY_SOURCE='https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/';
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const uuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const plugs=['ccs','type2','chademo','schuko','type1','type3','tesla_ccs','tesla_suc','ccs1','nacs'];
const at=value=>typeof value==='string'?Date.parse(value):NaN;
const human=value=>typeof value==='string'&&value.trim()&&value.length<=240&&!/[\u0000-\u001f\u007f]/.test(value)&&!uuid(value);
const point=value=>value&&typeof value.label==='string'&&value.label.trim()&&value.label.length<=240&&!/[\u0000-\u001f\u007f]/.test(value.label)&&Array.isArray(value.coordinates)&&value.coordinates.length===2&&value.coordinates.every(Number.isFinite)&&Math.abs(value.coordinates[0])<=180&&Math.abs(value.coordinates[1])<=90;
const sameCoordinates=(a,b)=>point(a)&&point(b)&&a.coordinates.every((value,i)=>value===b.coordinates[i]);
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
const decimal=value=>{if(typeof value!=='number'||!Number.isFinite(value)||value<0)return null;const text=String(value);if(!/^\d+(?:\.\d{1,15})?$/.test(text))return null;const [whole,fraction='']=text.split('.');return {units:BigInt(whole+fraction),scale:10n**BigInt(fraction.length)};};
const milli=value=>{const parsed=decimal(value);if(!parsed)return null;const scaled=parsed.units*1000n;if(scaled%parsed.scale)return null;const result=Number(scaled/parsed.scale);return Number.isSafeInteger(result)&&result>0&&result<=500000?result:null;};
export const evEnergySourceKey=source=>JSON.stringify([source.sessionToken,source.tariffId,source.plug,source.powerKw]);

/** Tickets retain their original deadline; no result refresh extends a selected session. */
export function evEnergySourceExpiry(source,{now=Date.now()}={}){
 const observed=at(source?.observedAt),expiry=Math.min(source?.expiresAt,observed+600000);
 if(!token(source?.sessionToken)||!uuid(source?.tariffId)||!uuid(source?.vehicleId)||!plugs.includes(source?.plug)||!Number.isFinite(source?.powerKw)||source.powerKw<=0||source.powerKw>1500||source?.sourceUrl!==EV_ENERGY_SOURCE||!human(source?.vehicleLabel)||!point(source?.point)||!Number.isFinite(source?.socStart)||!Number.isFinite(source?.socEnd)||source.socStart<0||source.socEnd>100||source.socStart>=source.socEnd||!decimal(source.socStart)||!decimal(source.socEnd)||!Number.isInteger(source?.startTimeMinutes)||source.startTimeMinutes<0||source.startTimeMinutes>1439||!Number.isSafeInteger(source?.purchaseMilliUnits)||source.purchaseMilliUnits<=0||source.purchaseMilliUnits>500000||!Number.isSafeInteger(source?.durationSeconds)||source.durationSeconds<=0||source.durationSeconds>86400||source.durationSeconds%60||!Number.isSafeInteger(source?.sessionCents)||source.sessionCents<0||source.sessionCents>10000000||!Number.isFinite(observed)||observed>now||!Number.isFinite(expiry)||expiry<=now)throw new TypeError('ev-source');
 return expiry;
}

/** Only priced whole sessions with opaque server proof enter the bounded in-memory collector. */
export function retainEvEnergyResults(records,data,{now=Date.now()}={}){
 const retained=(Array.isArray(records)?records:[]).filter(row=>row.expiry>now).slice(-24).map(row=>structuredClone(row));
 if(!data||data.status!=='ready'||data.sourceUrl!==EV_ENERGY_SOURCE||!token(data.sessionToken)||!point(data.sessionPoint)||!Array.isArray(data.offers)||retained.some(row=>row.sessionToken===data.sessionToken))return retained;
 const sources=[],seen=new Set();
 for(const offer of data.offers.slice(0,40)){
  if(data.offers.filter(row=>row?.tariffId===offer?.tariffId).length!==1||offer?.currency!=='EUR'||offer.startTimeMinutes!==data.startTimeMinutes||!Array.isArray(offer.pointEstimates))continue;
  for(const estimate of offer.pointEstimates.slice(0,40)){
   if(sources.length>=40)break;
   if(offer.pointEstimates.filter(row=>row?.plug===estimate?.plug&&row?.powerKw===estimate?.powerKw).length!==1||estimate?.sessionEstimateAvailable!==true||estimate.isAveragePrice!==false||estimate.noPriceReason)continue;
   const quantity=milli(estimate.energyKwh),duration=estimate.durationMinutes;
   if(quantity===null||!Number.isInteger(duration)||duration<=0||duration>1440)continue;
   const source={sessionToken:data.sessionToken,stationId:data.stationId,tariffId:offer.tariffId,plug:estimate.plug,powerKw:estimate.powerKw,vehicleId:data.vehicleId,vehicleLabel:typeof data.sessionVehicleLabel==='string'?data.sessionVehicleLabel.slice(0,240):'',point:structuredClone(data.sessionPoint),socStart:data.socStart,socEnd:data.socEnd,startTimeMinutes:data.startTimeMinutes,purchaseMilliUnits:quantity,durationSeconds:duration*60,sessionCents:estimate.sessionCents,observedAt:data.observedAt,expiresAt:at(data.sessionExpiresAt),sourceUrl:EV_ENERGY_SOURCE,tariffLabel:typeof offer.name==='string'?offer.name.slice(0,240):''};
   try{source.expiresAt=evEnergySourceExpiry(source,{now});}catch{continue;}
   const key=evEnergySourceKey(source);if(seen.has(key))continue;seen.add(key);sources.push(source);
  }
 }
 if(sources.length)retained.push({sessionToken:data.sessionToken,expiry:Math.max(...sources.map(source=>source.expiresAt)),sources});return retained.slice(-24);
}
export function evEnergyOptions(records,stop,kind,{now=Date.now()}={}){
 if(kind!=='ev')return [];
 return (Array.isArray(records)?records:[]).flatMap(row=>row.sources??[]).filter(source=>{try{evEnergySourceExpiry(source,{now});return sameCoordinates(source.point,stop?.point);}catch{return false;}}).map(source=>freeze({...structuredClone(source),point:structuredClone(stop.point),stopKind:stop.kind}));
}
export function selectEvEnergySource(source,stop,kind,{now=Date.now()}={}){
 const selected=structuredClone(source);selected.stopKind=stop?.kind;if(!evEnergySourceMatches(selected,stop,kind,{now}))throw new TypeError('ev-source');return freeze(selected);
}
export function evEnergySourceMatches(source,stop,kind,{now=Date.now()}={}){
 try{evEnergySourceExpiry(source,{now});return kind==='ev'&&sameCoordinates(source.point,stop?.point)&&source.point.label===stop.point.label&&source.stopKind===stop.kind&&['break','stay'].includes(stop.kind);}catch{return false;}
}
export function evEnergyDraftExpiry(draft,{now=Date.now()}={}){
 const selected=(draft?.stops??[]).flatMap(row=>row.offers??[]).filter(offer=>offer.sourceMode==='ev-session');return selected.length?Math.min(...selected.map(offer=>evEnergySourceExpiry(offer.evSource,{now}))):null;
}
/** Capacity remains a user input. SOC projections must resolve to exact whole Wh. */
export function evEnergySessionInventory(source,capacityMilliUnits){
 if(!Number.isSafeInteger(capacityMilliUnits)||capacityMilliUnits<=0)return null;
 const start=decimal(source?.socStart),end=decimal(source?.socEnd);if(!start||!end)return null;
 const inventory=value=>{const amount=BigInt(capacityMilliUnits)*value.units,scale=value.scale*100n;return amount%scale?null:Number(amount/scale);};
 const from=inventory(start),to=inventory(end);return from!==null&&to!==null&&to-from===source.purchaseMilliUnits?{fromMilliUnits:from,purchaseMilliUnits:to-from}:null;
}
export function projectEvEnergySelection(stop,offer,kind,extraCostCents,{now=Date.now()}={}){
 if(!evEnergySourceMatches(offer.evSource,stop,kind,{now})||offer.compatible!==true||offer.eligible!==true||extraCostCents!==null&&(!Number.isSafeInteger(extraCostCents)||extraCostCents<0||extraCostCents>1000000000))throw new TypeError('ev-source');
 const source=offer.evSource;return {stopId:stop.id,offerId:offer.id,sessionToken:source.sessionToken,tariffId:source.tariffId,plug:source.plug,powerKw:source.powerKw,vehicleId:source.vehicleId,compatible:true,eligible:true,extraCostCents};
}
