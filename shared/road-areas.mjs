import {RequestError} from './planner.mjs';
import {R,angle,vector,geometry as sphericalGeometry,nearest} from './road-sphere.mjs';
export {R,angle,vector,nearest};
const fail=message=>{throw new RequestError(message,[],'INVALID_PROVIDER_REQUEST');};
const norm=a=>Math.hypot(...a);
const unit=a=>a.map(value=>value/norm(a));
const coordinates=a=>[Math.atan2(a[1],a[0])*180/Math.PI,Math.atan2(a[2],Math.hypot(a[0],a[1]))*180/Math.PI];
export function geometry(points) {
  try{return sphericalGeometry(points);}
  catch(error){if(error instanceof TypeError&&['Recheck an unambiguous road geometry.','Recheck a road with a usable geometry.'].includes(error.message))fail(error.message);throw error;}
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
