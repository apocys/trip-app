import test from 'node:test';
import assert from 'node:assert/strict';
import {createTripSchedule} from '../public/trip-schedule-ui.mjs';
import {scheduleMessages} from '../public/trip-schedule-i18n.mjs';

const stop={id:'fuel',point:{label:'TEST ONLY Fuel address',coordinates:[2.5,48]},kind:'break',reservation:'planned',checkin:null,checkout:null,party:null,phone:null,sourceUrl:null};
function fixture(){let activities=[],language='en';const elements=new Map([['[data-schedule-panel]',{open:true}],['[data-schedule-results]',{innerHTML:''}],['[data-schedule-summary]',{textContent:''}],['[data-schedule-date]',{value:''}],['[data-schedule-stop-time="0"]',{innerHTML:''}]]);const container={hidden:false,innerHTML:'',querySelector:selector=>elements.get(selector)??null,addEventListener:()=>{}};let changes=0;const controller=createTripSchedule({container,t:key=>scheduleMessages[language][key]??key,getLanguage:()=>language,getStops:()=>[stop],getDepartureDate:()=> '2026-10-01',onDepartureDate:()=>{},onChange:()=>{changes++;},getActivitySeconds:()=>activities});return {controller,container,elements,setActivities:value=>{activities=value;},setLanguage:value=>{language=value;},changes:()=>changes};}
const schedule=()=>({version:1,timeZone:'Europe/Paris',departureTime:'08:00',stops:[{stopId:'fuel',breakMinutes:0,nextDepartureLocal:null}]});
const snapshot={selectedRouteId:'road',result:{dataMode:'provider-reference',waypoints:[stop.point],routes:[{id:'road',durationSeconds:7200,distanceMeters:100000,legs:[{durationSeconds:3600,distanceMeters:50000},{durationSeconds:3600,distanceMeters:50000}]}]}};

test('live activity sidecar updates settings and compact readonly clock without editing pause',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{const f=fixture();f.controller.setSettings(schedule());f.controller.setSnapshot(snapshot);const changes=f.changes();
 f.setActivities([{stopId:'fuel',seconds:600}]);f.controller.render();assert.equal(f.controller.getSettings().stops[0].activitySeconds,600);assert.equal(f.controller.getSettings().stops[0].breakMinutes,0);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/data-schedule-activity/);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/Energy activity/);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/10 min/);assert.equal(f.changes(),changes);
 f.setActivities([{stopId:'fuel',seconds:1200}]);f.controller.render();assert.equal(f.controller.getSettings().stops[0].activitySeconds,1200);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/20 min/);
 f.setLanguage('fr');f.controller.render();assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/Activité énergie/);assert.doesNotMatch(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/<input/);
 }finally{globalThis.document=oldDocument;}
});
test('missing callback entries preserve saved activity while explicit unknown and invalid seconds block clocks',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};
 try{const f=fixture(),saved=schedule();saved.stops[0].activitySeconds=600;f.controller.setSettings(saved);f.controller.setSnapshot(snapshot);assert.deepEqual(f.controller.getSettings(),saved);
 f.setActivities([{stopId:'other',seconds:0}]);assert.deepEqual(f.controller.getSettings(),saved);
 for(const seconds of [null,-1,0.5,31536001,'600',Infinity]){f.setActivities([{stopId:'fuel',seconds}]);f.controller.render();assert.equal(f.controller.getSettings().stops[0].activitySeconds,null);assert.match(f.elements.get('[data-schedule-stop-time="0"]').innerHTML,/activity-missing/);assert.doesNotMatch(f.elements.get('[data-schedule-results]').innerHTML,/data-schedule-arrival/);}
 }finally{globalThis.document=oldDocument;}
});
