import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeOsrmGuidance,normalizeTomtomGuidance} from '../server/guidance.mjs';
import {createGeographyProvider} from '../server/geography.mjs';

const a=[2.29,48.85],b=[2.291,48.85],c=[2.291,48.851],d=[2.292,48.851];
const step=(type,points,distance,duration,modifier=undefined)=>({name:'Avenue de la Bourdonnais',ref:'D 7',destinations:'Paris',distance,duration,
  geometry:{type:'LineString',coordinates:points},maneuver:{type,modifier,location:points[0],bearing_before:90,bearing_after:0}});
const leg=(points=[a,b,c])=>({distance:200,duration:40,steps:[step('depart',points.slice(0,2),100,20),step('turn',points.slice(1),100,20,'left'),step('arrive',[points.at(-1),points.at(-1)],0,0)]});
const route=()=>({distance:200,duration:40,geometry:{type:'LineString',coordinates:[a,b,c]},legs:[leg()]});
const lanes=()=>({geocode:{active:false,lastStart:-Infinity},route:{active:false,lastStart:-Infinity}});
const request={origin:{label:'Tour Eiffel',coordinates:a},destination:{label:'École Militaire',coordinates:c}};

test('OSRM actual turn geometry, provider directions and only maneuver intersection lanes survive normalization',()=>{
 const candidate=route(),turn=candidate.legs[0].steps[1];
 turn.intersections=[{location:b,lanes:[{indications:['left','straight'],valid:true},{indications:['right'],valid:false}]},{location:c,lanes:[{indications:['right'],valid:true}]}];
 const result=normalizeOsrmGuidance(candidate,1);
 assert.equal(result.status,'ready');assert.equal(result.steps.length,3);assert.equal(result.steps[1].maneuver.modifier,'left');
 assert.equal(result.steps[1].lanes.length,2);assert.deepEqual(result.steps[1].geometry.coordinates,[b,c]);
 assert.equal(result.steps[1].name,'Avenue de la Bourdonnais');assert.equal(result.steps[1].distanceMeters,100);
 result.steps[1].geometry.coordinates[0][0]=3;assert.equal(turn.geometry.coordinates[0][0],2.291);
});

test('OSRM multiple legs preserve all ordered waypoint arrivals and departures',()=>{
 const candidate=route();candidate.legs.push(leg([c,d,[2.292,48.852]]));candidate.distance=400;candidate.duration=80;
 candidate.geometry.coordinates=[a,b,c,d,[2.292,48.852]];
 const result=normalizeOsrmGuidance(candidate,2);
 assert.equal(result.status,'ready');assert.deepEqual(result.steps.map(value=>[value.legIndex,value.stepIndex,value.maneuver.type]),[[0,0,'depart'],[0,1,'turn'],[0,2,'arrive'],[1,0,'depart'],[1,1,'turn'],[1,2,'arrive']]);
 assert.equal(normalizeOsrmGuidance(candidate,1).status,'unavailable');
});

test('OSRM roundabout exits and documented future maneuver turn fallback retain reported modifiers',()=>{
 const candidate=route(),maneuver=candidate.legs[0].steps[1].maneuver;
 maneuver.type='roundabout';maneuver.exit=3;
 assert.equal(normalizeOsrmGuidance(candidate,1).steps[1].maneuver.exit,3);
 delete maneuver.exit;maneuver.type='future maneuver';
 assert.equal(normalizeOsrmGuidance(candidate,1).steps[1].maneuver.type,'turn');
 delete maneuver.modifier;assert.equal(normalizeOsrmGuidance(candidate,1).status,'unavailable');
});

test('OSRM malformed instructions fail closed without accepting partial or invented driving',()=>{
 const mutations=[
  value=>delete value.legs,value=>value.legs[0].steps=[],value=>value.legs[0].steps[0].maneuver.type='turn',
  value=>value.legs[0].steps[1].maneuver.modifier='LEFT',value=>value.legs[0].steps[1].maneuver.location=d,
  value=>value.legs[0].steps[1].maneuver.bearing_after=360,value=>value.legs[0].steps[1].distance='100',
  value=>value.legs[0].steps[1].name='wrong\u202eleft',value=>value.legs[0].steps[1].ref='x'.repeat(241),
  value=>value.legs[0].steps[1].geometry.coordinates=[[181,48],c],value=>value.legs[0].steps[1].geometry.coordinates=[d,c],
  value=>value.legs[0].steps[1].intersections=[{location:b,lanes:[{indications:['left'],valid:'true'}]}],
  value=>value.legs[0].steps[1].intersections=[{location:b,lanes:[{indications:['future'],valid:true}]}],
  value=>value.legs[0].steps[1].maneuver.exit=2,value=>value.legs[0].distance=300,
  value=>value.duration=100,value=>value.geometry.coordinates[0]=d,
 ];
 for(const mutate of mutations){const candidate=route();mutate(candidate);assert.deepEqual(normalizeOsrmGuidance(candidate,1),{status:'unavailable',steps:[]});}
});

test('OSRM bounded guidance rejects oversized steps and geometry but permits repeated boundary coordinates',()=>{
 const candidate=route();candidate.legs[0].steps=Array(2001).fill(candidate.legs[0].steps[1]);
 assert.equal(normalizeOsrmGuidance(candidate,1).status,'unavailable');
 const large=route();large.legs[0].steps[0].geometry.coordinates=Array(20001).fill(a);
 assert.equal(normalizeOsrmGuidance(large,1).status,'unavailable');
 assert.equal(normalizeOsrmGuidance(route(),1).status,'ready');
});

test('route provider requests actual OSRM steps and keeps valid previews with missing or malformed guidance',async()=>{
 for(const corrupt of [false,true]) {
  let url;const candidate=route();if(corrupt)candidate.legs[0].steps[1].maneuver.location=d;
  const geo=createGeographyProvider({enabled:true,routingEnabled:true,lanes:lanes(),fetchImpl:async value=>{url=new URL(value);return Response.json({code:'Ok',routes:[candidate]});}});
  const result=await geo.route(request);
  assert.equal(url.searchParams.get('steps'),'true');assert.equal(result.status,'ready');assert.equal(result.routes[0].guidance.status,corrupt?'unavailable':'ready');
  assert.deepEqual(result.routes[0].geometry,candidate.geometry);assert.equal(result.routes[0].tolls.costCents,null);
 }
 const candidate=route();delete candidate.legs;
 const geo=createGeographyProvider({enabled:true,routingEnabled:true,lanes:lanes(),fetchImpl:async()=>Response.json({code:'Ok',routes:[candidate]})});
 assert.equal((await geo.route(request)).routes[0].guidance.status,'unavailable');
});

const point=coordinates=>({longitude:coordinates[0],latitude:coordinates[1]});
const instruction=(maneuver,coordinates,index,offset,time)=>({maneuver,point:point(coordinates),pointIndex:index,routeOffsetInMeters:offset,travelTimeInSeconds:time,street:'Avenue de la Bourdonnais',roadNumbers:['D7'],signpostText:'École Militaire'});
const tomtomRoute=()=>({summary:{lengthInMeters:200,travelTimeInSeconds:40},legs:[{points:[a,b,c].map(point)}],guidance:{instructions:[instruction('DEPART',a,0,0,0),instruction('TURN_LEFT',b,1,100,20),instruction('ARRIVE',c,2,200,40)]}});

test('TomTom coded actual maneuvers and cumulative estimates become step geometry without guessed bearings',()=>{
 const result=normalizeTomtomGuidance(tomtomRoute(),1);
 assert.equal(result.status,'ready');assert.equal(result.steps.length,3);assert.equal(result.steps[1].maneuver.type,'turn');assert.equal(result.steps[1].maneuver.modifier,'left');
 assert.equal(result.steps[1].maneuver.bearingBefore,null);assert.equal(result.steps[1].durationSeconds,20);assert.equal(result.steps[1].ref,'D7');
 assert.deepEqual(result.steps[0].geometry.coordinates,[a,b]);assert.deepEqual(result.steps[1].geometry.coordinates,[b,c]);
});

test('TomTom instructions between vertices split their actual indexed segment',()=>{
 const candidate=tomtomRoute(),between=[2.2905,48.85];candidate.guidance.instructions[1]=instruction('TURN_RIGHT',between,0,50,10);
 const result=normalizeTomtomGuidance(candidate,1);
 assert.equal(result.status,'ready');assert.deepEqual(result.steps[0].geometry.coordinates,[a,between]);assert.deepEqual(result.steps[1].geometry.coordinates,[between,b,c]);
});

test('TomTom ordered provider waypoints close a leg and structurally depart at same actual location',()=>{
 const candidate=tomtomRoute();candidate.legs=[{points:[a,b].map(point)},{points:[b,c].map(point)}];candidate.guidance.instructions[1].maneuver='WAYPOINT_RIGHT';
 const result=normalizeTomtomGuidance(candidate,2);
 assert.equal(result.status,'ready');assert.deepEqual(result.steps.map(value=>[value.legIndex,value.stepIndex,value.maneuver.type]),[[0,0,'depart'],[0,1,'arrive'],[1,0,'depart'],[1,1,'arrive']]);
 assert.deepEqual(result.steps[1].maneuver.location,result.steps[2].maneuver.location);assert.equal(result.steps[2].maneuver.modifier,null);
});

test('TomTom malformed, reversed, partial, unsupported or unlocated guidance fails closed',()=>{
 const mutations=[value=>delete value.guidance,value=>value.guidance.instructions[1].maneuver='NEW_UNSUPPORTED',
  value=>value.guidance.instructions[1].routeOffsetInMeters=-1,value=>value.guidance.instructions[1].travelTimeInSeconds=41,
  value=>value.guidance.instructions[1].pointIndex=3,value=>value.guidance.instructions[1].point=point(d),
  value=>value.guidance.instructions[0].maneuver='FOLLOW',value=>value.guidance.instructions.at(-1).routeOffsetInMeters=150,
  value=>value.guidance.instructions[1].roadNumbers=['x'.repeat(241)],value=>value.guidance.instructions[1].street='bad\u0000',
  value=>value.guidance.instructions[1].roundaboutExitNumber=3,value=>value.guidance.instructions[1].maneuver='WAYPOINT_REACHED'];
 for(const mutate of mutations){const candidate=tomtomRoute();mutate(candidate);assert.deepEqual(normalizeTomtomGuidance(candidate,1),{status:'unavailable',steps:[]});}
});

test('TomTom route provider requests coded guidance inside existing operator flag and budget gates',async()=>{
 let upstream,reserves=0;const env={TRIP_ROUTING_PROVIDER:'tomtom',TRIP_TOMTOM_KEY:'fixture_only_not_a_real_key',TRIP_TOMTOM_ROUTING_ENABLED:'true'};
 const geo=createGeographyProvider({env,enabled:true,lanes:lanes(),budget:{reserve:async name=>{assert.equal(name,'routing');reserves++;return true;}},fetchImpl:async value=>{upstream=new URL(value);return Response.json({routes:[tomtomRoute()]});}});
 const result=await geo.route(request);assert.equal(result.status,'ready');assert.equal(result.source.url,'https://www.tomtom.com/legal/copyrights/');assert.equal(result.routes[0].guidance.status,'ready');assert.equal(upstream.searchParams.get('instructionsType'),'coded');assert.equal(reserves,1);
 assert.ok(!JSON.stringify(result).includes(env.TRIP_TOMTOM_KEY));
});

test('route streamed body limit remains bounded at eight MiB for instruction-bearing long trips',async()=>{
 let cancelled=false;
 const geo=createGeographyProvider({enabled:true,routingEnabled:true,lanes:lanes(),fetchImpl:async()=>new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(8388609));},cancel(){cancelled=true;}}))});
 const result=await geo.route(request);assert.equal(result.status,'unavailable');assert.equal(cancelled,true);
});
