import {googleVenueDescriptor} from './google-venue-link.mjs';
import {itineraryHotelOptions} from './itinerary-comparison-ui.mjs';
import {chargingStationSource} from './charging-search.mjs';
import {evEnergySourceMatches} from './ev-energy.mjs';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const current=(value,now)=>Number.isSafeInteger(value)&&value>now;
const list=(value,max)=>Array.isArray(value)&&value.length<=max&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>Object.hasOwn(value,index)).every(Boolean);
const pointEqual=(a,b)=>a?.label===b?.label&&Array.isArray(a?.coordinates)&&Array.isArray(b?.coordinates)&&same(a.coordinates,b.coordinates);
const uniqueDescriptor=rows=>rows.length&&rows.every(row=>row&&same(row,rows[0]))?structuredClone(rows[0]):null;

function mealSource(drafts,plan,stop,now){
 if(!current(drafts?.expiry,now)||!list(drafts.proposals,3))return null;
 const proposals=drafts.proposals.filter(row=>row?.planId===plan.id);if(proposals.length!==1)return null;
 const choices=proposals[0].mealChoices;if(!list(choices,8))return null;
 const matches=choices.filter(row=>row?.stopId===stop.id);if(matches.length!==1)return null;
 const choice=matches[0],source=choice.venueSource;
 if(!pointEqual(choice.point,stop.point)||source?.namespace!=='restaurant-osm'||source.id!==choice.venueId||!same(source.coordinates,stop.point.coordinates))return null;
 return googleVenueDescriptor(source);
}
function hotelSource(records,plan,stop,now){
 if(!list(plan.stays,8)||!list(records,48))return null;
 const stays=plan.stays.filter(row=>row?.stopId===stop.id);if(stays.length!==1||!stays[0].quote)return null;
 const quote=stays[0].quote,matches=records.filter(row=>row?.result?.quoteToken===quote.quoteToken),descriptors=[];
 for(const record of matches){
  const {result,query}=record;
  if(!current(record.expiry,now)||!list(result.hotels,12))return null;
  if(['roadExpiresAt','detailExpiresAt'].some(field=>result[field]!==undefined&&!current(instant(result[field]),now)))return null;
  const options=itineraryHotelOptions(result,query,[stop],{now});
  if(!options.some(option=>option.stopId===stop.id&&same(option.quote,quote)))return null;
  const hotels=result.hotels.filter(row=>row?.id===quote.hotelId);if(hotels.length!==1)return null;
  const hotel=hotels[0];if(!list(hotel.offers,3)||hotel.offers.filter(row=>row?.id===quote.offerId).length!==1)return null;
  descriptors.push(googleVenueDescriptor({namespace:'hotel-liteapi',id:hotel.id,name:hotel.name,address:hotel.address,coordinates:hotel.coordinates}));
 }
 return uniqueDescriptor(descriptors);
}
function chargingSource(records,plan,stop,now){
 // Two current source collectors may each publish at most 200 original rows.
 if(!list(records,400)||!list(plan.energyDraft?.stops,8))return null;
 const stops=plan.energyDraft.stops.filter(row=>row?.id===stop.id);if(stops.length!==1||!list(stops[0].offers,32))return null;
 const offers=stops[0].offers.filter(row=>row?.sourceMode==='ev-session');if(!offers.length)return null;
 const sources=offers.map(row=>row.evSource);
 if(sources.some(source=>!evEnergySourceMatches({...source,expiresAt:instant(source?.expiresAt)},stop,'ev',{now})||typeof source.stationId!=='string')||new Set(sources.map(row=>row.stationId)).size!==1)return null;
 const stationId=sources[0].stationId,matches=records.filter(row=>row?.id===stationId),descriptors=[];
 for(const station of matches){
  const fetched=instant(station.fetchedAt);
  // The caller supplies only a ready current catalogue. Preserve and check
  // original row freshness/provenance when those fields are available.
  if((station.sourceUrl!==undefined||station.directorySourceUrl!==undefined)&&!chargingStationSource(station)||station.fetchedAt!==undefined&&(!Number.isSafeInteger(fetched)||fetched>now||fetched+600000<=now)||!same(station.coordinates,stop.point.coordinates))return null;
  if(['expiry','expiresAt','stationExpiresAt'].some(field=>station[field]!==undefined&&!current(instant(station[field]),now)))return null;
  descriptors.push(googleVenueDescriptor({namespace:'charging-irve',id:station.id,name:station.name,address:station.address,coordinates:station.coordinates}));
 }
 return uniqueDescriptor(descriptors);
}

/** Exact display-only source identities. Missing or conflicting evidence never
 * turns a stop label or a nearby point into a provider identity. No authority
 * enters an itinerary, assessment request, reservation or Apply capture.
 * @param {{drafts?:any,plan:any,stop:any,hotelRecords?:any[],chargingSources?:any[]}} input
 */
export function easyVenueSource(input,{now=Date.now()}={}){
 try{
  if(!input||!Number.isSafeInteger(now))return null;
  const {drafts,plan,stop,hotelRecords,chargingSources}=input;
  if(!current(plan?.expiry,now)||typeof plan.id!=='string'||!stop?.id||!list(plan.snapshot?.stops,8))return null;
  if(drafts!==undefined&&!current(drafts?.expiry,now))return null;
  const matchingStops=plan.snapshot.stops.filter(row=>row?.id===stop.id);
  if(matchingStops.length!==1||matchingStops[0].kind!==stop.kind||!pointEqual(matchingStops[0].point,stop.point))return null;
  if(stop.kind==='stay'){if(matchingStops[0].checkin!==stop.checkin||matchingStops[0].checkout!==stop.checkout||!same(matchingStops[0].party,stop.party))return null;return hotelSource(hotelRecords,plan,stop,now);}
  if(stop.kind!=='break')return null;
  const meal=mealSource(drafts,plan,stop,now);
  return meal??chargingSource(chargingSources,plan,stop,now);
 }catch{return null;}
}
