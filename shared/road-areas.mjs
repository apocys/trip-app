import {RequestError} from './planner.mjs';
export const R=6371008.8;
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const dot=(a,b)=>a.reduce((sum,value,index)=>sum+value*b[index],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>Math.hypot(...a);
const unit=a=>a.map(value=>value/norm(a));
export const angle=(a,b)=>Math.atan2(norm(cross(a,b)),Math.max(-1,Math.min(1,dot(a,b))));
export const vector=point=>{const x=point[0]*Math.PI/180,y=point[1]*Math.PI/180;return [Math.cos(y)*Math.cos(x),Math.cos(y)*Math.sin(x),Math.sin(y)];};
const coordinates=a=>[Math.atan2(a[1],a[0])*180/Math.PI,Math.atan2(a[2],Math.hypot(a[0],a[1]))*180/Math.PI];
export function geometry(points) {
  const segments=[];let length=0;
  for(let i=1;i<points.length;i++){
    const a=vector(points[i-1]),b=vector(points[i]),arc=angle(a,b);
    if(arc>=Math.PI-1e-8)fail('Recheck an unambiguous road geometry.');
    if(arc<1e-12)continue;
    segments.push({a,b,arc,length:arc*R,start:length,normal:unit(cross(a,b))});length+=arc*R;
  }
  if(!segments.length||!Number.isFinite(length)||length<1)fail('Recheck a road with a usable geometry.');
  return {segments,length};
}
export function anchors(road) {
  const samples=[];
  for(const progress of [0.25,0.5,0.75]){
    const at=road.length*progress,segment=road.segments.find(value=>at<=value.start+value.length)??road.segments.at(-1),f=(at-segment.start)/segment.length;
    const point=unit(segment.a.map((value,index)=>(value*Math.sin((1-f)*segment.arc)+segment.b[index]*Math.sin(f*segment.arc))/Math.sin(segment.arc)));
    if(samples.some(sample=>angle(vector(sample.coordinates),point)*R<10))continue;
    samples.push({progress,coordinates:coordinates(point),radiusKm:10});
  }
  return samples;
}
export function nearest(point,road) {
  const p=vector(point);let best={distanceFromRouteMeters:Infinity,distanceAlongRouteMeters:0};
  const consider=(distance,along)=>{if(distance<best.distanceFromRouteMeters-1e-6||(Math.abs(distance-best.distanceFromRouteMeters)<1e-6&&along<best.distanceAlongRouteMeters))best={distanceFromRouteMeters:distance,distanceAlongRouteMeters:along};};
  for(const segment of road.segments){
    consider(angle(p,segment.a)*R,segment.start);consider(angle(p,segment.b)*R,segment.start+segment.length);
    const projected=p.map((value,index)=>value-dot(p,segment.normal)*segment.normal[index]);
    if(norm(projected)<1e-12)continue;
    const q=unit(projected),along=angle(segment.a,q);
    if(Math.abs(along+angle(q,segment.b)-segment.arc)<1e-8)consider(angle(p,q)*R,segment.start+along*R);
  }
  return best;
}
