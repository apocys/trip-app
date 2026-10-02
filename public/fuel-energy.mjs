import {fuelPriceSearchScope} from './fuel-search.mjs';
export const FUEL_ENERGY_SOURCE='https://www.prix-carburants.gouv.fr/rubrique/opendata/';
const grades=['E10','SP95','SP98','E85','Gazole'];
const token=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{32}$/.test(value);
const id=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(value);
const at=value=>typeof value==='string'?Date.parse(value):NaN;
const point=value=>value&&typeof value.label==='string'&&value.label.trim()&&value.label.length<=240&&!/[\u0000-\u001f\u007f]/.test(value.label)&&Array.isArray(value.coordinates)&&value.coordinates.length===2&&value.coordinates.every(Number.isFinite)&&Math.abs(value.coordinates[0])<=180&&Math.abs(value.coordinates[1])<=90;
const sameCoordinates=(a,b)=>point(a)&&point(b)&&a.coordinates.every((value,i)=>value===b.coordinates[i]);
const samePoint=(a,b)=>sameCoordinates(a,b)&&a.label===b.label;
const freeze=value=>{if(value&&typeof value==='object'){Object.freeze(value);Object.values(value).forEach(freeze);}return value;};
export const fuelEnergySourceKey=source=>JSON.stringify([source.fuelToken,source.stationId,source.fuel]);

/** Effective price lifetime is constrained by ticket, fetch age and reported price age. */
export function fuelEnergySourceExpiry(source,{now=Date.now()}={}){
 const fetched=at(source?.fetchedAt),observed=at(source?.observedAt),expiry=Math.min(source?.expiresAt,fetched+600000,observed+86400000);
 if(!token(source?.fuelToken)||!id(source?.stationId)||!grades.includes(source?.fuel)||source?.sourceUrl!==FUEL_ENERGY_SOURCE||!point(source?.point)||!Number.isSafeInteger(source?.priceMilliEurosPerLitre)||source.priceMilliEurosPerLitre<1||source.priceMilliEurosPerLitre>9999||!Number.isFinite(fetched)||!Number.isFinite(observed)||fetched>now||observed>now||!Number.isFinite(expiry)||expiry<=now)throw new TypeError('fuel-source');
 return expiry;
}

/** Fresh private source tickets only; later callbacks never mutate an existing ticket. */
export function retainFuelEnergyResults(records,data,{now=Date.now()}={}){
 const retained=(Array.isArray(records)?records:[]).filter(row=>row.expiry>now).slice(-24).map(row=>structuredClone(row));
 if(!data||data.status!=='ready'||!fuelPriceSearchScope(data)||data.reportedPricesOnly!==true||data.sourceUrl!==FUEL_ENERGY_SOURCE||!token(data.fuelToken)||!grades.includes(data.fuel)||!Array.isArray(data.eligibleStationIds)||!Array.isArray(data.stations)||retained.some(row=>row.fuelToken===data.fuelToken))return retained;
 const fetched=at(data.fetchedAt),ticketExpiry=at(data.fuelExpiresAt);
 if(!Number.isFinite(fetched)||fetched>now||!Number.isFinite(ticketExpiry)||Math.min(ticketExpiry,fetched+600000)<=now)return retained;
 const seen=new Set(),sources=[];
 for(const station of data.stations.slice(0,20)){
  if(!station||!id(station.id)||seen.has(station.id)||!data.eligibleStationIds.includes(station.id)||station.fuel!==data.fuel||station.sourceUrl!==FUEL_ENERGY_SOURCE||station.freshness!=='reported-within-24h'||station.stockStatus==='reported-shortage'||typeof station.address!=='string'||typeof station.city!=='string'||!station.address.trim()||!station.city.trim())continue;
  const source={fuelToken:data.fuelToken,stationId:station.id,fuel:station.fuel,point:{label:`${station.address.trim()}, ${station.city.trim()}`,coordinates:[station.coordinates?.lon,station.coordinates?.lat]},priceMilliEurosPerLitre:station.priceMilliEurosPerLitre,observedAt:station.observedAt,fetchedAt:station.fetchedAt,expiresAt:Math.min(ticketExpiry,fetched+600000),sourceUrl:FUEL_ENERGY_SOURCE};
  try{source.expiresAt=fuelEnergySourceExpiry(source,{now});}catch{continue;}seen.add(station.id);sources.push(source);
 }
 if(!sources.length)return retained;
 retained.push({fuelToken:data.fuelToken,expiry:Math.max(...sources.map(source=>source.expiresAt)),sources});return retained.slice(-24);
}

export function fuelEnergyOptions(records,stop,kind,{now=Date.now()}={}){
 if(!['petrol','diesel'].includes(kind))return [];
 return (Array.isArray(records)?records:[]).flatMap(row=>row.sources??[]).filter(source=>{try{fuelEnergySourceExpiry(source,{now});return sameCoordinates(source.point,stop?.point)&&(kind==='diesel'?source.fuel==='Gazole':source.fuel!=='Gazole');}catch{return false;}}).map(source=>freeze({...structuredClone(source),point:structuredClone(stop.point),stopKind:stop.kind}));
}
export function selectFuelEnergySource(source,stop,kind,{now=Date.now()}={}){
 const value=structuredClone(source);value.stopKind=stop?.kind;
 if(!fuelEnergySourceMatches(value,stop,kind,{now}))throw new TypeError('fuel-source');return freeze(value);
}
export function fuelEnergySourceMatches(source,stop,kind,{now=Date.now()}={}){
 try{fuelEnergySourceExpiry(source,{now});return samePoint(source.point,stop?.point)&&source.stopKind===stop.kind&&['break','stay'].includes(stop.kind)&&(kind==='diesel'?source.fuel==='Gazole':kind==='petrol'&&source.fuel!=='Gazole');}catch{return false;}
}
export function fuelEnergyDraftExpiry(draft,{now=Date.now()}={}){
 const selected=(draft?.stops??[]).flatMap(row=>row.offers??[]).filter(offer=>offer.sourceMode==='reported');
 return selected.length?Math.min(...selected.map(offer=>fuelEnergySourceExpiry(offer.fuelSource,{now}))):null;
}
export function projectFuelEnergySelection(stop,offer,kind,extraCostCents,{now=Date.now()}={}){
 if(!fuelEnergySourceMatches(offer.fuelSource,stop,kind,{now})||offer.compatible!==true||extraCostCents!==null&&(!Number.isSafeInteger(extraCostCents)||extraCostCents<0||extraCostCents>1000000000))throw new TypeError('fuel-source');
 const source=offer.fuelSource;return {stopId:stop.id,offerId:offer.id,fuelToken:source.fuelToken,stationId:source.stationId,fuel:source.fuel,compatible:true,extraCostCents};
}
