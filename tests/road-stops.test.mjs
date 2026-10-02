import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestedRoadStops,roadPositionAtLegTime} from '../shared/road-stops.mjs';
import {angle,vector,R} from '../shared/road-areas.mjs';
const route={durationSeconds:11*3600,geometry:{type:'LineString',coordinates:[[2,48],[3,46],[4,44]]}};
test('road anchors split reported driving days, preserve destination and advance overnight dates',()=>{
  const anchors=suggestedRoadStops(route,{maxDailyDrivingHours:6,departureDate:'2026-12-31'});
  assert.equal(anchors.length,2);assert.equal(anchors[0].kind,'overnight-anchor');assert.equal(anchors[0].checkin,'2026-12-31');assert.equal(anchors[0].checkout,'2027-01-01');assert.equal(anchors[1].checkin,'2027-01-01');assert.deepEqual(anchors[1].coordinates,[4,44]);assert.equal(anchors[0].detourStatus,'unverified');assert.equal(anchors[0].planningBasis,'distance-only');assert.ok(anchors.every(anchor=>anchor.estimatedDrivingSeconds===null));assert.ok(anchors[0].coordinates[1]>44&&anchors[0].coordinates[1]<48);
});

const distance=points=>points.slice(1).reduce((total,p,index)=>total+angle(vector(points[index]),vector(p))*R,0);
const timedStep=(points,seconds,legIndex,stepIndex,type)=>({legIndex,stepIndex,distanceMeters:distance(points),durationSeconds:seconds,geometry:{type:'LineString',coordinates:points},maneuver:{type}});
function timedRoute(){
 const points=[[0,0],[1,0],[5,0]];
 return {geometry:{type:'LineString',coordinates:points},distanceMeters:distance(points),durationSeconds:36000,legs:[{distanceMeters:distance(points),durationSeconds:36000}],guidance:{status:'ready',steps:[timedStep(points.slice(0,2),28800,0,0,'depart'),timedStep(points.slice(1),7200,0,1,'continue'),timedStep([[5,0],[5,0]],0,0,2,'arrive')]}};
}
function waypointRoute(){
 const value=timedRoute();
 value.guidance.steps.splice(1,0,timedStep([[1,0],[1,0]],0,0,1,'arrive'));
 value.guidance.steps[2].legIndex=1;value.guidance.steps[2].stepIndex=0;value.guidance.steps[2].maneuver.type='depart';
 value.guidance.steps[3].legIndex=1;value.guidance.steps[3].stepIndex=1;
 value.legs=[{distanceMeters:distance([[0,0],[1,0]]),durationSeconds:28800},{distanceMeters:distance([[1,0],[5,0]]),durationSeconds:7200}];
 return value;
}
test('timed road position follows reported step speeds rather than whole-leg distance fractions',()=>{
 const source=timedRoute(),position=roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:18000});
 assert.ok(Math.abs(position.coordinates[0]-.625)<1e-8);
 assert.deepEqual({...position,coordinates:undefined},{coordinates:undefined,legIndex:0,elapsedSeconds:18000,legDurationSeconds:36000,planningBasis:'provider-step-time',approximate:true});
 assert.ok(Math.abs(roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:32400}).coordinates[0]-3)<1e-8);
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:0}).coordinates,[0,0]);
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:36000}).coordinates,[5,0]);
 const rounded=timedRoute();rounded.durationSeconds+=1;rounded.legs[0].durationSeconds+=1;
 assert.deepEqual(roadPositionAtLegTime(rounded,{legIndex:0,elapsedSeconds:36001}).coordinates,[5,0]);
 assert.equal(roadPositionAtLegTime(rounded,{legIndex:0,elapsedSeconds:36002}),null);
 assert.ok(Math.abs(roadPositionAtLegTime(rounded,{legIndex:0,elapsedSeconds:18000}).coordinates[0]-.625*36000/36001)<1e-8);
});
test('timed road position is local to the requested ordered waypoint leg',()=>{
 const source=waypointRoute();
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:28800}).coordinates,[1,0]);
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:0}).coordinates,[1,0]);
 assert.ok(Math.abs(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:3600}).coordinates[0]-3)<1e-8);
 assert.equal(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:3600}).legDurationSeconds,7200);
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:7200}).coordinates,[5,0]);
 assert.equal(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:7201}),null);
 assert.equal(roadPositionAtLegTime(source,{legIndex:2,elapsedSeconds:0}),null);
});
test('stationary provider delays remain time bearing and zero-duration waypoint legs keep their endpoint',()=>{
 const source=waypointRoute(),steps=source.guidance.steps;
 steps.splice(2,0,timedStep([[1,0],[1,0]],3600,1,0,'depart'));
 steps[3].stepIndex=1;steps[3].maneuver.type='continue';steps[3].durationSeconds=3600;steps[4].stepIndex=2;
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:1800}).coordinates,[1,0]);
 assert.deepEqual(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:3600}).coordinates,[1,0]);
 assert.ok(Math.abs(roadPositionAtLegTime(source,{legIndex:1,elapsedSeconds:5400}).coordinates[0]-3)<1e-8);
 const stationary={geometry:{type:'LineString',coordinates:[[0,0],[1,0]]},distanceMeters:distance([[0,0],[1,0]]),durationSeconds:60,legs:[{distanceMeters:0,durationSeconds:0},{distanceMeters:distance([[0,0],[1,0]]),durationSeconds:60}],guidance:{status:'ready',steps:[timedStep([[0,0],[0,0]],0,0,0,'depart'),timedStep([[0,0],[0,0]],0,0,1,'arrive'),timedStep([[0,0],[1,0]],60,1,0,'depart'),timedStep([[1,0],[1,0]],0,1,1,'arrive')]}};
 assert.deepEqual(roadPositionAtLegTime(stationary,{legIndex:0,elapsedSeconds:0}).coordinates,[0,0]);
 assert.equal(roadPositionAtLegTime(stationary,{legIndex:0,elapsedSeconds:1}),null);
});
test('timed road position rejects absent or malformed source timing without distance fallback',()=>{
 const changes=[value=>delete value.guidance,value=>value.guidance.status='unavailable',value=>value.guidance.steps=[],value=>delete value.legs,value=>value.legs=[],value=>value.legs={},value=>value.legs[0]=null,value=>value.legs[0].durationSeconds+=1000,value=>value.durationSeconds+=1000,value=>value.distanceMeters+=10000,value=>value.guidance.steps.reverse(),value=>value.guidance.steps.pop(),value=>value.guidance.steps[1].legIndex=1,value=>value.guidance.steps[1].stepIndex=3,value=>value.guidance.steps[1].geometry.coordinates[0]=[1.1,0],value=>value.guidance.steps[0].geometry.coordinates[0]=[0,.1],value=>value.guidance.steps[0].durationSeconds=0,value=>value.guidance.steps[0].durationSeconds=NaN,value=>value.geometry.coordinates=[[0,0],[5,1]],value=>value.geometry.coordinates=Array(2),value=>value.geometry.type='Point'];
 for(const change of changes){const source=timedRoute();change(source);assert.equal(roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:18000}),null);}
 for(const source of [null,{},route])assert.equal(roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:0}),null);
 const dogleg=timedRoute();dogleg.guidance.steps[0].geometry.coordinates=[[0,0],[.5,.1],[1,0]];dogleg.guidance.steps[0].distanceMeters=distance(dogleg.guidance.steps[0].geometry.coordinates);dogleg.distanceMeters=dogleg.guidance.steps.reduce((sum,step)=>sum+step.distanceMeters,0);dogleg.legs[0].distanceMeters=dogleg.distanceMeters;
 assert.equal(roadPositionAtLegTime(dogleg,{legIndex:0,elapsedSeconds:18000}),null);
});
test('timed road position accepts only bounded integer leg and elapsed selectors',()=>{
 for(const legIndex of [-1,9,.5,NaN,Infinity,'0',null])assert.equal(roadPositionAtLegTime(timedRoute(),{legIndex,elapsedSeconds:0}),null);
 for(const elapsedSeconds of [-1,36001,10000001,.5,NaN,Infinity,'0',null])assert.equal(roadPositionAtLegTime(timedRoute(),{legIndex:0,elapsedSeconds}),null);
 assert.equal(roadPositionAtLegTime(timedRoute(),{}),null);
});
test('timed positions retain geodesic geometry at high latitude and do not alias source coordinates',()=>{
 const points=[[179,70],[-179,70]],metres=distance(points),source={geometry:{type:'LineString',coordinates:points},distanceMeters:metres,durationSeconds:100,legs:[{distanceMeters:metres,durationSeconds:100}],guidance:{status:'ready',steps:[timedStep(points,100,0,0,'depart'),timedStep([points[1],points[1]],0,0,1,'arrive')]}};
 const before=structuredClone(source),middle=roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:50});
 assert.ok(Math.abs(Math.abs(middle.coordinates[0])-180)<1e-8);assert.ok(middle.coordinates[1]>70);
 middle.coordinates[0]=99;roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:100}).coordinates[0]=99;
 assert.deepEqual(source,before);
});
test('adding leg time lookup preserves existing timed and distance-only overnight anchors',()=>{
 const source=timedRoute(),options={maxDailyDrivingHours:6,departureDate:'2026-12-31'},before=suggestedRoadStops(source,options);
 roadPositionAtLegTime(source,{legIndex:0,elapsedSeconds:18000});
 assert.deepEqual(suggestedRoadStops(source,options),before);assert.ok(Math.abs(before[0].coordinates[0]-.625)<1e-8);assert.equal(before[0].planningBasis,'provider-step-time');
 const untimed={...source,guidance:undefined};assert.equal(roadPositionAtLegTime(untimed,{legIndex:0,elapsedSeconds:18000}),null);assert.equal(suggestedRoadStops(untimed,options)[0].planningBasis,'distance-only');
});
test('road anchor validation prevents excessive searches and impossible dates',()=>{
  for(const input of [{maxDailyDrivingHours:0,departureDate:'2026-01-01'},{maxDailyDrivingHours:6,departureDate:'2026-02-30'}])assert.throws(()=>suggestedRoadStops(route,input));
  assert.throws(()=>suggestedRoadStops({...route,durationSeconds:1000000},{maxDailyDrivingHours:2,departureDate:'2026-01-01'}));
  const one=suggestedRoadStops({...route,durationSeconds:3600},{maxDailyDrivingHours:6,departureDate:'2026-01-01'});assert.equal(one.length,1);assert.equal(one[0].kind,'destination');assert.equal(one[0].planningBasis,'route-total');assert.equal(one[0].estimatedDrivingSeconds,3600);
});
