import test from 'node:test';
import assert from 'node:assert/strict';
import {modelFuelStationReachability,fuelReachabilityContext,fuelReachabilityMessages} from '../public/fuel-reachability.mjs';
const now=Date.now(),point=(label,lon)=>({label:'TEST ONLY '+label,coordinates:[lon,48]}),origin=point('origin',2),destination=point('destination',3),station={id:'station-1',address:'TEST ONLY station',city:'Paris',coordinates:{lon:2.5,lat:48}};
const road=(request,legs,id='road')=>({id,distanceMeters:legs.reduce((sum,value)=>sum+value,0),durationSeconds:legs.length*1000,legs:legs.map(distanceMeters=>({distanceMeters,durationSeconds:1000})),geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(row=>row.coordinates)}});
function setup({stops=[],insertionAfterStop=0,legs=[100000,100000],energy={}}={}){
 const request={origin,destination,waypoints:stops.map(stop=>stop.point)},snapshot={historical:false,origin,destination,stops,selectedRouteId:'base-road',result:{status:'ready',sandbox:false,dataMode:'provider-reference',providerMode:'configured',routingProvider:'osrm',source:{name:'OSRM road service',url:'https://project-osrm.org/'},quoteToken:'r'.repeat(32),quoteExpiresAt:new Date(now+600000).toISOString(),fetchedAt:new Date(now).toISOString(),...request,routes:[road(request,Array(stops.length+1).fill(100000),'base-road')]}},routeRequest={...request,waypoints:[...request.waypoints.slice(0,insertionAfterStop),{label:`${station.address}, ${station.city}`,coordinates:[station.coordinates.lon,station.coordinates.lat]},...request.waypoints.slice(insertionAfterStop)]};
 return {snapshot,station,insertionAfterStop,kind:'diesel',now,energyDraft:{capacity:'60',initial:'15',reserve:'5',consumption:'6',stops:stops.map(stop=>({id:stop.id,pointIdentity:JSON.stringify(stop.point),required:false,offers:[]})),...energy},result:{stationId:station.id,status:'ready',fetchedAt:new Date(now).toISOString(),routeSource:structuredClone(snapshot.result.source),routeRequest,route:road(routeRequest,legs)}};
}
const stop={id:'stop-1',point:point('break',2.2),kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
test('modeled station range uses routed metres and explicitly declared starting energy/reserve',()=>{
 const input=setup(),before=structuredClone(input),value=modelFuelStationReachability(input);
 assert.deepEqual(value,{status:'modeled-reachable',reason:null,distanceMeters:100000,usedMilliUnits:6000,arrivalMilliUnits:9000});assert.deepEqual(input,before);
 assert.equal(modelFuelStationReachability(setup({energy:{initial:'10'}})).status,'outside-declared-reserve');
 assert.equal(modelFuelStationReachability(setup({energy:{initial:'11'}})).status,'modeled-reachable');
});
test('ordered road legs are accumulated to the insertion, with integer ceilings per leg',()=>{
 const input=setup({stops:[stop],insertionAfterStop:1,legs:[1,1,100000],energy:{initial:'5.002'}}),value=modelFuelStationReachability(input);
 assert.equal(value.distanceMeters,2);assert.equal(value.usedMilliUnits,2);assert.equal(value.arrivalMilliUnits,5000);assert.equal(value.status,'modeled-reachable');
 assert.equal(modelFuelStationReachability({...input,energyDraft:{...input.energyDraft,initial:'5.001'}}).status,'outside-declared-reserve');
});
test('previous energy offers, missing rows and stale point bindings prevent range authority',()=>{
 for(const edit of [input=>input.energyDraft.stops=[],input=>input.energyDraft.stops[0].offers=[{quantity:'20'}],input=>input.energyDraft.stops[0].required=true,input=>delete input.energyDraft.stops[0].offers,input=>input.energyDraft.stops[0].pointIdentity='other']){
  const input=setup({stops:[stop],insertionAfterStop:1,legs:[10000,10000,100000]});edit(input);const value=modelFuelStationReachability(input);assert.equal(value.status,'unknown');assert.equal(value.reason,'prior-purchase-unknown');
 }
 const input=setup({stops:[stop],insertionAfterStop:0,legs:[10000,10000,100000]});input.energyDraft.stops[0].offers=[{quantity:'20'}];assert.equal(modelFuelStationReachability(input).status,'modeled-reachable','Later offers do not precede the inserted station');
});
test('missing and invalid departure inputs never imply full tank or reachable station',()=>{
 for(const energy of [{initial:''},{capacity:''},{reserve:''},{consumption:''},{initial:'61'},{initial:'-1'},{consumption:'0'},{reserve:'61'},{initial:'1e2'}])assert.equal(modelFuelStationReachability(setup({energy})).status,'unknown');
 assert.equal(modelFuelStationReachability({...setup(),kind:'ev'}).status,'unknown');
 const input=setup({legs:[0,100000],energy:{initial:'0',reserve:'0'}});assert.equal(modelFuelStationReachability(input).status,'outside-declared-reserve','Zero starting energy is never a reachable guarantee, including a zero-length leg');
});
test('mismatched station/order/origin/source and missing provider leg lengths stay unknown',()=>{
 for(const edit of [input=>input.result.route.legs=[],input=>input.result.route.legs[0].distanceMeters=100000.1,input=>input.result.route.distanceMeters=1,input=>input.result.routeRequest.origin=destination,input=>input.result.routeRequest.waypoints[0].coordinates=[0,0],input=>input.result.routeRequest.waypoints[0].label='different',input=>input.result.routeSource.url='https://different.example',input=>input.result.stationId='station-2',input=>input.result.route.geometry.coordinates=[[0,0],[1,1]],input=>input.snapshot.result.waypoints=[destination]]){
  const input=setup();edit(input);assert.equal(modelFuelStationReachability(input).status,'unknown');
 }
 const offRoadStop={...stop,point:{...stop.point,coordinates:[2.2,48.2]}},input=setup({stops:[offRoadStop],insertionAfterStop:1,legs:[10000,10000,100000]});input.result.route.geometry.coordinates=[origin.coordinates,input.result.routeRequest.waypoints[1].coordinates,offRoadStop.point.coordinates,destination.coordinates];assert.equal(modelFuelStationReachability(input).status,'unknown','Road geometry must pass the requested points in order');
});
test('historical or expired road facts cannot regain authority by recalculating range',()=>{
 for(const edit of [input=>input.snapshot.historical=true,input=>input.snapshot.result.quoteExpiresAt=new Date(now).toISOString(),input=>input.result.fetchedAt=new Date(now-900001).toISOString(),input=>input.result.fetchedAt=new Date(now+1).toISOString()]){const input=setup();edit(input);assert.equal(modelFuelStationReachability(input).status,'unknown');}
});
test('departure and previous-purchase context changes invalidate a cached comparison without renewing sources',()=>{
 const draft=setup().energyDraft,key=JSON.stringify(fuelReachabilityContext(draft));
 for(const field of ['initial','capacity','reserve','consumption'])assert.notEqual(JSON.stringify(fuelReachabilityContext({...draft,[field]:'1'})),key,field);
 const changed={...draft,stops:[{id:'stop-1',required:true,offers:[{quantity:'10'}]}]};assert.notEqual(JSON.stringify(fuelReachabilityContext(changed)),key);
 assert.equal(fuelReachabilityContext(draft).initial,'15');assert.equal(Object.hasOwn(fuelReachabilityContext(draft),'quoteExpiresAt'),false);
 assert.deepEqual(Object.keys(fuelReachabilityMessages.en),Object.keys(fuelReachabilityMessages.fr));
});
