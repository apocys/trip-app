import test from 'node:test';
import assert from 'node:assert/strict';
import {deriveMealRoadArea,deriveMealRoadAreas} from '../public/meal-road-position.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
import {angle,vector,R} from '../shared/road-sphere.mjs';

const WINDOW='2026-10-03:lunch',distance=points=>Math.round(points.slice(1).reduce((sum,p,index)=>sum+angle(vector(points[index]),vector(p))*R,0));
const step=(points,durationSeconds,legIndex,stepIndex,type)=>({legIndex,stepIndex,durationSeconds,distanceMeters:distance(points),geometry:{type:'LineString',coordinates:points},maneuver:{type}});
const stop=(id,point,kind='break')=>({id,kind,point:{label:`TEST ONLY ${id} street`,coordinates:point},reservation:'planned',checkin:kind==='stay'?'2026-10-03':null,checkout:kind==='stay'?'2026-10-04':null,phone:null,sourceUrl:null,party:kind==='stay'?{adults:1,children:0,rooms:1}:null});
function route(durations,points=durations.map((_,index)=>[index,0]).concat([[durations.length,0]])){
 const steps=durations.flatMap((seconds,index)=>[step(points.slice(index,index+2),seconds,index,0,'depart'),step([points[index+1],points[index+1]],0,index,1,'arrive')]),legs=durations.map((seconds,index)=>({durationSeconds:seconds,distanceMeters:distance(points.slice(index,index+2))}));
 return {geometry:{type:'LineString',coordinates:points},distanceMeters:legs.reduce((sum,row)=>sum+row.distanceMeters,0),durationSeconds:durations.reduce((sum,value)=>sum+value,0),legs,guidance:{status:'ready',steps}};
}
function context(stops=[],extra={}){return {departureDate:'2026-10-03',stops,schedule:{...emptyTripSchedule(stops),departureTime:'11:00'},mealPreferences:defaultMealPreferences(),...extra};}
const at=(area)=>Date.parse(area.searchInstant);

test('meal corridor samples earlier middle and later reported step positions without distance guessing',()=>{
 const source=route([14400],[[0,0],[5,0]]),points=[[0,0],[1,0],[5,0]];
 source.geometry.coordinates=points;source.guidance.steps=[step(points.slice(0,2),7200,0,0,'depart'),step(points.slice(1),7200,0,1,'continue'),step([[5,0],[5,0]],0,0,2,'arrive')];
 const result=deriveMealRoadAreas(source,context(),WINDOW);assert.equal(result.status,'ready');assert.equal(result.coverage,'limited');assert.equal(result.timetableStatus,'estimated');assert.deepEqual(result.areas.map(area=>area.sample),['middle','early','late']);assert.deepEqual(result.areas.map(area=>area.id),[WINDOW,WINDOW,WINDOW]);
 assert.deepEqual(result.areas.map(area=>area.searchInstant),['2026-10-03T10:45:00.000Z','2026-10-03T10:00:00.000Z','2026-10-03T11:30:00.000Z']);
 assert.ok(Math.abs(result.areas[0].point.coordinates[0]-.875)<1e-8);assert.ok(Math.abs(result.areas[1].point.coordinates[0]-.5)<1e-8);assert.ok(Math.abs(result.areas[2].point.coordinates[0]-2)<1e-8);
 assert.ok(result.areas.every(area=>area.planningBasis==='provider-step-time'&&area.approximate===true&&area.entranceVerified===false&&area.minimumMinutes===30));
});

test('usable corridor intervals exclude declared breaks and leg endpoints',()=>{
 const source=route([5400,5400]),stops=[stop('pause',[1,0])],raw=context(stops);raw.schedule.stops[0].breakMinutes=45;
 const result=deriveMealRoadAreas(source,raw,WINDOW);assert.equal(result.status,'ready');assert.equal(result.coverage,'limited');assert.ok(result.areas.length<=3);assert.equal(result.areas[0].sample,'middle');
 assert.equal(result.areas[0].searchInstant,'2026-10-03T10:22:29.000Z','union midpoint excludes the forty-five minute break');
 assert.equal(deriveMealRoadArea(source,raw,WINDOW).area.searchInstant,'2026-10-03T10:14:59.000Z','legacy widest-interval midpoint is unchanged');
 for(const area of result.areas){const instant=at(area);assert.ok(instant>=Date.parse('2026-10-03T10:00Z')&&instant<=Date.parse('2026-10-03T11:30Z'));assert.ok(instant<Date.parse('2026-10-03T10:30Z')||instant>Date.parse('2026-10-03T11:15Z'));assert.ok(area.elapsedSeconds>0&&area.elapsedSeconds<source.legs[area.legIndex].durationSeconds);}
 assert.equal(result.areas.find(area=>area.sample==='early').legIndex,0);assert.equal(result.areas.find(area=>area.sample==='late').legIndex,1);
});

test('meal corridor does not turn an overnight gap into usable road time',()=>{
 const source=route([5400,14400]),stops=[stop('hotel',[1,0],'stay')],raw=context(stops);raw.schedule.stops[0].nextDepartureLocal='2026-10-04T11:00';
 const first=deriveMealRoadAreas(source,raw,WINDOW),next=deriveMealRoadAreas(source,raw,'2026-10-04:lunch');assert.equal(first.status,'ready');assert.equal(first.areas.length,1);assert.equal(first.areas[0].planningBasis,'hotel-stay-proximity');assert.equal(first.areas[0].hostStopId,'hotel');assert.deepEqual(first.areas[0].point,stops[0].point);assert.equal(first.areas[0].localDate,'2026-10-03');assert.equal(first.areas[0].entranceVerified,false);assert.equal(Object.hasOwn(first.areas[0],'legIndex'),false);assert.equal(next.status,'ready');assert.ok(next.areas.every(area=>area.legIndex===1&&area.localDate==='2026-10-04'));assert.ok(next.areas.every(area=>area.elapsedSeconds>0&&area.elapsedSeconds<14400));
});

test('unknown stop timing retains only known driving prefix and labels sampling limited',()=>{
 const source=route([5400,10800]),raw=context([stop('unknown',[1,0])]),result=deriveMealRoadAreas(source,raw,WINDOW);
 assert.equal(result.status,'ready');assert.equal(result.coverage,'limited');assert.equal(result.timetableStatus,'partial');assert.ok(result.areas.every(area=>area.legIndex===0&&at(area)<Date.parse('2026-10-03T10:30Z')));
 assert.equal(deriveMealRoadAreas(source,raw,'2026-10-03:dinner').status,'window-unavailable');
});

test('all eligible intervals need strict source timing rather than accepting a valid-looking subset',()=>{
 const source=route([5400,5400]),raw=context([stop('pause',[1,0])]);raw.schedule.stops[0].breakMinutes=45;
 for(const change of [value=>delete value.guidance,value=>value.guidance.status='unavailable',value=>value.guidance.steps[2].durationSeconds=0,value=>value.guidance.steps[2].geometry.coordinates[0]=[1,.1],value=>value.guidance.steps[2].legIndex=0]){const changed=structuredClone(source);change(changed);const result=deriveMealRoadAreas(changed,raw,WINDOW);assert.equal(result.status,'position-unknown');assert.deepEqual(result.areas,[]);assert.equal(result.coverage,'limited');}
 const invalid=structuredClone(source);invalid.legs[1].durationSeconds+=1000;const unavailable=deriveMealRoadAreas(invalid,raw,WINDOW);assert.equal(unavailable.status,'window-unavailable');assert.deepEqual(unavailable.areas,[]);
});

test('coincident and nearby sample locations deduplicate without losing sample labels',()=>{
 for(const points of [[[0,0],[0,0]],[[0,0],[.00001,0]]]){
  const result=deriveMealRoadAreas(route([14400],points),context(),WINDOW);assert.equal(result.status,'ready');assert.equal(result.areas.length,1);assert.equal(result.areas[0].sample,'middle');assert.deepEqual(result.areas[0].samples,['middle','early','late']);
 }
});

test('minimum meal duration stays inside the dated window and never creates endpoint samples',()=>{
 const source=route([14400]),raw=context();raw.mealPreferences.minimumMinutes=120;
 const result=deriveMealRoadAreas(source,raw,WINDOW);assert.equal(result.status,'ready');assert.equal(result.areas.length,1);assert.equal(result.areas[0].searchInstant,'2026-10-03T10:00:00.000Z');assert.deepEqual(result.areas[0].samples,['middle','early','late']);
 raw.mealPreferences.minimumMinutes=121;assert.equal(deriveMealRoadAreas(source,raw,WINDOW).status,'window-unavailable');
 const atWindow=context([],{schedule:{...emptyTripSchedule([]),departureTime:'12:00'}}),inside=deriveMealRoadAreas(route([7200]),atWindow,WINDOW);assert.equal(inside.status,'ready');assert.ok(inside.areas.every(area=>area.elapsedSeconds>0&&area.elapsedSeconds<7200));assert.equal(inside.areas.find(area=>area.sample==='early').elapsedSeconds,1);
});

test('corridor times follow explicit DST dates and reject ambiguous or absent departure timing',()=>{
 for(const [departureDate,expected] of [['2026-03-29','2026-03-29T10:45:00.000Z'],['2026-10-25','2026-10-25T11:45:00.000Z']]){const result=deriveMealRoadAreas(route([14400]),context([],{departureDate}),`${departureDate}:lunch`);assert.equal(result.status,'ready');assert.equal(result.areas[0].searchInstant,expected);}
 for(const departureDate of ['2026-03-29','2026-10-25']){const result=deriveMealRoadAreas(route([14400]),context([],{departureDate,schedule:{...emptyTripSchedule([]),departureTime:'02:30'}}),`${departureDate}:lunch`);assert.equal(result.status,'window-unavailable');assert.deepEqual(result.areas,[]);}
 assert.equal(deriveMealRoadAreas(route([14400]),context([],{schedule:emptyTripSchedule([])}),WINDOW).status,'window-unavailable');
});

test('packed skipped and absent windows do not generate corridor searches',()=>{
 for(const mode of ['packed','skip']){const raw=context();raw.mealPreferences.lunch.mode=mode;const result=deriveMealRoadAreas(route([14400]),raw,WINDOW);assert.equal(result.status,'window-unavailable');assert.deepEqual(result.areas,[]);}
 assert.equal(deriveMealRoadAreas(route([14400]),context(),'2026-10-03:dinner').status,'window-unavailable');assert.equal(deriveMealRoadAreas(route([1800]),context(),WINDOW).status,'window-unavailable');
});

test('corridor sampling leaves source and context untouched and preserves legacy singular output',()=>{
 const source=route([5400,5400]),raw=context([stop('pause',[1,0])]);raw.schedule.stops[0].breakMinutes=45;const before=structuredClone({source,raw}),legacy=deriveMealRoadArea(source,raw,WINDOW),result=deriveMealRoadAreas(source,raw,WINDOW);
 assert.deepEqual(deriveMealRoadArea(source,raw,WINDOW),legacy);assert.deepEqual({source,raw},before);assert.ok(result.areas.length<=3);
 for(const area of result.areas){area.point.coordinates[0]=99;area.samples.push('forged');}assert.deepEqual({source,raw},before);assert.deepEqual(deriveMealRoadArea(source,raw,WINDOW),legacy);
 assert.throws(()=>deriveMealRoadAreas(source,{...raw,freeQuery:'cafe'},WINDOW));
});
