import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCoordinateInput,validPoint} from '../public/locations.mjs';
import {validRoadPreferences,validRoadSnapshot,readRoadDrafts,saveRoadDraft,deleteRoadDraft} from '../public/route-drafts.mjs';

test('human coordinate input keeps latitude/longitude order explicit and rejects invalid locations',()=>{
 assert.deepEqual(parseCoordinateInput('48.8566, 2.3522'),[2.3522,48.8566]);assert.deepEqual(parseCoordinateInput('-33.86;151.21'),[151.21,-33.86]);
 for(const value of ['91,2','48,181','NaN,2','https://example.com','48,2,3','2e2,3'])assert.equal(parseCoordinateInput(value),null);
 assert.equal(validPoint({label:'Place',coordinates:[2,48]}),true);assert.equal(validPoint({label:'Place',coordinates:['2',48]}),false);
});
const snapshot=()=>({origin:{label:'Start',coordinates:[2,48]},destination:{label:'End',coordinates:[4,45]},selectedRouteId:'road-1',result:{dataMode:'provider-reference',routes:[{id:'road-1',distanceMeters:450000,durationSeconds:18000,geometry:{type:'LineString',coordinates:[[2,48],[4,45]]}}]}});
const preferences=()=>({destination:'Barcelona',departureDate:'2026-10-08',party:{adults:2,children:0,rooms:1},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}});
const storage=()=>{const data=new Map();return{getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};};
test('saved road drafts require real provider geometry and preserve the selected route',()=>{
 const store=storage();assert.equal(saveRoadDraft({name:'My route',snapshot:snapshot(),preferences:preferences()},store),true);
 const [draft]=readRoadDrafts(store);assert.equal(draft.snapshot.selectedRouteId,'road-1');assert.equal(deleteRoadDraft(draft.id,store),true);assert.deepEqual(readRoadDrafts(store),[]);
 const invalid=snapshot();invalid.result.dataMode='demo';assert.equal(validRoadSnapshot(invalid),false);
 const unknown=snapshot();unknown.selectedRouteId='missing';assert.equal(validRoadSnapshot(unknown),false);
 const bad=snapshot();bad.result.routes[0].geometry.coordinates=[[2,48],[900,48]];assert.equal(validRoadSnapshot(bad),false);
});


test('corrupt saved preferences are excluded before the reopening handler can read them',()=>{
 const store=storage(),incomplete={party:{adults:2},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6}};
 assert.equal(validRoadPreferences(incomplete),false);
 assert.equal(saveRoadDraft({name:'Bad',snapshot:snapshot(),preferences:incomplete},store),false);
 store.setItem('miloroute.road-drafts.v1',JSON.stringify([{id:'old',name:'Old',savedAt:'2026-10-01',snapshot:snapshot(),preferences:incomplete}]));
 assert.deepEqual(readRoadDrafts(store),[]);
 for(const altered of [{...preferences(),departureDate:'2026-02-30'},{...preferences(),party:{adults:'2',children:0,rooms:1}},{...preferences(),preferences:{...preferences().preferences,foodPreferences:'halal'}}])assert.equal(validRoadPreferences(altered),false);
});
