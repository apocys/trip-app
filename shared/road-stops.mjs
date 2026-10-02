import {angle,vector,R} from './road-sphere.mjs';

// Search areas are approximate. Step timing locates a reported driving-time
// target, never an arrival promise or a verified hotel detour/opening time.
const coordinate = point => Array.isArray(point) && point.length === 2 && Number.isFinite(point[0]) && Number.isFinite(point[1]) && Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90;
const number = (value,maximum) => Number.isFinite(value) && value >= 0 && value <= maximum;
const consistent = (value,total) => Math.abs(value-total) <= Math.max(5,total*.01);
const near = (a,b) => angle(vector(a),vector(b))*R <= 5;
function path(points) {
  const segments=[];let length=0;
  for(let index=1;index<points.length;index++) {
    const a=vector(points[index-1]),b=vector(points[index]),arc=angle(a,b);
    // An antipodal pair has no unique shorter arc. Keep preview validation
    // separate from guidance: unusable timing still falls back to the road.
    if(arc>=Math.PI-1e-8)return null;
    const meters=arc*R;
    if(meters>0)segments.push({a,b,arc,meters,start:length});
    length+=meters;
  }
  return {segments,length,first:points[0],last:points.at(-1)};
}
function pointAlong(road,fraction) {
  if(fraction<=0||!road.length)return [...road.first];
  if(fraction>=1)return [...road.last];
  const at=road.length*fraction;
  const segment=road.segments.find(value=>at<=value.start+value.meters)??road.segments.at(-1);
  const ratio=(at-segment.start)/segment.meters;
  const values=segment.a.map((value,index)=>(value*Math.sin((1-ratio)*segment.arc)+segment.b[index]*Math.sin(ratio*segment.arc))/Math.sin(segment.arc));
  return [Math.atan2(values[1],values[0])*180/Math.PI,Math.atan2(values[2],Math.hypot(values[0],values[1]))*180/Math.PI];
}
// Ordered merge of the full preview polyline and normalized step polyline.
// Every interior vertex must remain on their common geodesic segment; endpoint
// agreement alone would accept an unrelated dogleg with plausible totals.
function positionOnArc(point,start,end) {
  const a=vector(start),b=vector(end),p=vector(point),arc=angle(a,b);
  if(arc<1e-12)return near(point,start)?0:null;
  const normal=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=Math.hypot(...normal);
  const crossTrack=Math.asin(Math.max(-1,Math.min(1,p.reduce((sum,value,index)=>sum+value*normal[index],0)/norm)))*R;
  if(Math.abs(crossTrack)>5)return null;
  const tangent=[normal[1]*a[2]-normal[2]*a[1],normal[2]*a[0]-normal[0]*a[2],normal[0]*a[1]-normal[1]*a[0]];
  const along=Math.atan2(p.reduce((sum,value,index)=>sum+value*tangent[index],0)/norm,p.reduce((sum,value,index)=>sum+value*a[index],0));
  if(along*R < -5||(along-arc)*R>5)return null;
  return Math.max(0,Math.min(1,along/arc));
}
function followsRoad(points,steps) {
  const reported=steps.flatMap(step=>step.geometry.coordinates);
  let roadIndex=1,stepIndex=1,roadProgress=0,stepProgress=0;
  while(roadIndex<points.length&&stepIndex<reported.length) {
    const roadEnd=points[roadIndex],stepEnd=reported[stepIndex];
    if(near(roadEnd,stepEnd)){roadIndex++;stepIndex++;roadProgress=0;stepProgress=0;continue;}
    const onRoad=positionOnArc(stepEnd,points[roadIndex-1],roadEnd);
    if(onRoad!==null&&onRoad>=roadProgress){roadProgress=onRoad;stepIndex++;stepProgress=0;continue;}
    const onStep=positionOnArc(roadEnd,reported[stepIndex-1],stepEnd);
    if(onStep!==null&&onStep>=stepProgress){stepProgress=onStep;roadIndex++;roadProgress=0;continue;}
    return false;
  }
  // Stationary terminal steps can repeat the confirmed endpoint.
  return points.slice(roadIndex).every(point=>near(point,points.at(-1)))&&reported.slice(stepIndex).every(point=>near(point,points.at(-1)));
}
function timedSteps(route,points) {
  const steps=route.guidance?.steps;
  if(route.guidance?.status!=='ready'||!Array.isArray(steps)||steps.length<2||steps.length>2000||!number(route.distanceMeters,50000000))return null;
  let coordinates=0,distance=0,duration=0,legIndex=0,stepIndex=0,previousEnd=null,previousType=null;
  const unique=new Set(),timed=[];
  for(const step of steps) {
    const values=step?.geometry?.coordinates,type=step?.maneuver?.type;
    if(step?.geometry?.type!=='LineString'||!Array.isArray(values)||values.length<2||values.length>20000||!Array.from(values).every(coordinate)||!number(step.distanceMeters,50000000)||!number(step.durationSeconds,10000000))return null;
    coordinates+=values.length;
    if(coordinates>100000)return null;
    for(const value of values)unique.add(`${value[0]},${value[1]}`);
    if(unique.size>20000)return null;
    if(previousType==='arrive') {legIndex++;stepIndex=0;}
    if(step.legIndex!==legIndex||step.stepIndex!==stepIndex||legIndex>8||stepIndex===0&&type!=='depart'||stepIndex>0&&type==='depart'||!type||previousEnd&&!near(previousEnd,values[0]))return null;
    const road=path(values);
    // Permit stationary delays and rounded subsecond movement. Meaningful
    // travel with no reported time cannot establish a time-based search area.
    if(!road||step.durationSeconds===0&&(step.distanceMeters>5||road.length>5))return null;
    timed.push({road,durationSeconds:step.durationSeconds,legIndex:step.legIndex});
    distance+=step.distanceMeters;duration+=step.durationSeconds;
    previousEnd=values.at(-1);previousType=type;stepIndex++;
  }
  if(previousType!=='arrive'||!followsRoad(points,steps)||!near(points[0],steps[0].geometry.coordinates[0])||!near(points.at(-1),previousEnd)||!consistent(distance,route.distanceMeters)||!consistent(duration,route.durationSeconds)||duration<=0)return null;
  if(route.legs!==undefined&&!Array.isArray(route.legs))return null;
  if(Array.isArray(route.legs)&&route.legs.length) {
    if(route.legs.length!==legIndex+1)return null;
    for(const [index,leg] of route.legs.entries()) {
      let legDistance=0,legDuration=0;
      for(const step of steps)if(step.legIndex===index){legDistance+=step.distanceMeters;legDuration+=step.durationSeconds;}
      if(!number(leg?.distanceMeters,50000000)||!number(leg?.durationSeconds,10000000)||!consistent(legDistance,leg.distanceMeters)||!consistent(legDuration,leg.durationSeconds))return null;
    }
  }
  return {steps:timed,duration};
}
function pointAtTime(timing,fraction) {
  let remaining=timing.duration*fraction;
  for(const step of timing.steps) {
    if(step.durationSeconds>0&&remaining<=step.durationSeconds)return pointAlong(step.road,remaining/step.durationSeconds);
    remaining-=step.durationSeconds;
  }
  return [...timing.steps.at(-1).road.last];
}

/** Locate an approximate elapsed driving time on one source-validated leg.
 * Missing timing never authorizes a distance-based meal search location.
 * Harmless provider rounding is distributed over this leg's reported steps;
 * it does not replace their relative speeds with a whole-road distance ratio.
 * @param {any} route
 * @param {{legIndex?:number,elapsedSeconds?:number}} selectors
 */
export function roadPositionAtLegTime(route,{legIndex,elapsedSeconds}={}) {
  if(!Number.isSafeInteger(legIndex)||legIndex<0||legIndex>8||!Number.isSafeInteger(elapsedSeconds)||elapsedSeconds<0||elapsedSeconds>10000000)return null;
  const points=route?.geometry?.coordinates;
  if(route?.geometry?.type!=='LineString'||!Array.isArray(points)||points.length<2||points.length>20000||!Array.from(points).every(coordinate)||!number(route.durationSeconds,10000000)||!Array.isArray(route.legs)||!route.legs.length||route.legs.length>9||legIndex>=route.legs.length)return null;
  const timing=timedSteps(route,points);
  if(!timing)return null;
  const steps=timing.steps.filter(step=>step.legIndex===legIndex),legDurationSeconds=route.legs[legIndex].durationSeconds;
  if(!steps.length||elapsedSeconds>legDurationSeconds)return null;
  const duration=steps.reduce((total,step)=>total+step.durationSeconds,0);
  // A zero-time leg can retain its confirmed endpoint only. Positive elapsed
  // time needs actual reported step timing; never synthesize it from a total.
  if(legDurationSeconds>0&&duration<=0)return null;
  const coordinates=elapsedSeconds===0?[...steps[0].road.first]:elapsedSeconds===legDurationSeconds?[...steps.at(-1).road.last]:pointAtTime({steps,duration},elapsedSeconds/legDurationSeconds);
  return {coordinates,legIndex,elapsedSeconds,legDurationSeconds,planningBasis:'provider-step-time',approximate:true};
}
export function suggestedRoadStops(route, {maxDailyDrivingHours = 6, departureDate = ''} = {}) {
  const points = route?.geometry?.coordinates;
  if (route?.geometry?.type !== 'LineString' || !Array.isArray(points) || points.length < 2 || points.length > 20000 || !Array.from(points).every(coordinate)) throw new Error('Invalid road geometry.');
  if (!number(route.durationSeconds,10000000) || !Number.isFinite(maxDailyDrivingHours) || maxDailyDrivingHours < 2 || maxDailyDrivingHours > 10) throw new Error('Invalid driving duration.');
  const date = new Date(`${departureDate}T12:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate ?? '') || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== departureDate) throw new Error('Invalid departure date.');
  const days = Math.max(1, Math.ceil(route.durationSeconds / (maxDailyDrivingHours * 3600)));
  if (days > 14) throw new Error('Trip exceeds fourteen driving days.');
  const lastCheckout=new Date(date);lastCheckout.setUTCDate(lastCheckout.getUTCDate()+days);
  if(!/^\d{4}-\d{2}-\d{2}T/.test(lastCheckout.toISOString()))throw new Error('Invalid departure date.');
  const road=path(points);
  if(!road)throw new Error('Invalid road geometry.');
  const timing=days>1?timedSteps(route,points):null;
  const planningBasis=days===1?'route-total':timing?'provider-step-time':'distance-only';
  const anchors = [];
  for (let day = 1; day <= days; day++) {
    const coordinates=day===days?[...points.at(-1)]:timing?pointAtTime(timing,day/days):pointAlong(road,day/days);
    const checkin = new Date(date); checkin.setUTCDate(checkin.getUTCDate() + day - 1);
    const checkout = new Date(checkin); checkout.setUTCDate(checkout.getUTCDate() + 1);
    // Subtraction retains rounded total seconds across the balanced intervals.
    const estimatedDrivingSeconds=planningBasis==='distance-only'?null:Math.round(route.durationSeconds*day/days)-Math.round(route.durationSeconds*(day-1)/days);
    anchors.push({day,kind: day === days ? 'destination' : 'overnight-anchor',coordinates,checkin:checkin.toISOString().slice(0,10),checkout:checkout.toISOString().slice(0,10),planningBasis,estimatedDrivingSeconds,detourStatus:'unverified',approximate:true});
  }
  return anchors;
}
