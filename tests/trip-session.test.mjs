import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTripSession,readTripSession,saveTripSession} from '../public/trip-session.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
test('unfinished tab draft allowlists declarations and never retains initial fuel or provider credentials',()=>{
 const input={version:1,updatedAt:Date.now(),form:{locationOrigin:'Lyon',locationDestination:'Nice',vehicle:'ev',token:'secret',tripBudget:'bad'},energy:{capacity:'55',initial:'44',quoteToken:'secret'},questions:{step:'vehicle',purpose:'trip'},vehicleConfirmed:false};
 const result=normalizeTripSession(input);assert.equal(result.form.tripBudget,'bad');assert.equal(result.form.locationOrigin,'Lyon');assert.deepEqual(result.energy,{capacity:'55'});assert.equal(result.snapshot,null);assert.equal(JSON.stringify(result).includes('secret'),false);assert.equal(result.vehicleConfirmed,false);
});

test('unfinished declarations survive an invalidated road without inventing route or provider authority',()=>{
 const stop={id:'lunch',kind:'break',point:{label:'Lunch stop',coordinates:[3,46]},reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
 const draft={origin:{label:'Paris',coordinates:[2,48],accuracyMeters:50,approximate:false,quoteToken:'secret'},destination:{label:'Lyon',coordinates:[4,45]},stops:[stop],schedule:{version:1,timeZone:'Europe/Paris',departureTime:'10:00',stops:[{stopId:'lunch',breakMinutes:45,nextDepartureLocal:null}]},meals:{version:1,meals:[{stopId:'lunch',point:stop.point,intent:{meal:'lunch',localDate:'2026-10-13',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]},mealPreferences:defaultMealPreferences(),expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:4500,parkingCents:null,otherCents:0},quoteToken:'secret',initial:'50',arrivalInstant:'2026-10-13T12:00:00Z'};
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 assert.equal(saveTripSession({form:{locationOrigin:'Paris',locationDestination:'Lyon'},snapshot:null,draft},storage),true);
 const result=readTripSession(storage);assert.equal(result.snapshot,null);assert.deepEqual(result.draft.stops,draft.stops);assert.deepEqual(result.draft.schedule,draft.schedule);assert.deepEqual(result.draft.meals,draft.meals);assert.deepEqual(result.draft.mealPreferences,draft.mealPreferences);assert.deepEqual(result.draft.expenses,draft.expenses);
 assert.deepEqual(result.draft.origin,{label:'Paris',coordinates:[2,48],locationHistory:{version:1,kind:'device-location',accuracyMeters:50,approximate:false}});assert.deepEqual(result.draft.destination,draft.destination);assert.doesNotMatch(JSON.stringify(result),/secret|arrivalInstant|"initial"/);
});

test('invalid independent optional sidecars do not erase valid points and chosen stops',()=>{
 const stop={id:'stay',kind:'stay',point:{label:'Confirmed stay',coordinates:[3,46]},reservation:'confirmed',checkin:'2026-10-13',checkout:'2026-10-14',phone:null,sourceUrl:null,party:{adults:2,children:0,rooms:1}};
 const result=normalizeTripSession({version:1,updatedAt:Date.now(),draft:{origin:{label:'Paris',coordinates:[2,48]},destination:null,stops:[stop],schedule:{bad:true},meals:{bad:true},expenses:{quoteToken:'secret'}}});
 assert.equal(result.snapshot,null);assert.deepEqual(result.draft.stops,[stop]);assert.equal(result.draft.origin.label,'Paris');assert.equal(result.draft.destination,null);assert.equal(result.draft.expenses,undefined);assert.equal(result.draft.meals,undefined);
});
test('invalid, oversized, expired and denied storage are recoverable',()=>{
 assert.equal(normalizeTripSession({version:1,updatedAt:Date.now()-13*3600000}),null);assert.equal(readTripSession({getItem(){throw Error();}}),null);assert.equal(saveTripSession({}, {setItem(){throw Error();}}),false);assert.equal(readTripSession({getItem:()=>'{oops'}),null);assert.equal(readTripSession({getItem:()=> 'x'.repeat(1500001)}),null);
});
test('tab draft reuses road sanitization while retaining route, declared schedule and checkboxes',()=>{
 const snapshot={origin:{label:'Paris',coordinates:[2,48]},destination:{label:'Lyon',coordinates:[4,45]},stops:[],selectedRouteId:'road',schedule:{version:1,timeZone:'Europe/Paris',departureTime:'08:30',stops:[]},result:{dataMode:'provider-reference',quoteToken:'private-token',routes:[{id:'road',distanceMeters:9000,durationSeconds:900,geometry:{type:'LineString',coordinates:[[2,48],[4,45]]},tolls:{status:'complete',costCents:999}}]}};
 const values=new Map(),storage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
 assert.equal(saveTripSession({form:{departureDate:'2026-10-09'},snapshot,amenities:['parking','stepFreeAccess','injected'],requireEv:true,dismissedProfileInvitation:'declared-trip'},storage),true);
 const result=readTripSession(storage);assert.equal(result.snapshot.selectedRouteId,'road');assert.equal(result.snapshot.schedule.departureTime,'08:30');assert.deepEqual(result.snapshot.result.routes[0].tolls,{status:'unknown',costCents:null});assert.deepEqual(result.amenities,['parking','stepFreeAccess']);assert.equal(result.requireEv,true);assert.equal(result.dismissedProfileInvitation,'declared-trip');assert.doesNotMatch(JSON.stringify(result),/private-token/); // The exact toll null/status assertion above rejects untrusted prices; timestamps may contain 999.
 assert.deepEqual(result.draft.origin,{label:'Paris',coordinates:[2,48]});assert.equal(result.draft.schedule.departureTime,'08:30');
 const edited=normalizeTripSession({...result,draft:{...result.draft,destination:{label:'Changed destination',coordinates:[5,44]}}});assert.equal(edited.snapshot,null);assert.equal(edited.draft.destination.label,'Changed destination');
});

test('legacy unfinished sessions keep timing without a road and typed labels do not become confirmed points',()=>{
 const result=normalizeTripSession({version:1,updatedAt:Date.now(),form:{locationOrigin:'Unconfirmed typed start'},schedule:{departureTime:'09:30',timeZone:'Europe/London'}});
 assert.equal(result.draft.schedule.departureTime,'09:30');assert.equal(result.draft.schedule.timeZone,'Europe/London');assert.equal(result.draft.origin,null);assert.equal(result.draft.destination,null);assert.deepEqual(result.draft.stops,[]);assert.equal(result.snapshot,null);
});
