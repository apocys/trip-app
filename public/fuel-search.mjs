import {humanPlaceLabel} from './map.mjs';

export const FUEL_GRADES = Object.freeze(['E10','E85','SP95','SP98','Gazole','GPLc']);
export const FUEL_SOURCE_URL = 'https://www.prix-carburants.gouv.fr/rubrique/opendata/';
const validCoordinates = value => Array.isArray(value) && value.length===2 && value.every(Number.isFinite) && Math.abs(value[0])<=180 && Math.abs(value[1])<=90;

/** Only a current confirmed provider road may start a server-owned sampled search. */
export function fuelCorridorRequest(snapshot,grade='E10',{now=Date.now()}={}) {
  const result=snapshot?.result,route=result?.routes?.find(item=>item.id===snapshot.selectedRouteId);
  const fetched=Date.parse(result?.fetchedAt??''),expiry=Date.parse(result?.quoteExpiresAt??'');
  if(!FUEL_GRADES.includes(grade)||snapshot?.historical!==false||result?.status!=='ready'
    ||result.dataMode!=='provider-reference'||!['reference','configured'].includes(result.providerMode)
    ||!/^[A-Za-z0-9_-]{32}$/.test(result.quoteToken??'')||!route||typeof route.id!=='string'
    ||!Number.isFinite(fetched)||fetched>now||!Number.isFinite(expiry)||now>=Math.min(expiry,fetched+900000))return null;
  return {quoteToken:result.quoteToken,routeId:route.id,fuel:grade};
}

/** Corridor evidence never masquerades as a complete single-radius search. */
export function fuelPriceSearchScope(data) {
  return data?.searchMode==='coordinates'||data?.searchMode==='corridor'
    &&data.scope==='sampled-road-areas'&&data.coverageComplete===false&&data.status==='ready';
}

/** Selected points only; never infer an entrance or a road detour from distance. */
export function fuelSearchPoints({origin=null,destination=null,stops=[]}={}) {
  return [{id:'destination',point:destination},{id:'origin',point:origin},...stops.map(stop=>({id:`stop:${stop.id}`,point:stop.point}))]
    .filter(item=>validCoordinates(item.point?.coordinates))
    .map(item=>({id:item.id,point:{label:humanPlaceLabel(item.point.label,'Map pin'),coordinates:[...item.point.coordinates]}}));
}
export function fuelSearchUrl(point,grade,{sample=false}={}) {
  if(!FUEL_GRADES.includes(grade))throw new Error('fuel-grade');
  if(sample)return `/api/fuel?city=lyon&fuel=${encodeURIComponent(grade)}`;
  if(!validCoordinates(point?.coordinates))throw new Error('fuel-point');
  return `/api/fuel?lon=${point.coordinates[0].toFixed(8)}&lat=${point.coordinates[1].toFixed(8)}&radiusKm=10&fuel=${encodeURIComponent(grade)}`;
}
export function fuelStationPoint(station) {
  if(station?.sourceUrl!==FUEL_SOURCE_URL || !station?.coordinates || !validCoordinates([station.coordinates.lon,station.coordinates.lat]))return null;
  const address=[station.address,station.postalCode,station.city].filter(value=>typeof value==='string'&&value.trim()).join(' ').trim();
  if(!address)return null;
  return {label:humanPlaceLabel(address,'Reported fuel station').slice(0,240),coordinates:[station.coordinates.lon,station.coordinates.lat]};
}
export function canAddFuelStop(station,stops) {
  const point=fuelStationPoint(station);
  return Boolean(point && stops.length<8 && !stops.some(stop=>stop.point?.label===point.label && JSON.stringify(stop.point?.coordinates)===JSON.stringify(point.coordinates)));
}
