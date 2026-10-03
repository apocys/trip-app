import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyTripMeals,normalizeMealIntent,mealIntentFromArea,normalizeTripMeals,mealsForStops,addTripMeal,assessTripMeals} from '../public/trip-meals.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
const stop=(id,extra={})=>({id,kind:'break',point:{label:`Address ${id}`,coordinates:[2,48]},reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null,...extra});
const intent=(extra={})=>({meal:'lunch',localDate:'2026-10-01',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30,...extra});
const meals=(stops,extra={})=>({version:1,meals:stops.filter(s=>s.kind==='break').map(s=>({stopId:s.id,point:structuredClone(s.point),intent:intent(extra)}))});
const road=durations=>({distanceMeters:durations.length*100,durationSeconds:durations.reduce((a,b)=>a+b,0),legs:durations.map(durationSeconds=>({distanceMeters:100,durationSeconds}))});
const settings=(stops=[],extra={})=>({...emptyTripSchedule(stops),departureTime:'11:00',...extra,stops:emptyTripSchedule(stops).stops.map(s=>({...s,breakMinutes:30}))});
const assess=(r,s,p,m,date='2026-10-01')=>assessTripMeals(r,s,p,m,{departureDate:date});
const area=(extra={})=>({id:'2026-10-01:lunch',meal:'lunch',localDate:'2026-10-01',timeZone:'Europe/Paris',windowStartInstant:'2026-10-01T10:00:00.000Z',windowEndInstant:'2026-10-01T12:00:00.000Z',minimumMinutes:30,...extra});
test('transient assessed arrival waiting precedes chosen energy activity and the full meal interval',()=>{
 const s=[stop('meal')],schedule=settings(s,{departureTime:'08:00'}),r=road([3600,3600]);schedule.stops[0].breakMinutes=45;schedule.stops[0].activitySeconds=600;
 const assessment={status:'estimated',timeZone:'Europe/Paris',departureInstant:'2026-10-01T06:00:00.000Z',destinationInstant:'2026-10-01T11:55:00.000Z',drivingSeconds:7200,elapsedSeconds:21300,rows:[{stopId:'meal',arrivalInstant:'2026-10-01T07:00:00.000Z',activityStartInstant:'2026-10-01T10:00:00.000Z',departureInstant:'2026-10-01T10:55:00.000Z',waitingSeconds:10800,issues:[]},{stopId:null,arrivalInstant:'2026-10-01T11:55:00.000Z',activityStartInstant:'2026-10-01T11:55:00.000Z',departureInstant:null,waitingSeconds:0,issues:[]}],issues:[]};
 const before=structuredClone([assessment,schedule]),result=assessTripMeals(r,s,schedule,meals(s),{departureDate:'2026-10-01',assessment});assert.equal(result.rows[0].status,'fits');assert.equal(result.rows[0].startInstant,'2026-10-01T10:10:00.000Z');assert.equal(result.rows[0].endInstant,'2026-10-01T10:55:00.000Z');assert.deepEqual([assessment,schedule],before);assert.equal(assess(r,s,schedule,meals(s)).rows[0].status,'outside-window');
 for(const mutate of [a=>a.rows[0].waitingSeconds=0,a=>a.rows[0].departureInstant='2026-10-01T10:54:59.000Z',a=>a.rows[0].activityStartInstant=null,a=>a.timeZone='UTC',a=>a.extra=true]){const bad=structuredClone(assessment);mutate(bad);const unknown=assessTripMeals(r,s,schedule,meals(s),{departureDate:'2026-10-01',assessment:bad});assert.equal(unknown.rows[0].status,'unknown');assert.equal(unknown.rows[0].startInstant,null);}
 const otherZone=meals(s,{timeZone:'UTC',start:'12:00',end:'14:00'});assert.equal(assessTripMeals(r,s,schedule,otherZone,{departureDate:'2026-10-01',assessment}).rows[0].status,'outside-window');
});

test('meal intent is exact, dated, bounded and independently cloned',()=>{
 assert.deepEqual(emptyTripMeals(),{version:1,meals:[]});assert.deepEqual(normalizeMealIntent(intent()),intent());
 for(const bad of [{...intent(),sourceToken:'private'},intent({meal:'breakfast'}),intent({localDate:'2019-12-31'}),intent({localDate:'2101-01-01'}),intent({localDate:'2026-02-30'}),intent({timeZone:'America/New_York'}),intent({start:'2:00'}),intent({end:'12:00'}),intent({start:'23:00',end:'01:00'}),intent({minimumMinutes:14}),intent({minimumMinutes:181}),intent({minimumMinutes:30.5})])assert.throws(()=>normalizeMealIntent(bad));
 assert.equal(normalizeMealIntent(intent({localDate:'2100-01-01',minimumMinutes:180})).localDate,'2100-01-01');
 const bad=intent();bad[Symbol('hidden')]=1;assert.throws(()=>normalizeMealIntent(bad));
});
test('area extraction retains only user intent and checks exact dated zone clocks',()=>{
 assert.deepEqual(mealIntentFromArea({...area(),token:'private',point:{label:'Search area',coordinates:[2,48]},rating:4.5}),intent());
 for(const bad of [area({id:'2026-10-02:lunch'}),area({meal:'dinner'}),area({windowStartInstant:'2026-10-01T12:00:00.000Z'}),area({windowStartInstant:'2026-10-01T10:00:00Z'}),area({windowStartInstant:'2026-10-01T10:00:01.000Z'}),area({windowEndInstant:'2026-10-02T12:00:00.000Z'}),area({minimumMinutes:180}),area({timeZone:'UTC',localDate:'2026-10-02',id:'2026-10-02:lunch'})])assert.throws(()=>mealIntentFromArea(bad));
});
test('area windows reject DST ambiguity instead of picking an offset',()=>{
 const a=area({id:'2026-10-25:lunch',localDate:'2026-10-25',windowStartInstant:'2026-10-25T00:30:00.000Z',windowEndInstant:'2026-10-25T02:30:00.000Z'});assert.throws(()=>mealIntentFromArea(a));
 assert.deepEqual(mealIntentFromArea(area({id:'2026-03-29:lunch',localDate:'2026-03-29',windowStartInstant:'2026-03-29T01:00:00.000Z',windowEndInstant:'2026-03-29T02:00:00.000Z'})),intent({localDate:'2026-03-29',start:'03:00',end:'04:00'}));
});
test('bound sidecar has strict fields and cannot preserve provider secrets or suitability',()=>{
 const s=[stop('a')],m=meals(s),result=normalizeTripMeals(m,s);assert.deepEqual(result,m);result.meals[0].point.coordinates[0]=5;result.meals[0].intent.start='13:00';assert.equal(m.meals[0].point.coordinates[0],2);assert.equal(m.meals[0].intent.start,'12:00');
 for(const bad of [{...m,version:2},{...m,rating:5},{...m,meals:[{...m.meals[0],phone:'+33123456789'}]},{...m,meals:[{...m.meals[0],point:{...m.meals[0].point,source:'osm'}}]},{...m,meals:[m.meals[0],m.meals[0]]},{...m,meals:[{...m.meals[0],stopId:'unknown'}]}])assert.throws(()=>normalizeTripMeals(bad,s));
 assert.equal(Object.keys(s[0]).length,9);
});
test('dense arrays, plain records and reused stop ID and point guards are enforced',()=>{
 const s=[stop('a')],m=meals(s),sparse=[];sparse.length=1;assert.throws(()=>normalizeTripMeals({...m,meals:sparse},s));
 const decorated=[m.meals[0]];decorated.secret=1;assert.throws(()=>normalizeTripMeals({...m,meals:decorated},s));
 for(const row of [{...m.meals[0],stopId:'bad\nID'},{...m.meals[0],point:{label:'2,48',coordinates:[2,48]}},{...m.meals[0],point:{label:'Address',coordinates:[181,48]}},Object.assign(Object.create({}),m.meals[0])])assert.throws(()=>normalizeTripMeals({...m,meals:[row]},s));
 const nine=Array.from({length:9},(_,i)=>({...m.meals[0],stopId:String(i)}));assert.throws(()=>mealsForStops({...m,meals:nine},[]));
});
test('same ID does not authorize binding a meal to a different point or a stay',()=>{
 const s=[stop('a')],m=meals(s);for(const changed of [stop('a',{point:{label:'New address',coordinates:[2,48]}}),stop('a',{point:{label:'Address a',coordinates:[2.00001,48]}}),stop('a',{kind:'stay'})]){assert.throws(()=>normalizeTripMeals(m,[changed]));assert.deepEqual(mealsForStops(m,[changed]),emptyTripMeals());}
});
test('reconciliation prunes deleted bindings, preserves exact point moves and validates old entries first',()=>{
 const s=[stop('a'),stop('b')],m=meals(s);assert.deepEqual(mealsForStops(m,[s[1],s[0]]),m);assert.deepEqual(mealsForStops(m,[s[1]]),{version:1,meals:[m.meals[1]]});
 assert.throws(()=>mealsForStops({version:1,meals:[{...m.meals[0],intent:{...intent(),sourceToken:'old'}}]},[]));
 assert.deepEqual(mealsForStops(m,[{...s[0],reservation:'confirmed'}]),{version:1,meals:[m.meals[0]]});
});
test('adding captures current point, replaces same stop intent, and rejects unknown or stay IDs',()=>{
 const s=[stop('a'),stop('b',{kind:'stay'})],m=addTripMeal(emptyTripMeals(),s,'a',intent());assert.deepEqual(m,meals([s[0]]));
 const changed=addTripMeal(m,s,'a',intent({meal:'dinner',start:'19:00',end:'21:00'}));assert.equal(changed.meals.length,1);assert.equal(changed.meals[0].intent.meal,'dinner');
 for(const id of ['b','missing'])assert.throws(()=>addTripMeal(m,s,id,intent()));
});
test('complete duration inside the requested window fits and exact end boundary is allowed',()=>{
 const s=[stop('a')],p=settings(s),r=assess(road([3600,1]),s,p,meals(s));assert.deepEqual(r,{timingOnly:true,rows:[{stopId:'a',intent:intent(),status:'fits',startInstant:'2026-10-01T10:00:00.000Z',endInstant:'2026-10-01T10:30:00.000Z',timingOnly:true}]});
 assert.equal(assess(road([9000,1]),s,p,meals(s)).rows[0].status,'fits');
 assert.equal(assess(road([9001,1]),s,p,meals(s)).rows[0].status,'outside-window');
});
test('detour delays and early arrival fail the complete window without silently moving the meal',()=>{
 const s=[stop('a')],p=settings(s);for(const seconds of [3599,10800])assert.equal(assess(road([seconds,1]),s,p,meals(s)).rows[0].status,'outside-window');
 assert.equal(assess(road([3600,1]),s,p,meals(s)).rows[0].status,'fits');assert.equal(assess(road([10800,1]),s,p,meals(s)).rows[0].startInstant,'2026-10-01T12:00:00.000Z');
});
test('known short breaks are too short, while undeclared duration or activity stays unknown',()=>{
 const s=[stop('a')],p=settings(s);p.stops[0].breakMinutes=29;assert.equal(assess(road([3600,1]),s,p,meals(s)).rows[0].status,'too-short');
 p.stops[0].breakMinutes=null;let row=assess(road([3600,1]),s,p,meals(s)).rows[0];assert.equal(row.status,'unknown');assert.equal(row.startInstant,'2026-10-01T10:00:00.000Z');assert.equal(row.endInstant,null);
 p.stops[0].breakMinutes=30;p.stops[0].activitySeconds=null;row=assess(road([3600,1]),s,p,meals(s)).rows[0];assert.equal(row.status,'unknown');assert.equal(row.startInstant,null);assert.equal(row.endInstant,null);
});
test('energy service is sequential, before the full meal duration, without overlap credit',()=>{
 const s=[stop('a')],p=settings(s);p.stops[0].activitySeconds=600;let row=assess(road([3600,1]),s,p,meals(s)).rows[0];assert.equal(row.status,'fits');assert.equal(row.startInstant,'2026-10-01T10:10:00.000Z');assert.equal(row.endInstant,'2026-10-01T10:40:00.000Z');
 p.stops[0].activitySeconds=7200;row=assess(road([3600,1]),s,p,meals(s)).rows[0];assert.equal(row.status,'outside-window');assert.equal(row.startInstant,'2026-10-01T12:00:00.000Z');
});
test('missing prior stop timing blocks later meals and unknown road clocks stay unknown',()=>{
 const s=[stop('a'),stop('b')],p=settings(s);p.stops[0].breakMinutes=null;assert.equal(assess(road([3600,3600,1]),s,p,meals([s[1]])).rows[0].status,'unknown');
 for(const route of [null,{}, {...road([3600,1]),durationSeconds:1}])assert.equal(assess(route,[s[0]],settings([s[0]]),meals([s[0]])).rows[0].status,'unknown');
 assert.equal(assess(road([3600,1]),[s[0]],{...settings([s[0]]),departureTime:null},meals([s[0]])).rows[0].status,'unknown');
});
test('overnight and date mismatch do not relabel a requested dated meal',()=>{
 const s=[stop('hotel',{kind:'stay',checkin:'2026-10-01',checkout:'2026-10-02'}),stop('food')],p=settings(s);p.stops[0]={stopId:'hotel',breakMinutes:null,nextDepartureLocal:'2026-10-02T11:00'};const m=meals([s[1]]);
 assert.equal(assess(road([3600,3600,1]),s,p,m).rows[0].status,'outside-window');assert.equal(assess(road([3600,3600,1]),s,p,meals([s[1]],{localDate:'2026-10-02'})).rows[0].status,'fits');
});
test('explicit requested zone handles DST elapsed arithmetic and ambiguous windows remain unknown',()=>{
 const s=[stop('a')],p=settings(s,{departureTime:'01:30'}),m=meals(s,{localDate:'2026-03-29',start:'03:00',end:'04:00'});let row=assess(road([1800,1]),s,p,m,'2026-03-29').rows[0];assert.equal(row.status,'fits');assert.equal(row.startInstant,'2026-03-29T01:00:00.000Z');
 assert.equal(assess(road([3600,1]),s,settings(s,{departureTime:'01:00'}),meals(s,{localDate:'2026-10-25',start:'02:00',end:'03:30'}),'2026-10-25').rows[0].status,'unknown');
 const utc=settings(s,{timeZone:'UTC',departureTime:'09:00'});row=assess(road([3600,1]),s,utc,meals(s)).rows[0];assert.equal(row.status,'fits');
});
