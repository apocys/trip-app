import test from 'node:test';
import assert from 'node:assert/strict';
import {roadSnapshotForStorage,saveRoadDraft,readRoadDrafts} from '../public/route-drafts.mjs';
import {createTripSchedule} from '../public/trip-schedule-ui.mjs';

const intent={meal:'lunch',localDate:'2026-10-08',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30};
const stop={id:'meal-stop',point:{label:'TEST ONLY Café address',coordinates:[3,47]},kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
const meals=()=>({version:1,meals:[{stopId:stop.id,point:structuredClone(stop.point),intent:structuredClone(intent)}]});
const schedule=()=>({version:1,timeZone:'Europe/Paris',departureTime:'08:30',stops:[{stopId:stop.id,breakMinutes:45,nextDepartureLocal:null}]});
const route=()=>({origin:{label:'Paris',coordinates:[2,48]},destination:{label:'Lyon',coordinates:[4,45]},stops:[structuredClone(stop)],meals:meals(),schedule:schedule(),selectedRouteId:'road',result:{dataMode:'provider-reference',waypoints:[structuredClone(stop.point)],routes:[{id:'road',distanceMeters:9000,durationSeconds:900,legs:[{distanceMeters:4500,durationSeconds:450},{distanceMeters:4500,durationSeconds:450}],geometry:{type:'LineString',coordinates:[[2,48],[3,47],[4,45]]}}]}});
const preferences={destination:'Nice',departureDate:'2026-10-08',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}};

test('saved meal purpose and canonical duration reopen detached without source or computed fields',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)},snapshot=route();
 snapshot.mealPreview={startInstant:'computed-meal'};snapshot.mealAreaToken='private-token';
 assert.equal(saveRoadDraft({name:'Meal trip',snapshot,preferences},storage),true);
 const stored=readRoadDrafts(storage)[0].snapshot;
 assert.deepEqual(stored.meals,meals());assert.equal(stored.schedule.stops[0].breakMinutes,45);
 assert.doesNotMatch(JSON.stringify(stored),/private-token|computed-meal|mealPreview|mealAreaToken/);
 stored.meals.meals[0].intent.start='11:00';assert.equal(snapshot.meals.meals[0].intent.start,'12:00');
});
test('invalid optional meal notes are omitted independently of valid schedule and cash',()=>{
 for(const mutate of [value=>value.meals.version=2,value=>value.meals.meals[0].stopId='other',value=>value.meals.meals[0].point.coordinates[0]+=1,value=>value.meals.meals[0].intent.quoteToken='secret',value=>value.meals.meals[0].intent.localDate='2026-02-30']){
  const snapshot=route();snapshot.expenses={version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:0,parkingCents:null,otherCents:null};mutate(snapshot);
  const safe=roadSnapshotForStorage(snapshot);assert.equal(Object.hasOwn(safe,'meals'),false);assert.deepEqual(safe.schedule,schedule());assert.deepEqual(safe.expenses,snapshot.expenses);
 }
 const legacy=route();delete legacy.meals;assert.equal(Object.hasOwn(roadSnapshotForStorage(legacy),'meals'),false);
});
test('preparing a meal break binds the issued ID before stop publication and preserves other timing',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};let stops=[],changes=0;
 const container={hidden:false,innerHTML:'',querySelector:()=>null,addEventListener:()=>{}};
 try{
  const controller=createTripSchedule({container,t:key=>key,getLanguage:()=> 'en',getStops:()=>stops,getDepartureDate:()=> '2026-10-08',onDepartureDate:()=>{},onChange:()=>changes++});
  controller.setSettings({version:1,timeZone:'Europe/London',departureTime:'09:00',stops:[]});const before=changes;
  controller.prepareMealBreak(stop,[stop],{intent,durationMinutes:45});stops=[structuredClone(stop)];controller.render();
  assert.equal(changes,before);assert.equal(controller.getSettings().timeZone,'Europe/London');assert.equal(controller.getSettings().departureTime,'09:00');assert.equal(controller.getSettings().stops[0].breakMinutes,45);assert.deepEqual(controller.getMeals(),meals());
  const prior=controller.getSettings(),notes=controller.getMeals();assert.throws(()=>controller.prepareMealBreak({...stop,id:'new'},[stop,{...stop,id:'new'}],{intent,durationMinutes:0}));assert.deepEqual(controller.getSettings(),prior);assert.deepEqual(controller.getMeals(),notes);
  stops=[];controller.render();assert.deepEqual(controller.getMeals(),{version:1,meals:[]});
 }finally{globalThis.document=oldDocument;}
});
