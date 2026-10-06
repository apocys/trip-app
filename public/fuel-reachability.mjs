import {departureEnergySummary} from './departure-energy.mjs';
import {validRoadSnapshot} from './route-drafts.mjs';
import {liveHotelRoadContext} from './live-planner.mjs';
const integer=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const coordinates=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
const samePoint=(a,b)=>a?.label===b?.label&&coordinates(a?.coordinates)&&coordinates(b?.coordinates)&&a.coordinates.every((value,index)=>value===b.coordinates[index]);
const unknown=reason=>({status:'unknown',reason,distanceMeters:null,usedMilliUnits:null,arrivalMilliUnits:null});
/** Geometry is checked only for ordered road/point matching. This projection is
 * never used as distance: consumption uses exact provider road-leg metres. */
function orderedGeometry(points,request){
 const distance=(point,a,b=a)=>{const scale=111195,cos=Math.cos(point[1]*Math.PI/180),x=(a[0]-point[0])*cos*scale,y=(a[1]-point[1])*scale,dx=(b[0]-a[0])*cos*scale,dy=(b[1]-a[1])*scale,denominator=dx*dx+dy*dy,fraction=denominator?Math.max(0,Math.min(1,-(x*dx+y*dy)/denominator)):0;return {metres:Math.hypot(x+fraction*dx,y+fraction*dy),fraction};};
 if(distance(request.origin.coordinates,points[0]).metres>1001||distance(request.destination.coordinates,points.at(-1)).metres>1001)return false;
 let progress=0;
 for(const point of request.waypoints){let best=null;for(let index=Math.floor(progress);index<points.length-1;index++){const match=distance(point.coordinates,points[index],points[index+1]),position=index+match.fraction;if(position+1e-9>=progress&&(!best||match.metres<best.metres))best={metres:match.metres,position};}if(!best||best.metres>1001)return false;progress=best.position;}
 return true;
}

/** Binding for pending requests and displayed results; no source lifetime changes. */
export function fuelReachabilityContext(draft){
 return {capacity:draft?.capacity??'',initial:draft?.initial??'',reserve:draft?.reserve??'',consumption:draft?.consumption??'',stops:draft?.stops?.map(row=>({id:row.id,pointIdentity:row.pointIdentity,required:row.required,offers:row.offers}))??null};
}

/** Constant-consumption, per-leg integer-ceiling model from departure to one
 * inserted station. Prior purchases are not inferred or simulated. It does not
 * verify legal access, weather, stock, opening or the road after this station.
 * @param {{snapshot:any,result:any,station:any,insertionAfterStop:number,kind:string,energyDraft:any,now?:number}} input */
export function modelFuelStationReachability({snapshot,result,station,insertionAfterStop,kind,energyDraft,now=Date.now()}){
 if(!['petrol','diesel'].includes(kind))return unknown('unsupported-kind');
 let energy;try{energy=departureEnergySummary({kind,mode:'units',level:energyDraft?.initial??'',capacity:energyDraft?.capacity??'',reserve:energyDraft?.reserve??'',consumption:energyDraft?.consumption??''});}catch{return unknown('energy-missing');}
 if(!['estimated','below-reserve'].includes(energy.status))return unknown('energy-missing');
 if(!snapshot||snapshot.historical||!validRoadSnapshot(snapshot)||!liveHotelRoadContext(snapshot,{now}))return unknown('road-context');
 const stops=snapshot.stops??[],request=result?.routeRequest,route=result?.route,source=snapshot.result?.source?.url;
 if(result?.status!=='ready'||result.stationId!==station?.id||!integer(insertionAfterStop,0,stops.length)||!request||!samePoint(request.origin,snapshot.origin)||!samePoint(request.destination,snapshot.destination)||!Array.isArray(request.waypoints)||request.waypoints.length!==stops.length+1||!coordinates([station?.coordinates?.lon,station?.coordinates?.lat]))return unknown('road-unmatched');
 const expected=[...stops.slice(0,insertionAfterStop).map(stop=>stop.point),{label:`${station.address?.trim()}, ${station.city?.trim()}`,coordinates:[station.coordinates.lon,station.coordinates.lat]},...stops.slice(insertionAfterStop).map(stop=>stop.point)];
 if(!request.waypoints.every((point,index)=>samePoint(point,expected[index]))||JSON.stringify(snapshot.result.waypoints??[])!==JSON.stringify(stops.map(stop=>stop.point))||(result.routeSource?.url??result.routeSource?.sourceUrl)!==source)return unknown('road-unmatched');
 const fetched=Date.parse(result.fetchedAt??'');if(!Number.isFinite(fetched)||fetched>now||now-fetched>900000)return unknown('road-expired');
 if(!route||typeof route.id!=='string'||!route.id||!integer(route.distanceMeters,1,50000000)||!integer(route.durationSeconds,1,10000000)||route.geometry?.type!=='LineString'||!Array.isArray(route.geometry.coordinates)||route.geometry.coordinates.length<2||route.geometry.coordinates.length>20000||!route.geometry.coordinates.every(coordinates)||!Array.isArray(route.legs)||route.legs.length!==stops.length+2||!route.legs.every(leg=>integer(leg.distanceMeters,0,50000000)&&integer(leg.durationSeconds,0,10000000))||Math.abs(route.legs.reduce((sum,leg)=>sum+leg.distanceMeters,0)-route.distanceMeters)>request.waypoints.length+2||Math.abs(route.legs.reduce((sum,leg)=>sum+leg.durationSeconds,0)-route.durationSeconds)>request.waypoints.length+2||!orderedGeometry(route.geometry.coordinates,request))return unknown('road-unmatched');
 for(const stop of stops.slice(0,insertionAfterStop)){
  const rows=energyDraft?.stops?.filter(row=>row.id===stop.id)??[];
  if(rows.length!==1||rows[0].pointIdentity!==JSON.stringify(stop.point)||rows[0].required!==false||!Array.isArray(rows[0].offers)||rows[0].offers.length)return unknown('prior-purchase-unknown');
 }
 const legs=route.legs.slice(0,insertionAfterStop+1),distanceMeters=legs.reduce((sum,leg)=>sum+leg.distanceMeters,0),usedMilliUnits=legs.reduce((sum,leg)=>sum+Number((BigInt(leg.distanceMeters)*BigInt(energy.consumptionMilliUnitsPer100Km)+99999n)/100000n),0),arrivalMilliUnits=energy.initialMilliUnits-usedMilliUnits;
 return {status:energy.initialMilliUnits>0&&arrivalMilliUnits>=energy.reserveMilliUnits?'modeled-reachable':'outside-declared-reserve',reason:null,distanceMeters,usedMilliUnits,arrivalMilliUnits};
}

export const fuelReachabilityMessages={
 en:{reachable:'Within modeled departure range',outside:'Outside your declared reserve · refill earlier',unknown:'Range to this station unknown · review before adding',scope:'Constant consumption from your departure fuel. Access, opening and stock remain unverified.',noPick:'No positive saving within modeled departure range was established.'},
 fr:{reachable:'Dans l’autonomie modélisée au départ',outside:'Hors de votre réserve déclarée · ravitaillez-vous avant',unknown:'Autonomie vers cette station inconnue · vérifiez avant ajout',scope:'Consommation constante selon le carburant au départ. Accès, horaires et stock restent non vérifiés.',noPick:'Aucune économie positive dans l’autonomie modélisée au départ n’a été établie.'}
};
