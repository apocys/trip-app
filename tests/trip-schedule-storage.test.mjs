import {tripRoadTimingBasis} from '../public/trip-schedule.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { roadSnapshotForStorage, readRoadDrafts, saveRoadDraft } from '../public/route-drafts.mjs';

const key = 'miloroute.road-drafts.v1';
const stop = (id, kind = 'break') => ({id,point:{label:`Public address ${id}`,coordinates:[3,47]},kind,reservation:'planned',checkin:kind==='stay'?'2026-10-08':null,checkout:kind==='stay'?'2026-10-09':null,phone:null,sourceUrl:null,party:null});
const snapshot = (stops = [stop('pause'),stop('hotel','stay')]) => ({origin:{label:'Paris',coordinates:[2,48]},destination:{label:'Lyon',coordinates:[4,45]},stops,selectedRouteId:'road',result:{dataMode:'provider-reference',waypoints:stops.map(item=>item.point),routes:[{id:'road',distanceMeters:9000,durationSeconds:900,legs:Array.from({length:stops.length+1},()=>({distanceMeters:9000/(stops.length+1),durationSeconds:900/(stops.length+1)})),geometry:{type:'LineString',coordinates:[[2,48],[4,45]]}}]}});
const schedule = () => ({version:1,timeZone:'Europe/Paris',departureTime:'08:30',stops:[{stopId:'pause',breakMinutes:25,nextDepartureLocal:null},{stopId:'hotel',breakMinutes:null,nextDepartureLocal:'2026-10-09T09:00'}]});
const preferences = () => ({destination:'Nice',departureDate:'2026-10-08',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}});
const storage = () => {const values=new Map();return {getItem:item=>values.get(item)??null,setItem:(item,value)=>values.set(item,value),removeItem:item=>values.delete(item)};};
const storedRecord = route => ({id:'stored-road',name:'Public route',savedAt:'2026-10-01T10:00:00.000Z',snapshot:route,preferences:preferences()});

test('road history persists only explicit schedule assumptions with a detached exact whitelist', () => {
  const route=snapshot();route.schedule=schedule();route.historical=true;route.arrivalInstant='computed-arrival';route.schedulePreview={destinationInstant:'computed-destination'};
  const before=structuredClone(route), safe=roadSnapshotForStorage(route);
  assert.deepEqual(safe.schedule,schedule());assert.deepEqual(route,before);
  assert.deepEqual(Object.keys(safe.schedule),['version','timeZone','departureTime','stops']);
  assert.deepEqual(Object.keys(safe.schedule.stops[0]),['stopId','breakMinutes','nextDepartureLocal']);
  assert.doesNotMatch(JSON.stringify(safe),/computed-arrival|computed-destination|schedulePreview|historical/);
  safe.schedule.stops[0].breakMinutes=40;safe.schedule.timeZone='UTC';
  assert.deepEqual(route,before);
});

test('explicit schedule settings round-trip across save and compromised-local-storage projection', () => {
  const route=snapshot();route.schedule=schedule();const store=storage();
  assert.equal(saveRoadDraft({name:'Timed road',snapshot:route,preferences:preferences()},store),true);
  assert.deepEqual(readRoadDrafts(store)[0].snapshot.schedule,schedule());
  const compromised=storedRecord(route);compromised.quoteToken='private-ticket';compromised.snapshot.result.destinationInstant='computed-destination';
  store.setItem(key,JSON.stringify([compromised]));
  const reopened=readRoadDrafts(store);assert.equal(reopened.length,1);assert.deepEqual(reopened[0].snapshot.schedule,schedule());
  assert.doesNotMatch(JSON.stringify(reopened),/private-ticket|quoteToken|computed-destination|destinationInstant/);
});

test('legacy eight-stop roads reopen without inventing timing assumptions', () => {
  const stops=Array.from({length:8},(_,index)=>stop(`pause-${index}`)),route=snapshot(stops),store=storage();
  store.setItem(key,JSON.stringify([storedRecord(route)]));
  const [reopened]=readRoadDrafts(store);assert.deepEqual(reopened.snapshot.stops,stops);assert.equal(Object.hasOwn(reopened.snapshot,'schedule'),false);
  assert.equal(saveRoadDraft({name:'Legacy road',snapshot:route,preferences:preferences()},store),true);
  assert.equal(readRoadDrafts(store).length,2);assert.equal(Object.hasOwn(readRoadDrafts(store)[0].snapshot,'schedule'),false);
});

test('invalid optional sidecars are discarded independently while valid road history survives', () => {
  const invalid=[null,undefined,{}, {...schedule(),timeZone:'System/Local'},{...schedule(),departureTime:'24:00'}, {...schedule(),version:2}];
  for(const duration of [-1,1441,1.5,'30',Infinity]){const value=schedule();value.stops[0].breakMinutes=duration;invalid.push(value);}
  for(const id of ['unknown','hotel']){const value=schedule();value.stops[0].stopId=id;invalid.push(value);}
  const missing=schedule();missing.stops.pop();invalid.push(missing);
  const wrongKind=schedule();wrongKind.stops[0].nextDepartureLocal='2026-10-08T11:00';invalid.push(wrongKind);
  const invalidDate=schedule();invalidDate.stops[1].nextDepartureLocal='2026-02-30T09:00';invalid.push(invalidDate);
  for(const value of invalid){
    const route=snapshot();route.schedule=value;const store=storage();
    assert.equal(Object.hasOwn(roadSnapshotForStorage(route),'schedule'),false);
    assert.equal(saveRoadDraft({name:'Road remains available',snapshot:route,preferences:preferences()},store),true);
    assert.equal(readRoadDrafts(store).length,1);assert.equal(Object.hasOwn(readRoadDrafts(store)[0].snapshot,'schedule'),false);
  }
});

test('extra schedule secrets or computed timestamps never reach storage from compromised JSON', () => {
  const cases=[{...schedule(),quoteToken:'private-ticket'},{...schedule(),arrivalInstant:'computed-arrival'},{...schedule(),history:true}];
  const rowSecret=schedule();rowSecret.stops[0].offerId='private-offer';cases.push(rowSecret);
  const rowComputed=schedule();rowComputed.stops[1].departureInstant='computed-departure';cases.push(rowComputed);
  for(const value of cases){
    const route=snapshot();route.schedule=value;const store=storage();store.setItem(key,JSON.stringify([storedRecord(route)]));
    const reopened=readRoadDrafts(store);assert.equal(reopened.length,1);assert.equal(Object.hasOwn(reopened[0].snapshot,'schedule'),false);
    assert.doesNotMatch(JSON.stringify(reopened),/private-ticket|private-offer|computed-arrival|computed-departure|quoteToken|offerId|arrivalInstant|departureInstant/);
  }
});

test('schedule rows follow stored stop identity and order, including explicit unknown timings', () => {
  const route=snapshot();route.schedule=schedule();route.schedule.stops.reverse();
  const safe=roadSnapshotForStorage(route);assert.deepEqual(safe.schedule,schedule());
  const unknown=snapshot();unknown.schedule={version:1,timeZone:'Europe/London',departureTime:null,stops:unknown.stops.map(item=>({stopId:item.id,breakMinutes:null,nextDepartureLocal:null}))};
  assert.deepEqual(roadSnapshotForStorage(unknown).schedule,unknown.schedule);
  const direct=snapshot([]);direct.schedule={version:1,timeZone:'UTC',departureTime:'00:00',stops:[]};
  assert.deepEqual(roadSnapshotForStorage(direct).schedule,direct.schedule);
});

test('saved explicit energy activity round-trips without quotes, inventory or computed times',()=>{
 for(const activitySeconds of [0,600,null,31536000]){
  const route=snapshot();route.schedule=schedule();route.schedule.stops[0].activitySeconds=activitySeconds;const store=storage();
  assert.equal(saveRoadDraft({name:'Activity timing',snapshot:route,preferences:preferences()},store),true);
  assert.deepEqual(readRoadDrafts(store)[0].snapshot.schedule,route.schedule);
  assert.deepEqual(Object.keys(readRoadDrafts(store)[0].snapshot.schedule.stops[0]),['stopId','breakMinutes','nextDepartureLocal','activitySeconds']);
 }
});

test('copyright link compatibility never migrates saved source identity or revives road/traffic authority',()=>{for(const url of ['https://www.tomtom.com/legal/copyrights/','https://www.tomtom.com/copyright']){const road=snapshot();road.result.source={name:'TomTom Routing',url,attribution:'© TomTom'};Object.assign(road.result,{status:'ready',routingProvider:'tomtom',traffic:'provider-estimate',quoteToken:'T'.repeat(32),quoteExpiresAt:'2026-10-05T12:15:00Z',fetchedAt:'2026-10-05T12:00:00Z'});road.result.routes[0].traffic={status:'provider-estimate'};const before=structuredClone(road),saved=roadSnapshotForStorage(road);assert.equal(saved.result.source.url,url);assert.deepEqual(saved.result.source,road.result.source);assert.equal(saved.result.quoteToken,undefined);assert.equal(saved.result.quoteExpiresAt,undefined);assert.equal(saved.result.routingProvider,undefined);assert.equal(saved.result.routes[0].traffic,undefined);assert.equal(tripRoadTimingBasis(saved),'unknown');assert.deepEqual(road,before);}});
