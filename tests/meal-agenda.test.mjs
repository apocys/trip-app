import test from 'node:test';
import assert from 'node:assert/strict';
import {assessMealAgenda,defaultMealPreferences,normalizeMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';

const stop=(id,kind='break')=>({id,kind,point:{label:`TEST ONLY Address ${id}`,coordinates:[2,48]},reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null});
const road=durations=>({distanceMeters:durations.length*100,durationSeconds:durations.reduce((sum,value)=>sum+value,0),legs:durations.map(durationSeconds=>({distanceMeters:100,durationSeconds}))});
const timing=(stops=[],extra={})=>({...emptyTripSchedule(stops),departureTime:'11:00',timeZone:'UTC',...extra});
const assess=(durations,stops=[],schedule=timing(stops),preferences=defaultMealPreferences(),departureDate='2026-10-03')=>assessMealAgenda(road(durations),stops,schedule,{departureDate,preferences});
test('an assessed wait does not become road travel or available meal duration',()=>{
 const s=[stop('meal')],schedule=timing(s,{departureTime:'08:00'});schedule.stops[0].breakMinutes=45;schedule.stops[0].activitySeconds=600;
 const assessment={status:'estimated',timeZone:'UTC',departureInstant:'2026-10-03T08:00:00.000Z',destinationInstant:'2026-10-03T13:55:00.000Z',drivingSeconds:7200,elapsedSeconds:21300,rows:[{stopId:'meal',arrivalInstant:'2026-10-03T09:00:00.000Z',activityStartInstant:'2026-10-03T12:00:00.000Z',departureInstant:'2026-10-03T12:55:00.000Z',waitingSeconds:10800,issues:[]},{stopId:null,arrivalInstant:'2026-10-03T13:55:00.000Z',activityStartInstant:'2026-10-03T13:55:00.000Z',departureInstant:null,waitingSeconds:0,issues:[]}],issues:[]};
 const result=assessMealAgenda(road([3600,3600]),s,schedule,{departureDate:'2026-10-03',assessment}),lunch=result.windows[0];assert.equal(result.status,'estimated');assert.deepEqual(lunch.roadLegIndices,[1]);assert.equal(lunch.stopOptions[0].startInstant,'2026-10-03T12:10:00.000Z');assert.equal(lunch.stopOptions[0].endInstant,'2026-10-03T12:55:00.000Z');assert.equal(lunch.stopOptions[0].overlapSeconds,2700);assert.equal(lunch.recommendationStopId,'meal');
 const bad=structuredClone(assessment);bad.rows[0].waitingSeconds++;assert.equal(assessMealAgenda(road([3600,3600]),s,schedule,{departureDate:'2026-10-03',assessment:bad}).status,'unknown');assert.deepEqual(assessMealAgenda(road([3600,3600]),s,schedule,{departureDate:'2026-10-03',assessment:bad}).windows,[]);
});

test('meal preferences are detached exact daily assumptions with bounded same-day windows',()=>{
 const first=defaultMealPreferences(),second=defaultMealPreferences();first.lunch.start='11:30';assert.equal(second.lunch.start,'12:00');
 const normalized=normalizeMealPreferences(first);normalized.lunch.start='10:00';assert.equal(first.lunch.start,'11:30');
 for(const minimumMinutes of [15,180])assert.equal(normalizeMealPreferences({...second,minimumMinutes}).minimumMinutes,minimumMinutes);
 const hidden={...second};Object.defineProperty(hidden,'secret',{value:1});
 for(const value of [null,[],{...second,version:2},{...second,secret:1},hidden,{...second,minimumMinutes:14},{...second,minimumMinutes:181},{...second,minimumMinutes:30.5},{...second,minimumMinutes:'30'},{...second,lunch:{...second.lunch,mode:'automatic'}},{...second,lunch:{...second.lunch,start:'8:00'}},{...second,lunch:{...second.lunch,end:'24:00'}},{...second,lunch:{...second.lunch,start:'14:00'}},{...second,lunch:{...second.lunch,start:'23:00',end:'01:00'}},{...second,dinner:{...second.dinner,price:0}}]){
  assert.throws(()=>normalizeMealPreferences(value));assert.equal(assess([10800],[],timing(),value).status,'invalid-preferences');
 }
});

test('direct road intersects daily lunch and dinner without forcing meals or inventing places',()=>{
 const result=assess([36000]);assert.equal(result.status,'estimated');assert.equal(result.timetableStatus,'estimated');assert.equal(result.timeZone,'UTC');assert.equal(result.timingOnly,true);assert.equal(result.truncated,false);
 assert.deepEqual(result.windows.map(window=>[window.id,window.startInstant,window.endInstant,window.roadLegIndices,window.recommendationStopId]),[
  ['2026-10-03:lunch','2026-10-03T12:00:00.000Z','2026-10-03T14:00:00.000Z',[0],null],
  ['2026-10-03:dinner','2026-10-03T19:00:00.000Z','2026-10-03T21:00:00.000Z',[0],null],
 ]);
 assert.ok(result.windows.every(window=>window.timingOnly&&window.stopOptions.length===0));assert.equal(assess([1800]).windows.length,0);
 assert.doesNotMatch(JSON.stringify(result),/coordinates|geometry|costCents|openingHours|restSeconds/);
});

test('half-open meal overlaps exclude exact departure/end boundaries and zero-duration roads/breaks',()=>{
 assert.equal(assess([3600]).windows.length,0); // arrival exactly at lunch start
 assert.equal(assess([3600],[],timing([],{departureTime:'14:00'})).windows.length,0);
 const stops=[stop('zero')],schedule=timing(stops,{departureTime:'12:00'});schedule.stops[0].breakMinutes=0;
 assert.equal(assess([0,0],stops,schedule).windows.length,0);
 const result=assess([1],[],timing([],{departureTime:'13:59'}));assert.equal(result.windows.length,1);assert.deepEqual(result.windows[0].roadLegIndices,[0]);
});

test('existing declared breaks provide multiple timing-only alternatives ranked by usable overlap',()=>{
 const stops=[stop('short'),stop('long')],schedule=timing(stops);schedule.stops[0].breakMinutes=30;schedule.stops[1].breakMinutes=45;
 const result=assess([3600,1800,1800],stops,schedule),window=result.windows[0];
 assert.equal(window.recommendationStopId,'long');assert.deepEqual(window.roadLegIndices,[1,2]);
 assert.deepEqual(window.stopOptions.map(row=>[row.stopId,row.overlapSeconds,row.meetsMinimum]),[['long',2700,true],['short',1800,true]]);
 assert.ok(window.stopOptions.every(row=>row.kind==='break'&&row.timingOnly&&row.foodAvailability==='unknown'));
 assert.equal(window.stopOptions[0].startInstant,'2026-10-03T13:00:00.000Z');assert.equal(window.stopOptions[0].endInstant,'2026-10-03T13:45:00.000Z');
});

test('recommendation uses minimum available overlap, then earliest alternative for equal lengths',()=>{
 const stops=[stop('z-earlier'),stop('a-later')],schedule=timing(stops);schedule.stops.forEach(row=>{row.breakMinutes=30;});
 let result=assess([3600,1800,3600],stops,schedule);assert.equal(result.windows[0].recommendationStopId,'z-earlier');
 const prefs=defaultMealPreferences();prefs.minimumMinutes=31;result=assess([3600,1800,3600],stops,schedule,prefs);assert.equal(result.windows[0].recommendationStopId,null);assert.ok(result.windows[0].stopOptions.every(row=>row.meetsMinimum===false));
 schedule.stops[0].breakMinutes=90;result=assess([3600,1800,3600],stops,schedule,prefs);assert.equal(result.windows[0].recommendationStopId,'z-earlier');
});

test('meal opportunity uses final declared break after separate energy activity, never full charging dwell',()=>{
 const stops=[stop('charge')],schedule=timing(stops);schedule.stops[0].breakMinutes=30;schedule.stops[0].activitySeconds=3600;
 const result=assess([3600,3600],stops,schedule),window=result.windows[0],option=window.stopOptions[0];
 assert.equal(option.startInstant,'2026-10-03T13:00:00.000Z');assert.equal(option.endInstant,'2026-10-03T13:30:00.000Z');assert.equal(option.overlapSeconds,1800);assert.equal(window.recommendationStopId,'charge');
 schedule.stops[0].breakMinutes=0;assert.equal(assess([3600,3600],stops,schedule).windows[0].stopOptions.length,0);
 schedule.stops[0].breakMinutes=30;schedule.stops[0].activitySeconds=7200;
 const energyOnly=assess([3600,3600],stops,schedule);assert.equal(energyOnly.windows.length,0); // 12–14 is charging alone, not an available break
});

test('missing stop timing retains only the known driving prefix and never resumes at hotel departure',()=>{
 const stops=[stop('missing'),stop('hotel','stay')],schedule=timing(stops);schedule.stops[1].nextDepartureLocal='2026-10-04T09:00';
 let result=assess([7200,3600,36000],stops,schedule);assert.equal(result.status,'partial');assert.deepEqual(result.issues,['break-missing']);assert.deepEqual(result.windows.map(row=>[row.localDate,row.meal,row.roadLegIndices]),[['2026-10-03','lunch',[0]]]);assert.equal(result.windows[0].stopOptions.length,0);
 schedule.stops[0].breakMinutes=30;schedule.stops[0].activitySeconds=null;result=assess([7200,3600,36000],stops,schedule);assert.equal(result.status,'partial');assert.deepEqual(result.issues,['activity-missing']);assert.deepEqual(result.windows.map(row=>row.roadLegIndices),[[0]]);
 schedule.departureTime=null;result=assess([7200,3600,36000],stops,schedule);assert.equal(result.status,'unknown');assert.equal(result.timetableStatus,'partial');assert.equal(result.windows.length,0);
});

test('all schedule conflicts suppress even an earlier otherwise valid opportunity',()=>{
 const stops=[stop('hotel','stay')],schedule=timing(stops);schedule.stops[0].nextDepartureLocal='2026-10-03T10:00';
 const result=assess([7200,3600],stops,schedule);assert.equal(result.status,'unknown');assert.equal(result.timetableStatus,'conflict');assert.ok(result.issues.includes('departure-before-arrival'));assert.equal(result.windows.length,0);
});

test('skip disables a meal and packed food retains timing without restaurant recommendation',()=>{
 const stops=[stop('break')],schedule=timing(stops);schedule.stops[0].breakMinutes=60;
 const prefs=defaultMealPreferences();prefs.lunch.mode='packed';prefs.dinner.mode='skip';
 const result=assess([3600,32400],stops,schedule,prefs);assert.equal(result.windows.length,1);assert.equal(result.windows[0].mode,'packed');assert.equal(result.windows[0].recommendationStopId,null);assert.equal(result.windows[0].stopOptions.length,1);
 prefs.lunch.mode='skip';assert.equal(assess([3600,32400],stops,schedule,prefs).windows.length,0);
});

test('multi-day trip includes declared hotel gap meal windows without availability claims',()=>{
 const stops=[stop('hotel','stay')],schedule=timing(stops,{departureTime:'11:00',timeZone:'Europe/Paris'});schedule.stops[0].nextDepartureLocal='2026-10-08T11:00';
 const result=assess([7200,10800],stops,schedule);assert.equal(result.status,'estimated');assert.deepEqual(result.windows.map(row=>row.localDate),['2026-10-03','2026-10-03','2026-10-04','2026-10-04','2026-10-05','2026-10-05','2026-10-06','2026-10-06','2026-10-07','2026-10-07','2026-10-08']);assert.ok(result.windows.slice(0,-1).every(row=>row.stopOptions.some(option=>option.kind==='stay')));assert.equal(result.windows[0].startInstant,'2026-10-03T10:00:00.000Z');assert.equal(result.windows.at(-1).startInstant,'2026-10-08T10:00:00.000Z');assert.equal(result.truncated,false);
});

test('a long stay gap is explicitly bounded instead of silently omitting food obligations',()=>{
 const stops=[stop('hotel','stay')],schedule=timing(stops);schedule.stops[0].nextDepartureLocal='2027-09-01T11:00';
 const result=assess([7200,10800],stops,schedule);assert.equal(result.status,'estimated');assert.equal(result.truncated,true);assert.ok(result.windows.length<=60);assert.ok(result.windows.some(row=>row.stopOptions.some(option=>option.kind==='stay')));
 const nightOnly=timing(stops,{departureTime:'22:00'});nightOnly.stops[0].nextDepartureLocal='2026-10-05T06:00';assert.equal(assess([3600,3600],stops,nightOnly).windows.length,2);
});

test('actual elapsed road time crosses DST while meal windows remain local and invalid boundaries reject',()=>{
 const spring=timing([],{departureTime:'01:30',timeZone:'Europe/Paris'}),prefs=defaultMealPreferences();prefs.lunch.start='03:00';prefs.lunch.end='04:00';prefs.dinner.mode='skip';
 const result=assess([7200],[],spring,prefs,'2026-03-29');assert.equal(result.status,'estimated');assert.equal(result.windows[0].startInstant,'2026-03-29T01:00:00.000Z');assert.equal(result.windows[0].endInstant,'2026-03-29T02:00:00.000Z');
 prefs.lunch.start='02:30';const gap=assess([7200],[],spring,prefs,'2026-03-29');assert.equal(gap.status,'partial');assert.deepEqual(gap.issues,['invalid-window-time']);assert.equal(gap.windows.length,0);
 const fall=timing([],{departureTime:'00:30',timeZone:'Europe/Paris'});const ambiguous=assess([18000],[],fall,prefs,'2026-10-25');assert.equal(ambiguous.status,'partial');assert.deepEqual(ambiguous.issues,['invalid-window-time']);assert.equal(ambiguous.windows.length,0);
 prefs.lunch.start='03:00';const nextDay=assess([172800],[],spring,prefs,'2026-03-29');assert.deepEqual(nextDay.windows.map(row=>row.localDate),['2026-03-29','2026-03-30']);
});

test('active dates and local resolver work are bounded to thirty days and sixty windows',()=>{
 const result=assess([31*86400],[],timing([],{departureTime:'00:00'}));assert.equal(result.status,'estimated');assert.equal(result.truncated,true);assert.equal(result.windows.length,60);assert.equal(result.windows[0].localDate,'2026-10-03');assert.equal(result.windows.at(-1).localDate,'2026-11-01');
 const exact=assess([30*86400],[],timing([],{departureTime:'00:00'}));assert.equal(exact.truncated,false);assert.equal(exact.windows.length,60);
 const prefs=defaultMealPreferences();prefs.dinner.mode='skip';assert.equal(assess([31*86400],[],timing([],{departureTime:'00:00'}),prefs).windows.length,30);
});

test('invalid sources and schedule versions cannot yield projected meals, and assessment never mutates inputs',()=>{
 const stops=[stop('break')],schedule=timing(stops);schedule.stops[0].breakMinutes=30;
 const route=road([3600,3600]),prefs=defaultMealPreferences(),before=structuredClone({route,stops,schedule,prefs});
 assessMealAgenda(route,stops,schedule,{departureDate:'2026-10-03',preferences:prefs});assert.deepEqual({route,stops,schedule,prefs},before);
 for(const bad of [null,{}, {...route,durationSeconds:1},{...route,legs:[]},road([366*86400+1])])assert.equal(assessMealAgenda(bad,stops,schedule,{departureDate:'2026-10-03'}).status,'unknown');
 assert.equal(assessMealAgenda(route,stops,{...schedule,version:2},{departureDate:'2026-10-03'}).windows.length,0);
 assert.equal(assessMealAgenda(route,stops,schedule,{departureDate:'not-a-date'}).windows.length,0);
});
