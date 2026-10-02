import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationPhoneProvider,navigationPhonePlaces} from '../scripts/fixtures/navigation-phone.mjs';
import {createApp} from '../server/app.mjs';
import {buildNavigationHandoffs} from '../public/navigation.mjs';
const point=place=>({label:place.label,coordinates:[...place.coordinates]});

test('phone handoff fixture accepts public landmarks only and never enriches user GPS',async()=>{
 const {geographyProvider,calls}=navigationPhoneProvider();const found=await geographyProvider.geocode('Eiffel');assert.equal(found.status,'ready');assert.match(found.candidates[0].label,/TEST ONLY/);found.candidates[0].coordinates[0]=0;assert.deepEqual((await geographyProvider.geocode('Eiffel')).candidates[0].coordinates,[2.2945,48.8584]);assert.equal((await geographyProvider.geocode('unknown private address')).status,'no-results');assert.equal((await geographyProvider.reverse()).status,'unavailable');assert.deepEqual(calls,{geocode:3,roads:0,reverse:1});
});

test('actual route registry preserves public landmark order with unknown costs and synthetic guidance limits',async()=>{
 const {geographyProvider,calls}=navigationPhoneProvider(),app=createApp({env:{NODE_ENV:'production'},geographyProvider,fuelProvider:{query:async()=>{throw Error('Unexpected fuel query');}},chargingProvider:{query:async()=>{throw Error('Unexpected charging query');}},placesProvider:async()=>[]});await new Promise(resolve=>app.listen(0,'127.0.0.1',()=>resolve(undefined)));const base=`http://127.0.0.1:${(/** @type {import('node:net').AddressInfo} */(app.address())).port}`;
 try{const [origin,stop,destination]=navigationPhonePlaces.map(point),request={origin,destination,waypoints:[stop]},response=await fetch(base+'/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});assert.equal(response.status,200);const road=await response.json();assert.equal(road.status,'ready');assert.match(road.quoteToken,/^[A-Za-z0-9_-]{32}$/);assert.deepEqual(road.waypoints,[stop]);assert.deepEqual(road.routes[0].geometry.coordinates,[origin.coordinates,stop.coordinates,destination.coordinates]);assert.equal(road.routes[0].legs.length,2);assert.equal(road.routes[0].guidance.status,'unavailable');assert.equal(road.routes[0].totalCostCents,undefined);const exports=buildNavigationHandoffs({origin,destination,stops:[stop]});assert.equal(new URL(exports.google[0].url).searchParams.get('waypoints'),'48.8738,2.295');assert.equal(exports.legs.length,2);assert.equal((await fetch(base+'/api/readiness')).status,503);assert.deepEqual(calls,{geocode:0,roads:1,reverse:0});}finally{app.closeAllConnections();await new Promise(resolve=>app.close(()=>resolve(undefined)));}
});

test('fixture cannot fabricate a road for an unlisted point',async()=>{
 const {geographyProvider,calls}=navigationPhoneProvider();const road=await geographyProvider.route({origin:{label:'Unknown',coordinates:[0,0]},destination:point(navigationPhonePlaces[2])});assert.equal(road.status,'unavailable');assert.deepEqual(road.routes,[]);assert.equal(calls.roads,1);
});
