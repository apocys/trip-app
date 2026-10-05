/** Map apps recalculate directions; a handoff never exports our route geometry or prices. */
export const GOOGLE_WAYPOINT_LIMIT = 3;
export const NAVIGATION_URL_LIMIT = 2048;
export const NAVIGATION_SHARE_LIMIT = 12000;

/** @typedef {{label:string,coordinates?:[number,number]}} NavigationPoint */
export function validNavigationPoint(point) {
  return Boolean(point && typeof point.label === 'string' && point.label.trim() && point.label.length <= 240 && !/[\u0000-\u001f\u007f|]/.test(point.label)
    && (point.coordinates === undefined || (Array.isArray(point.coordinates) && point.coordinates.length === 2 && point.coordinates.every(Number.isFinite) && Math.abs(point.coordinates[0]) <= 180 && Math.abs(point.coordinates[1]) <= 90)));
}
function normalize(point) {
  if (!validNavigationPoint(point)) throw new TypeError('A confirmed address or map point is required.');
  return {label:point.label.trim(), ...(point.coordinates ? {coordinates:[...point.coordinates]} : {})};
}
function location(point) {return point.coordinates ? `${point.coordinates[1]},${point.coordinates[0]}` : point.label;}
function bounded(url) {
  if (url.href.length > NAVIGATION_URL_LIMIT) throw new RangeError('Navigation link is too long. Use shorter confirmed addresses.');
  return url.href;
}
function google(origin,destination,stops=[]) {
  const url=new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api','1');url.searchParams.set('origin',location(origin));url.searchParams.set('destination',location(destination));
  url.searchParams.set('travelmode','driving');url.searchParams.set('dir_action','navigate');
  if(stops.length)url.searchParams.set('waypoints',stops.map(location).join('|'));
  return bounded(url);
}
function apple(origin,destination) {
  const url=new URL('https://maps.apple.com/');
  url.searchParams.set('saddr',location(origin));url.searchParams.set('daddr',location(destination));url.searchParams.set('dirflg','d');
  return bounded(url);
}
function waze(destination) {
  const url=new URL('https://waze.com/ul');
  if(destination.coordinates)url.searchParams.set('ll',location(destination));else url.searchParams.set('q',destination.label);
  url.searchParams.set('navigate','yes');url.searchParams.set('utm_source','miloroute');
  return bounded(url);
}
/** Basic Organic Maps universal link. Its current route parser accepts exactly two confirmed coordinate points. */
function organic(origin,destination) {
  if(!origin.coordinates||!destination.coordinates)return null;
  const url=new URL('https://omaps.app/route');
  // Order is part of the documented/native v1 parser contract.
  url.searchParams.set('sll',location(origin));url.searchParams.set('saddr',origin.label);
  url.searchParams.set('dll',location(destination));url.searchParams.set('daddr',destination.label);
  url.searchParams.set('type','vehicle');
  return url.href.length<=NAVIGATION_URL_LIMIT?url.href:null;
}
/**
 * All stops are preserved in order. Google chunks overlap at their end/start point.
 * Apple and Organic Maps are exported per leg for broad app compatibility. Waze starts at the device's current location.
 * @param {{origin:NavigationPoint,destination:NavigationPoint,stops?:NavigationPoint[]}} itinerary
 */
export function buildNavigationHandoffs({origin,destination,stops=[]}) {
  if(!Array.isArray(stops) || stops.length>32)throw new RangeError('At most 32 confirmed stops can be handed off.');
  const points=[origin,...stops,destination].map(normalize);
  const googleChunks=[];
  for(let start=0;start<points.length-1;start+=GOOGLE_WAYPOINT_LIMIT+1) {
    const end=Math.min(start+GOOGLE_WAYPOINT_LIMIT+1,points.length-1),intermediate=points.slice(start+1,end);
    googleChunks.push({url:google(points[start],points[end],intermediate),origin:points[start],destination:points[end],stops:intermediate});
  }
  const legs=points.slice(1).map((point,index)=>{const organicUrl=organic(points[index],point);return {origin:points[index],destination:point,googleUrl:google(points[index],point),appleUrl:apple(points[index],point),wazeUrl:waze(point),organicUrl,organicAppUrl:organicUrl?`om://route?${new URL(organicUrl).searchParams.toString()}`:null};});
  return {google:googleChunks,legs,recalculated:true};
}

/** One text includes every Google segment; callers must never silently export only the first. */
export function navigationShareText(handoffs,partLabel='Part') {
  if(!Array.isArray(handoffs?.google)||!handoffs.google.length)throw new TypeError('A map itinerary is required.');
  const text=handoffs.google.map((part,index)=>`${handoffs.google.length>1?`${partLabel} ${index+1} · `:''}${part.origin.label} → ${part.destination.label}\n${part.url}`).join('\n\n');
  if(text.length>NAVIGATION_SHARE_LIMIT)throw new RangeError('The itinerary is too long to share together. Use the individual map segments.');
  return text;
}

/** Separate hotel → restaurant → hotel walking links. Car waypoints stay unchanged. */
export function buildDiningWalkingHandoffs(hostPoint,restaurantPoint){
 const origin=normalize(hostPoint),destination=normalize(restaurantPoint);
 const links=(from,to)=>{const g=new URL(google(from,to));g.searchParams.set('travelmode','walking');const a=new URL(apple(from,to));a.searchParams.set('dirflg','w');return {google:bounded(g),apple:bounded(a)};};
 return {outbound:links(origin,destination),return:links(destination,origin),recalculated:true,mode:'walking'};
}
