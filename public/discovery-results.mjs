import {humanPlaceLabel} from './map.mjs';
import {fuelStationPoint} from './fuel-search.mjs';
import {chargingStationPoint,chargingPointsMatching} from './charging-search.mjs';

/** Match the bounded card order. Map locations are reported sites, never verified road entrances. */
export function fuelDiscoveryMarkers(stations,{grade='E10',sample=false,language='en',status='ready',now=Date.now()}={}) {
  if(sample)return [];
  const priceFormat=new Intl.NumberFormat(language==='fr'?'fr-FR':'en-IE',{minimumFractionDigits:3,maximumFractionDigits:3});
  return (Array.isArray(stations)?stations:[]).slice(0,20).filter(station=>station&&station.fuel===grade).flatMap((station,index)=>{
    const point=fuelStationPoint(station);if(!point||![station.address,station.city].some(value=>typeof value==='string'&&humanPlaceLabel(value,'').trim()))return [];
    const observed=Date.parse(station.observedAt??''),age=now-observed;
    const price=station.pricePerLitre,fresh=status==='ready'&&station.freshness==='reported-within-24h'&&age>=0&&age<=86400000&&station.stockStatus!=='reported-shortage';
    const badge=fresh&&typeof price==='number'&&Number.isFinite(price)&&price>0&&price<10?`${priceFormat.format(price)} €`:'';
    return [{id:`fuel:${index}`,kind:'fuel',label:point.label,coordinates:point.coordinates,badge}];
  });
}

/** Only the same connector/power points used by the visible filtered cards contribute a badge. */
export function chargingDiscoveryMarkers(stations,filters={}) {
  return (Array.isArray(stations)?stations:[]).slice(0,12).flatMap((station,index)=>{
    const point=chargingStationPoint(station),matches=chargingPointsMatching(station,filters);if(!point||!matches.length)return [];
    const powers=matches.map(item=>item.powerKw).filter(power=>typeof power==='number'&&Number.isFinite(power)&&power>0);
    return [{id:`charging:${index}`,kind:'charging',label:point.label,coordinates:point.coordinates,badge:powers.length?`${Math.max(...powers)} kW`:''}];
  });
}
