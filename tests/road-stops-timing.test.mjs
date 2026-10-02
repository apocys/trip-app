import test from 'node:test';
import assert from 'node:assert/strict';
import {suggestedRoadStops} from '../shared/road-stops.mjs';
import {angle,vector,R} from '../shared/road-areas.mjs';

const options={maxDailyDrivingHours:6,departureDate:'2026-12-31'};
const metres=points=>points.slice(1).reduce((sum,p,i)=>sum+angle(vector(points[i]),vector(p))*R,0);
const step=(points,durationSeconds,stepIndex,type)=>({legIndex:0,stepIndex,durationSeconds,distanceMeters:metres(points),geometry:{type:'LineString',coordinates:points},maneuver:{type}});
function asymmetric(){
  const points=[[0,0],[1,0],[5,0]];
  return {durationSeconds:36000,distanceMeters:metres(points),geometry:{type:'LineString',coordinates:points},guidance:{status:'ready',steps:[step(points.slice(0,2),28800,0,'depart'),step(points.slice(1),7200,1,'continue'),step([[5,0],[5,0]],0,2,'arrive')]}};
}
test('overnight seed balances reported driving time rather than equal road distance',()=>{
  const result=suggestedRoadStops(asymmetric(),options);
  assert.equal(result.length,2);
  assert.ok(Math.abs(result[0].coordinates[0]-.625)<1e-8,'five hours falls inside the slow first segment');
  assert.equal(result[0].planningBasis,'provider-step-time');
  assert.equal(result[0].estimatedDrivingSeconds,18000);
  assert.equal(result[0].approximate,true);
  assert.deepEqual(result.at(-1).coordinates,[5,0]);
});

const fallback=route=>{
  const result=suggestedRoadStops(route,options);
  assert.ok(result.every(anchor=>anchor.planningBasis==='distance-only'));
  assert.ok(result.every(anchor=>anchor.estimatedDrivingSeconds===null));
  assert.deepEqual(result.at(-1).coordinates,route.geometry.coordinates.at(-1));
  assert.ok(result.every(anchor=>anchor.approximate));
  return result;
};
test('unavailable or absent guidance uses labelled distance areas without invented daily times',()=>{
  for(const guidance of [undefined,{status:'unavailable',steps:asymmetric().guidance.steps},{status:'ready',steps:[]}]){
    const result=fallback({...asymmetric(),guidance});
    assert.ok(Math.abs(result[0].coordinates[0]-2.5)<1e-8);
  }
});
test('partial, reordered, disconnected or wrong-endpoint steps keep valid preview usable',()=>{
  const changes=[
    r=>r.guidance.steps.pop(),
    r=>r.guidance.steps.reverse(),
    r=>r.guidance.steps[1].stepIndex=3,
    r=>r.guidance.steps[1].legIndex=1,
    r=>r.guidance.steps[1].geometry.coordinates[0]=[1.01,0],
    r=>r.guidance.steps[0].geometry.coordinates[0]=[-.01,0],
    r=>r.guidance.steps.at(-1).geometry.coordinates=[[5.01,0],[5.01,0]],
    r=>r.guidance.steps[0].maneuver.type='continue',
    r=>r.guidance.steps.at(-1).maneuver.type='continue',
  ];
  for(const change of changes){const route=asymmetric();change(route);fallback(route);}
});
test('coherent same-endpoint dogleg and reversed interiors cannot move the hotel search off the selected road',()=>{
  for(const points of [[[0,0],[1,.3],[5,0]],[[0,0],[3,0],[.5,0],[5,0]]]){
    const route=asymmetric();
    route.guidance.steps=[step(points,36000,0,'depart'),step([[5,0],[5,0]],0,1,'arrive')];
    route.distanceMeters=metres(points); // Matching totals alone do not establish the selected path.
    const result=fallback(route);
    assert.ok(Math.abs(result[0].coordinates[1])<1e-8);
  }
});
test('inserted maneuver points on the selected arc preserve usable timing',()=>{
  const route=asymmetric();
  route.guidance.steps[0].geometry.coordinates=[[0,0],[.25,0],[.5,0],[1,0]];
  assert.equal(suggestedRoadStops(route,options)[0].planningBasis,'provider-step-time');
  route.geometry.coordinates=[[0,0],[.4,0],[1,0],[3,0],[5,0]];
  assert.equal(suggestedRoadStops(route,options)[0].planningBasis,'provider-step-time');
});
test('inconsistent, nonfinite, oversized or impossible reported timing fails closed',()=>{
  const changes=[
    r=>r.guidance.steps[0].durationSeconds+=1000,
    r=>r.guidance.steps[0].distanceMeters+=10000,
    r=>r.guidance.steps[0].durationSeconds=NaN,
    r=>r.guidance.steps[0].durationSeconds=-1,
    r=>r.guidance.steps[0].durationSeconds=10000001,
    r=>r.guidance.steps[0].distanceMeters=Infinity,
    r=>r.guidance.steps[0].distanceMeters=-1,
    r=>r.guidance.steps[0].distanceMeters=50000001,
    r=>r.guidance.steps[0].durationSeconds=0,
    r=>r.guidance.steps[0].geometry.coordinates[0]=[NaN,0],
    r=>r.guidance.steps[0].geometry.coordinates[0]=[181,0],
    r=>r.guidance.steps[0].geometry.coordinates[0]=Array(2),
    r=>r.guidance.steps[0].geometry.coordinates=Array(2),
    r=>r.guidance.steps[0].geometry.coordinates=Array.from({length:20001},()=>[0,0]),
    r=>r.guidance.steps=Array(2001).fill(r.guidance.steps[0]),
    r=>r.legs=[null],
    r=>r.legs={},
    r=>r.legs=[{distanceMeters:r.distanceMeters,durationSeconds:r.durationSeconds+1000}],
  ];
  for(const change of changes){const route=asymmetric();change(route);fallback(route);}
});
test('total coordinate and unique coordinate bounds reject otherwise coherent normalized guidance',()=>{
  const stationary={geometry:{type:'LineString',coordinates:[[0,0],[0,0]]},distanceMeters:0,durationSeconds:36000,guidance:{status:'ready',steps:Array.from({length:6},(_,index)=>step(Array.from({length:19000},()=>[0,0]),6000,index,index===0?'depart':index===5?'arrive':'continue'))}};
  fallback(stationary);
  const first=Array.from({length:11000},(_,i)=>[i/100000,0]);
  const last=Array.from({length:11000},(_,i)=>[(i+10999)/100000,0]);
  const points=[first[0],last.at(-1)];
  fallback({geometry:{type:'LineString',coordinates:points},durationSeconds:36000,distanceMeters:metres(points),guidance:{status:'ready',steps:[step(first,18000,0,'depart'),step(last,18000,1,'arrive')]}});
});
test('stationary positive-duration steps remain time bearing without dividing by zero',()=>{
  const points=[[0,0],[1,0]],route={geometry:{type:'LineString',coordinates:points},distanceMeters:metres(points),durationSeconds:36000,guidance:{status:'ready',steps:[
    step([[0,0],[0,0]],28800,0,'depart'),step(points,7200,1,'continue'),step([[1,0],[1,0]],0,2,'arrive')
  ]}};
  const result=suggestedRoadStops(route,options);
  assert.deepEqual(result[0].coordinates,[0,0]);
  assert.equal(result[0].planningBasis,'provider-step-time');
  assert.equal(result[0].estimatedDrivingSeconds,18000);
});
test('rounded total seconds stay conserved; harmless tiny zero-duration steps are allowed',()=>{
  const route=asymmetric();route.durationSeconds+=1;
  const result=suggestedRoadStops(route,options);
  assert.equal(result[0].planningBasis,'provider-step-time');
  assert.equal(result.reduce((sum,a)=>sum+a.estimatedDrivingSeconds,0),36001);
  route.guidance.steps.splice(1,0,step([[1,0],[1.000001,0]],0,1,'continue'));
  route.guidance.steps[2].geometry.coordinates[0]=[1.000001,0];
  route.guidance.steps[2].stepIndex=2;route.guidance.steps[3].stepIndex=3;
  assert.equal(suggestedRoadStops(route,options)[0].planningBasis,'provider-step-time');
});
test('antimeridian and high latitude interpolate on actual geodesic arcs',()=>{
  const points=[[179,70],[-179,70]],route={geometry:{type:'LineString',coordinates:points},durationSeconds:36000,distanceMeters:metres(points),guidance:{status:'ready',steps:[step(points,36000,0,'depart'),step([points[1],points[1]],0,1,'arrive')]}};
  const result=suggestedRoadStops(route,options);
  assert.equal(result[0].planningBasis,'provider-step-time');
  assert.ok(Math.abs(Math.abs(result[0].coordinates[0])-180)<1e-8);
  assert.ok(result[0].coordinates[1]>70,'geodesic bends toward the pole');
  assert.ok(Math.abs(metres([points[0],result[0].coordinates,points[1]])-metres(points))<.01);
  const without={...route,guidance:undefined};
  assert.ok(Math.abs(Math.abs(fallback(without)[0].coordinates[0])-180)<1e-8);
});
test('balanced multi-leg guidance validates each leg and keeps correct overnight dates',()=>{
  const route=asymmetric();
  route.guidance.steps.splice(1,0,step([[1,0],[1,0]],0,1,'arrive'));
  route.guidance.steps[2].legIndex=1;route.guidance.steps[2].stepIndex=0;route.guidance.steps[2].maneuver.type='depart';
  route.guidance.steps[3].legIndex=1;route.guidance.steps[3].stepIndex=1;
  route.legs=[{distanceMeters:metres([[0,0],[1,0]]),durationSeconds:28800},{distanceMeters:metres([[1,0],[5,0]]),durationSeconds:7200}];
  const result=suggestedRoadStops(route,options);
  assert.equal(result[0].planningBasis,'provider-step-time');
  assert.equal(result[0].checkout,'2027-01-01');assert.equal(result[1].checkin,'2027-01-01');assert.equal(result[1].checkout,'2027-01-02');
  route.legs[0].durationSeconds+=1000;fallback(route);
});
test('destination-only day has a route-total estimate; fourteen-day bounds and month rollovers remain exact',()=>{
  const route=asymmetric();route.durationSeconds=3600;
  const one=suggestedRoadStops(route,options);
  assert.equal(one[0].planningBasis,'route-total');assert.equal(one[0].estimatedDrivingSeconds,3600);
  const fourteen=suggestedRoadStops({...route,durationSeconds:14*6*3600},{...options,departureDate:'2028-02-28'});
  assert.equal(fourteen.length,14);assert.equal(fourteen[0].checkout,'2028-02-29');assert.equal(fourteen[1].checkout,'2028-03-01');assert.equal(fourteen.at(-1).checkout,'2028-03-13');
  assert.throws(()=>suggestedRoadStops({...route,durationSeconds:14*6*3600+1},options));
  assert.throws(()=>suggestedRoadStops(route,{...options,departureDate:'9999-12-31'}));
});
test('source geometry, steps, options and returned endpoints do not share mutable coordinates',()=>{
  const route=asymmetric(),before=structuredClone(route),input={...options};
  const result=suggestedRoadStops(route,input);
  assert.deepEqual(route,before);assert.deepEqual(input,options);
  result[0].coordinates[0]=99;result.at(-1).coordinates[0]=99;
  assert.deepEqual(route,before);
});
