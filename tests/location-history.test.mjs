import test from 'node:test';
import assert from 'node:assert/strict';
import {saveRoadDraft,readRoadHistory,roadSnapshotForStorage,deleteRoadDraft,updateRoadDraftProgress} from '../public/route-drafts.mjs';
import {moveNavigationProgress} from '../public/navigation-progress.mjs';
const prefs=()=>({destination:'Nice',departureDate:'2026-10-08',party:{adults:1,children:0,rooms:1},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:10000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}});
const snapshot=()=>({origin:{label:'TEST ONLY device pin',coordinates:[2.3,48.8],accuracyMeters:350,approximate:true,source:{name:'Device location',url:'https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API'}},destination:{label:'TEST ONLY address',coordinates:[4.8,45.7]},selectedRouteId:'road',result:{status:'ready',dataMode:'provider-reference',quoteToken:'secret-ticket',quoteExpiresAt:'2026-10-08T12:00:00Z',routes:[{id:'road',distanceMeters:100000,durationSeconds:3600,geometry:{type:'LineString',coordinates:[[2.3,48.8],[4.8,45.7]]}}]}});
const storage=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};};
const unknown=()=>({version:1,kind:'unconfirmed-location',accuracyMeters:null,approximate:null});
test('actual Save and read preserve approximate device evidence while stripping supplier authority',()=>{
 const current=snapshot(),store=storage();assert.equal(saveRoadDraft({name:'TEST ONLY approximate',snapshot:current,preferences:prefs()},store),true);
 const reopened=readRoadHistory(store).drafts[0].snapshot;
 assert.deepEqual(reopened.origin.locationHistory,{version:1,kind:'device-location',accuracyMeters:350,approximate:true});
 assert.deepEqual(reopened.origin.coordinates,current.origin.coordinates);assert.equal(reopened.origin.label,current.origin.label);
 assert.doesNotMatch(JSON.stringify(reopened),/secret-ticket|quoteToken|quoteExpiresAt|acquiredAt/);
 reopened.origin.locationHistory.accuracyMeters=1;assert.equal(readRoadHistory(store).drafts[0].snapshot.origin.locationHistory.accuracyMeters,350);
});
test('precise reported GPS accuracy and both endpoint provenance survive repeat Save',()=>{
 const current=snapshot();current.origin.accuracyMeters=25;current.origin.approximate=false;current.destination={...current.destination,accuracyMeters:175,approximate:true};
 const first=roadSnapshotForStorage(current);assert.deepEqual(first.origin.locationHistory,{version:1,kind:'device-location',accuracyMeters:25,approximate:false});
 const second=roadSnapshotForStorage(first);assert.deepEqual(second.origin.locationHistory,first.origin.locationHistory);assert.deepEqual(second.destination.locationHistory,{version:1,kind:'device-location',accuracyMeters:175,approximate:true});
});
test('invalid or unknown optional provenance remains visibly unconfirmed and cannot retain extra data',()=>{
 for(const patch of [{accuracyMeters:-1},{accuracyMeters:1000001},{accuracyMeters:'25'},{approximate:false},{locationHistory:{version:2,kind:'device-location',accuracyMeters:25,approximate:false,secret:'private'}},{locationHistory:null},{locationHistory:{version:1,kind:'device-location',accuracyMeters:25,approximate:true}},{locationHistory:{version:1,kind:'device-location',accuracyMeters:25,approximate:false,acquiredAt:'invented'}}]){
  const current=snapshot();Object.assign(current.origin,patch);const result=roadSnapshotForStorage(current);assert.deepEqual(result.origin.locationHistory,unknown());assert.deepEqual(result.origin.coordinates,current.origin.coordinates);assert.doesNotMatch(JSON.stringify(result),/private|invented|acquiredAt/);
 }
});
test('manual and legacy named endpoints remain metadata free, and correction removes old provenance',()=>{
 const current=snapshot();delete current.origin.accuracyMeters;delete current.origin.approximate;assert.equal(Object.hasOwn(roadSnapshotForStorage(current).origin,'locationHistory'),false);
 const preserved=roadSnapshotForStorage(snapshot());preserved.origin={label:'TEST ONLY selected address',coordinates:[2.301,48.801]};assert.equal(Object.hasOwn(roadSnapshotForStorage(preserved).origin,'locationHistory'),false);
 const store=storage();assert.equal(saveRoadDraft({name:'TEST ONLY legacy',snapshot:current,preferences:prefs()},store),true);assert.equal(readRoadHistory(store).status,'ready');assert.equal(Object.hasOwn(readRoadHistory(store).drafts[0].snapshot.origin,'locationHistory'),false);
});
test('unknown provenance remains unknown through repeated Save, unrelated Delete and progress writes',()=>{
 const current=snapshot();current.origin.locationHistory={version:2};const store=storage();
 assert.equal(saveRoadDraft({name:'TEST ONLY unknown',snapshot:current,preferences:prefs()},store),true);let first=readRoadHistory(store).drafts[0];assert.deepEqual(first.snapshot.origin.locationHistory,unknown());
 assert.equal(saveRoadDraft({name:'TEST ONLY repeat',snapshot:first.snapshot,preferences:prefs()},store),true);const newer=readRoadHistory(store).drafts[0];assert.deepEqual(newer.snapshot.origin.locationHistory,unknown());
 assert.equal(deleteRoadDraft(first.id,store),true);assert.deepEqual(readRoadHistory(store).drafts[0].snapshot.origin.locationHistory,unknown());
 const progress=moveNavigationProgress(newer.snapshot,prefs().departureDate,null,1);assert.equal(updateRoadDraftProgress(newer.id,progress,newer.snapshot,prefs().departureDate,store),true);first=readRoadHistory(store).drafts[0];assert.deepEqual(first.snapshot.origin.locationHistory,unknown());assert.equal(first.snapshot.navigationProgress.reachedCount,1);
});
