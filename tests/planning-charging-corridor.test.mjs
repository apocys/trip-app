import test from 'node:test';
import assert from 'node:assert/strict';
import {createPlanningOperations} from '../server/planning-operations.mjs';
import {createChargingProvider,createDynamicChargingProvider,CHARGING_ENDPOINT,DYNAMIC_CHARGING_ENDPOINT} from '../server/charging.mjs';
import {createChargingCorridorService} from '../server/charging-corridor.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';

// Actual adapters and operation admission; every HTTP reply below is synthetic.
const START=Date.parse('2026-10-05T12:00:00Z'),coordinates=[[2,47],[2.15,47.1],[2.3,47]];
function fixture(t,{limits,dynamicEnabled=true}={}) {
 let wall=0,publications=0;const attempts=[];
 const now=()=>START+wall,request={origin:{label:'TEST ONLY departure',coordinates:coordinates[0]},destination:{label:'TEST ONLY arrival',coordinates:coordinates[2]},waypoints:[]};
 const road={id:'charging-corridor-road',distanceMeters:35000,durationSeconds:2400,geometry:{type:'LineString',coordinates},legs:[{distanceMeters:35000,durationSeconds:2400}]};
 const entry={request,result:{status:'ready',...request,routes:[road],source:ROUTE_SOURCE,dataMode:'provider-reference',providerMode:'reference',fetchedAt:new Date(START).toISOString()},routes:[road],expiresAt:START+900000};
 const operations=createPlanningOperations({now,monotonicNow:()=>wall,...(limits?{limits}:{})});t.after(()=>operations.dispose());
 const root={quoteToken:'R'.repeat(32),routeId:road.id},principal='TEST ONLY charging principal';
 const issued=operations.begin({root,binding:{vehicle:{kind:'ev'}}},principal,{request,expiresAt:entry.expiresAt}),handle=operations.acquire(issued.token,principal);
 const options={signal:handle.signal,check:handle.check,allowance:handle.allowance,principal};
 const fetchImpl=async url=>{
  const endpoint=new URL(url);
  if(endpoint.href===DYNAMIC_CHARGING_ENDPOINT){attempts.push('dynamic');return new Response('id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage,etat_prise_type_combo_ccs\n'+[1,2,3,4].map(index=>`FRTEST00${index},en_service,libre,2026-10-05T12:00:00Z,fonctionnel`).join('\n')+'\n');}
  assert.equal(endpoint.origin+endpoint.pathname,CHARGING_ENDPOINT);assert.equal(endpoint.searchParams.get('limit'),'100');attempts.push('static');
  const where=endpoint.searchParams.get('where'),lat=where.match(/consolidated_latitude >= ([^ ]+) and consolidated_latitude <= ([^ ]+)/),lon=where.match(/consolidated_longitude >= ([^ ]+) and consolidated_longitude <= ([^ ]+)/),center=[(Number(lon[1])+Number(lon[2]))/2,(Number(lat[1])+Number(lat[2]))/2];
  const index=attempts.filter(value=>value==='static').length;
  return Response.json({total_count:1,results:[{id_station_itinerance:`FRSTATION00${index}`,id_pdc_itinerance:`FRTEST00${index}`,nom_station:'TEST ONLY source station '+index,adresse_station:'TEST ONLY charging avenue',consolidated_commune:'TEST ONLY town',consolidated_longitude:center[0],consolidated_latitude:center[1],consolidated_is_lon_lat_correct:'True',puissance_nominale:150,prise_type_combo_ccs:'true'}]});
 };
 const dynamicProvider=createDynamicChargingProvider({fetchImpl,now,enabled:dynamicEnabled}),provider=createChargingProvider({fetchImpl,now,dynamicProvider});
 const service=createChargingCorridorService({now,wallNow:()=>wall,wait:async milliseconds=>{wall+=milliseconds;},getRouteEntry:input=>{handle.assertRoad(input);return entry;},registerCorridor:result=>{publications++;return result;}});
 return {issued,handle,attempts,options,provider,search:()=>service.chargingCorridor(root,{...options,queryCharging:provider.query}),publications:()=>publications,allowance:()=>handle.snapshotAllowance().charging};
}

test('default planning allowance completes three cold charging areas plus one national feed; cache repeats spend nothing and fifth cold dispatch rejects',async t=>{
 const f=fixture(t),result=await f.search();
 assert.equal(result.status,'ready');assert.equal(result.queryCount,3);assert.equal(result.stations.length,3);assert.ok(result.stations.every(station=>station.points[0].availability==='available'&&station.points[0].availabilityFreshness==='fresh'));assert.equal(f.publications(),1);
 assert.deepEqual(f.attempts,['static','dynamic','static','static']);assert.deepEqual(f.allowance(),{limit:4,pending:0,spent:4,remaining:0});
 const repeated=await f.search();assert.equal(repeated.status,'ready');assert.equal(repeated.queryCount,3);assert.equal(f.publications(),2);assert.deepEqual(f.attempts,['static','dynamic','static','static']);assert.deepEqual(f.allowance(),{limit:4,pending:0,spent:4,remaining:0});
 await assert.rejects(f.provider.query({coordinates:[2.8,47.2],radiusKm:10},f.options),{code:'PLANNING_ALLOWANCE',status:429});assert.equal(f.attempts.length,4);assert.deepEqual(f.allowance(),{limit:4,pending:0,spent:4,remaining:0});
});

test('two-attempt allowance refuses the third cold charging dispatch and cannot publish a partial corridor',async t=>{
 const f=fixture(t,{limits:{charging:2}});
 await assert.rejects(f.search(),{code:'PLANNING_ALLOWANCE',status:429});assert.deepEqual(f.attempts,['static','dynamic']);assert.equal(f.publications(),0);assert.deepEqual(f.allowance(),{limit:2,pending:0,spent:2,remaining:0});
});

test('disabled national occupancy requires only three static charging attempts and does not manufacture availability',async t=>{
 const f=fixture(t,{dynamicEnabled:false}),result=await f.search();
 assert.equal(result.status,'ready');assert.equal(result.queryCount,3);assert.deepEqual(f.attempts,['static','static','static']);assert.deepEqual(f.allowance(),{limit:4,pending:0,spent:3,remaining:1});assert.ok(result.stations.every(station=>station.points[0].availability==='unknown'));
});
