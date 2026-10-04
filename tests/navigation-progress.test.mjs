import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationJourneyIdentity,normalizeNavigationProgress,projectNavigationJourney,moveNavigationProgress,readNavigationApp,saveNavigationApp} from '../public/navigation-progress.mjs';
import {roadSnapshotForStorage,saveRoadDraft,readRoadDrafts,updateRoadDraftProgress} from '../public/route-drafts.mjs';
const point=(label,x)=>({label,coordinates:[x,48]});
const snapshot=()=>({origin:point('Start',2),destination:point('End',5),stops:[{id:'lunch',point:point('Lunch',3),kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null},{id:'charge',point:point('Charge',4),kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}],selectedRouteId:'road',result:{dataMode:'provider-reference',waypoints:[point('Lunch',3),point('Charge',4)],routes:[{id:'road',distanceMeters:30000,durationSeconds:3600,geometry:{type:'LineString',coordinates:[[2,48],[3,48],[4,48],[5,48]]},legs:[1,2,3].map(()=>({distanceMeters:10000,durationSeconds:1200}))}]}});
const date='2026-10-08';
const storage=()=>{const data=new Map();return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};};
test('next navigation visits every ordered stop then destination only after explicit progress',()=>{
 const road=snapshot();let progress=null;
 for(const label of ['Lunch','Charge','End']){const model=projectNavigationJourney(road,date,progress);assert.equal(model.leg.destination.label,label);assert.equal(model.complete,false);progress=moveNavigationProgress(road,date,progress,1);}
 const end=projectNavigationJourney(road,date,progress);assert.equal(end.complete,true);assert.equal(end.links,null);assert.equal(moveNavigationProgress(road,date,progress,1).reachedCount,3);
 assert.equal(projectNavigationJourney(road,date,moveNavigationProgress(road,date,progress,-1)).leg.destination.label,'End');
 assert.throws(()=>moveNavigationProgress(road,date,progress,0));
});
test('navigation delegates the start to Google Apple and Waze, while Organic retains the exact planned pair',()=>{
 const road=snapshot(),model=projectNavigationJourney(road,date,moveNavigationProgress(road,date,null,1));
 for(const app of ['google','apple','waze']){const url=new URL(model.links[app]);assert.equal(url.searchParams.has('origin'),false);assert.equal(url.searchParams.has('saddr'),false);assert.equal(url.searchParams.has('waypoints'),false);}
 assert.equal(new URL(model.links.google).searchParams.get('destination'),'48,4');assert.equal(new URL(model.links.apple).searchParams.get('daddr'),'48,4');assert.equal(new URL(model.links.waze).searchParams.get('ll'),'48,4');
 const organic=new URL(model.links.organic);assert.equal(organic.searchParams.get('sll'),'48,3');assert.equal(organic.searchParams.get('dll'),'48,4');
 assert.equal(new URL(model.handoffs.google[0].url).searchParams.get('origin'),'48,2');assert.equal(new URL(model.handoffs.google[0].url).searchParams.get('waypoints'),'48,3|48,4');
});
test('progress survives road refresh and reservation edits but never follows replaced ordered identities or dates',()=>{
 const road=snapshot(),progress=moveNavigationProgress(road,date,null,1),renewed=structuredClone(road);renewed.selectedRouteId='other';renewed.result.fetchedAt='later';renewed.stops[0].reservation='confirmed';
 assert.equal(normalizeNavigationProgress(progress,renewed,date).reachedCount,1);
 for(const change of [r=>r.stops.reverse(),r=>r.stops[0].id='replacement',r=>r.stops[0].point.coordinates[0]=3.1,r=>r.destination.label='New end',r=>r.origin.coordinates[0]=2.1,r=>r.stops.pop()]){const changed=structuredClone(road);change(changed);assert.equal(normalizeNavigationProgress(progress,changed,date),null);}
 assert.equal(normalizeNavigationProgress(progress,road,'2026-10-09'),null);assert.throws(()=>navigationJourneyIdentity(road,'2026-02-30'));
});
test('malformed progress and private authority cannot become a reached stop',()=>{
 const road=snapshot(),good=moveNavigationProgress(road,date,null,1);
 for(const reachedCount of [-1,4,1.5,'1',null])assert.equal(normalizeNavigationProgress({...good,reachedCount},road,date),null);
 for(const bad of [null,{...good,schemaVersion:2},{...good,itineraryKey:'other'}])assert.equal(projectNavigationJourney(road,date,bad).reachedCount,0);
 assert.deepEqual(normalizeNavigationProgress({...good,quoteToken:'secret',gps:{lat:48},opened:true},road,date),good);
});
test('no-stop and label-only navigation retain useful supported links without inventing an Organic start',()=>{
 const road={origin:{label:'Origin'},destination:{label:'Destination'},stops:[]},model=projectNavigationJourney(road,date);assert.equal(model.total,1);assert.equal(model.stopId,null);assert.equal(model.links.organic,null);assert.equal(new URL(model.links.google).searchParams.get('destination'),'Destination');assert.equal(projectNavigationJourney(road,date,moveNavigationProgress(road,date,null,1)).complete,true);
});
test('preferred app accepts only fixed values and fails safely on denied storage',()=>{
 const store=storage();assert.equal(readNavigationApp(store),'google');assert.equal(saveNavigationApp('waze',store),true);assert.equal(readNavigationApp(store),'waze');assert.equal(saveNavigationApp('evil://app',store),false);assert.equal(readNavigationApp(store),'waze');
 const denied={getItem:()=>{throw Error('denied');},setItem:()=>{throw Error('denied');}};assert.equal(readNavigationApp(denied),'google');assert.equal(saveNavigationApp('organic',denied),false);
});
test('saved road progress is sanitized and restored only for the same exact trip date',()=>{
 const road=snapshot(),progress=moveNavigationProgress(road,date,null,1),preferences={destination:'Barcelona',departureDate:date,party:{adults:2,children:0,rooms:1},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}},store=storage();
 road.navigationProgress={...progress,providerTicket:'private'};assert.equal(saveRoadDraft({name:'On road',snapshot:road,preferences},store),true);assert.deepEqual(readRoadDrafts(store)[0].snapshot.navigationProgress,progress);assert.doesNotMatch(JSON.stringify(readRoadDrafts(store)),/providerTicket|private/);
 assert.equal(roadSnapshotForStorage(road,{departureDate:'2026-10-09'}).navigationProgress,undefined);
 assert.equal(roadSnapshotForStorage(road).navigationProgress,undefined);
 assert.equal(saveRoadDraft({name:'Different day',snapshot:road,preferences:{...preferences,departureDate:'2026-10-09'}},store),true);assert.equal(readRoadDrafts(store)[0].snapshot.navigationProgress,undefined);
});
test('explicit saved progress updates reject another trip, date, missing ID and denied storage without destroying history',()=>{
 const road=snapshot(),progress=moveNavigationProgress(road,date,null,1),preferences={destination:'Barcelona',departureDate:date,party:{adults:2,children:0,rooms:1},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}},store=storage();
 assert.equal(saveRoadDraft({name:'Trip A',snapshot:road,preferences},store),true);const id=readRoadDrafts(store)[0].id;
 assert.equal(updateRoadDraftProgress(id,progress,road,date,store),true);assert.deepEqual(readRoadDrafts(store)[0].snapshot.navigationProgress,progress);
 const before=store.getItem('miloroute.road-drafts.v1'),other=snapshot();other.destination=point('Another end',6);
 for(const [record,input,day] of [['missing',road,date],[id,other,date],[id,road,'2026-10-09']])assert.equal(updateRoadDraftProgress(record,progress,input,day,store),false);
 assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
 assert.equal(updateRoadDraftProgress(id,progress,road,date,{getItem:store.getItem,setItem:()=>{throw Error('full');}}),false);assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
 const undo=moveNavigationProgress(road,date,progress,-1);assert.equal(updateRoadDraftProgress(id,undo,road,date,store),true);assert.equal(readRoadDrafts(store)[0].snapshot.navigationProgress.reachedCount,0);
});
