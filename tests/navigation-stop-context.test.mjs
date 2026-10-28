import test from 'node:test';
import assert from 'node:assert/strict';
import {projectNavigationStopContext} from '../public/navigation-stop-context.mjs';
import {projectNavigationJourney,moveNavigationProgress,normalizeNavigationProgress} from '../public/navigation-progress.mjs';
import {emptyTripSchedule} from '../public/trip-schedule.mjs';
const now=Date.parse('2026-10-04T12:00:00Z');
function fixture(){
 const point=(label,x)=>({label,coordinates:[x,48]});
 const stops=[{id:'lunch',kind:'break',point:point('TEST ONLY lunch address',3),reservation:'planned',checkin:null,checkout:null,phone:'+33123456789',sourceUrl:null,party:null},{id:'hotel',kind:'stay',point:point('TEST ONLY hotel address',4),reservation:'confirmed',checkin:'2026-10-06',checkout:'2026-10-08',phone:null,sourceUrl:'https://example.test/hotel',party:null},{id:'charge',kind:'break',point:point('TEST ONLY charger address',5),reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}];
 const origin=point('TEST ONLY start address',2),destination=point('TEST ONLY final address',6),legs=Array.from({length:4},()=>({durationSeconds:3600,distanceMeters:50000}));
 const snapshot={origin,destination,stops,historical:false,selectedRouteId:'chosen',result:{status:'ready',dataMode:'provider-reference',providerMode:'reference',quoteToken:'a'.repeat(32),origin,destination,waypoints:stops.map(row=>row.point),fetchedAt:new Date(now).toISOString(),quoteExpiresAt:new Date(now+60000).toISOString(),routes:[{id:'chosen',durationSeconds:14400,distanceMeters:200000,legs}]}};
 const schedule=emptyTripSchedule(stops);schedule.departureTime='11:00';schedule.stops[0].breakMinutes=45;schedule.stops[1].nextDepartureLocal='2026-10-08T08:00';schedule.stops[2].breakMinutes=0;
 return {snapshot,stops,schedule,departureDate:'2026-10-06',now,online:true};
}
function journey(input,count=0){let progress=null;for(let i=0;i<count;i++)progress=moveNavigationProgress(input.snapshot,input.departureDate,progress,1);return {...projectNavigationJourney(input.snapshot,input.departureDate,progress),snapshot:input.snapshot,departureDate:input.departureDate};}
test('canonical next stop publishes declared estimated arrival and independent public contacts without mutation or coordinates',()=>{
 const input=fixture(),before=structuredClone(input),model=projectNavigationStopContext(journey(input),input);
 assert.equal(model.label,'TEST ONLY lunch address');assert.equal(model.stopId,'lunch');assert.equal(model.arrivalInstant,'2026-10-06T10:00:00.000Z');assert.equal(model.timeZone,'Europe/Paris');assert.equal(model.expiresAt,now+60000);assert.equal(model.phone,'+33123456789');assert.equal(model.sourceUrl,null);assert.equal(model.stay,null);assert.deepEqual(input,before);assert.doesNotMatch(JSON.stringify(model),/quoteToken|coordinates|costCents|booking|availability/);
});
test('canonical shared road result qualifies its clock without serializing the result for context equality',t=>{
 const input=fixture(),current=journey(input),stringify=JSON.stringify;let serializations=0;
 t.mock.method(JSON,'stringify',function(value,...args){if(value===input.snapshot.result)serializations++;return Reflect.apply(stringify,this,[value,...args]);});
 const model=projectNavigationStopContext(current,input);assert.equal(model.arrivalInstant,'2026-10-06T10:00:00.000Z');assert.equal(model.expiresAt,now+60000);assert.equal(serializations,0,'The identical canonical result needs no full-result equality serialization');
});
test('detached equal road evidence still qualifies the same planned clock',()=>{
 const input=fixture(),current=journey(input),detached=structuredClone(input);assert.notEqual(detached.snapshot.result,input.snapshot.result);
 const model=projectNavigationStopContext(current,detached);assert.equal(model.arrivalInstant,'2026-10-06T10:00:00.000Z');assert.equal(model.timeZone,'Europe/Paris');assert.equal(model.expiresAt,now+60000);
});
test('same-ticket detached geometry or provider provenance changes cannot borrow the canonical clock',()=>{
 const input=fixture();Object.assign(input.snapshot.result,{source:{name:'TEST ONLY routing provider',url:'https://example.test/reference'}});Object.assign(input.snapshot.result.routes[0],{geometry:{type:'LineString',coordinates:[[2,48],[3,48],[4,48],[5,48],[6,48]]}});const current=journey(input);
 for(const [label,mutate]of [['geometry',value=>value.routes[0].geometry.coordinates[1][0]+=.01],['provenance',value=>value.source.url='https://example.test/changed-provider']]){
  const detached=structuredClone(input);mutate(detached.snapshot.result);assert.equal(detached.snapshot.result.quoteToken,input.snapshot.result.quoteToken);const model=projectNavigationStopContext(current,detached);assert.equal(model.arrivalInstant,null,label);assert.equal(model.expiresAt,null,label);assert.equal(model.phone,'+33123456789',label);
 }
});
test('next-day resume and destination keep planned chronology rather than rebasing to reached time',()=>{
 const input=fixture(),hotel=projectNavigationStopContext(journey(input,1),input),charge=projectNavigationStopContext(journey(input,2),input),end=projectNavigationStopContext(journey(input,3),input);
 assert.deepEqual(hotel.stay,{checkin:'2026-10-06',checkout:'2026-10-08',nights:2,reservation:'confirmed'});assert.equal(hotel.phone,null);assert.equal(hotel.sourceUrl,'https://example.test/hotel');assert.equal(charge.arrivalInstant,'2026-10-08T07:00:00.000Z');assert.equal(end.stopId,null);assert.equal(end.label,'TEST ONLY final address');assert.equal(end.arrivalInstant,'2026-10-08T08:00:00.000Z');assert.equal(end.phone,null);assert.equal(end.sourceUrl,null);assert.equal(projectNavigationStopContext(journey(input,4),input),null);
 const later={...input,now:now+30000};assert.equal(projectNavigationStopContext(journey(input,2),later).arrivalInstant,charge.arrivalInstant);
});
test('retained/offline/expired/unknown and mismatched context never borrow a planned clock',()=>{
 for(const change of [i=>i.snapshot.historical=true,i=>i.online=false,i=>i.now+=60000,i=>i.snapshot.result.fetchedAt=new Date(now+1).toISOString(),i=>i.snapshot.selectedRouteId='missing',i=>i.schedule.departureTime='',i=>i.snapshot.result=null]){
  const input=fixture();change(input);const model=projectNavigationStopContext(journey(input),input);assert.equal(model.arrivalInstant,null);assert.equal(model.expiresAt,null);assert.equal(model.label,'TEST ONLY lunch address');assert.equal(model.phone,'+33123456789');
 }
 const original=fixture();for(const change of [i=>i.stops.reverse(),i=>i.stops[0].id='different',i=>i.stops[0].point.label='Different address',i=>i.departureDate='2026-10-07',i=>i.origin={...i.snapshot.origin,label:'Other origin'},i=>i.destination={...i.snapshot.destination,label:'Other destination'},i=>i.snapshot.selectedRouteId='other']){const context=structuredClone(original);change(context);assert.equal(projectNavigationStopContext(journey(original),context).arrivalInstant,null);}
 assert.equal(projectNavigationStopContext(journey(original),null).arrivalInstant,null);
});
test('partial earlier declarations never infer downstream arrival, but an admitted first arrival can remain',()=>{
 const input=fixture();input.schedule.stops[0].breakMinutes=null;
 assert.equal(projectNavigationStopContext(journey(input),input).arrivalInstant,'2026-10-06T10:00:00.000Z');assert.equal(projectNavigationStopContext(journey(input,1),input).arrivalInstant,null);
});
test('contact and user-reported reservation changes preserve progress identity and are presented independently of clocks',()=>{
 const input=fixture(),previous=journey(input,1).progress;input.snapshot.stops[1].phone='+442012345678';input.snapshot.stops[1].reservation='planned';input.stops=input.snapshot.stops;
 assert.equal(normalizeNavigationProgress(previous,input.snapshot,input.departureDate).reachedCount,1);const model=projectNavigationStopContext(journey(input,1),input);assert.equal(model.phone,'+442012345678');assert.equal(model.stay.reservation,'planned');
 const undated=fixture();undated.snapshot.stops[1].checkin=null;undated.snapshot.stops[1].checkout=null;assert.deepEqual(projectNavigationStopContext(journey(undated,1),undated).stay,{checkin:null,checkout:null,nights:null,reservation:'confirmed'});
});
test('unsafe contacts cannot be rendered and detached or malformed navigation contexts fail safely',()=>{
 const input=fixture(),current=journey(input);for(const mutate of [j=>j.snapshot.stops[0].phone='javascript:alert(1)',j=>j.snapshot.stops[0].sourceUrl='https://example.test/?reservation=private',j=>j.snapshot.stops[0].sourceUrl='https://user:secret@example.test',j=>j.stopId='hotel',j=>j.leg.destination.label='Other venue']){const changed=structuredClone(current);mutate(changed);assert.equal(projectNavigationStopContext(changed,input),null);}
});

import {createNavigationJourney} from '../public/navigation-journey-ui.mjs';
function uiFixture(input,{language='en'}={}){
 const handlers=new Map(),container={hidden:false,innerHTML:'',contains:value=>Boolean(value?.main),querySelector:()=>null,replaceChildren(){this.innerHTML='';},addEventListener(key,fn){handlers.set(key,fn);},removeEventListener(){}},linksContainer={innerHTML:'',contains:value=>Boolean(value?.dialog),querySelector:()=>null,addEventListener(){},removeEventListener(){}},dialog={open:false,dataset:{},close(){this.open=false;},showModal(){this.open=true;},addEventListener(){},removeEventListener(){}};
 const controller=createNavigationJourney({container,linksContainer,dialog,getInput:()=>({snapshot:input.snapshot,departureDate:input.departureDate}),getTimelineInput:()=>input,getLanguage:()=>language});return {controller,container,linksContainer,dialog,handlers};
}
test('EN/FR compact context distinguishes declared zone, user-reported reservations and safe independent links',()=>{
 const oldDocument=globalThis.document,oldNow=Date.now;Date.now=()=>now;globalThis.document={activeElement:null};
 try{for(const language of ['en','fr']){const input=fixture(),ui=uiFixture(input,{language});try{ui.controller.restore(journey(input,1).progress);assert.match(ui.container.innerHTML,/data-next-arrival/);assert.match(ui.container.innerHTML,/Europe\/Paris/);assert.match(ui.container.innerHTML,/data-next-stay/);assert.match(ui.container.innerHTML,/data-next-reservation/);assert.match(ui.container.innerHTML,language==='en'?/Reservation reported by you/:/Réservation déclarée par vous/);assert.match(ui.container.innerHTML,/data-next-source[^>]*href="https:\/\/example.test\/hotel"/);assert.doesNotMatch(ui.container.innerHTML,/data-next-call|data-next-details/);input.snapshot.stops[1].phone='+442012345678';ui.controller.render();assert.match(ui.container.innerHTML,/data-next-call[^>]*href="tel:\+442012345678"/);input.snapshot.stops[1].phone=null;input.snapshot.stops[1].sourceUrl=null;ui.controller.render();assert.match(ui.container.innerHTML,/data-next-details/);assert.doesNotMatch(ui.container.innerHTML,/data-next-source|data-next-call/);}finally{ui.controller.destroy();}}}finally{Date.now=oldNow;globalThis.document=oldDocument;}
});
test('main card Undo retains keyboard focus and falls back to Navigate when Undo disappears',()=>{
 const oldDocument=globalThis.document;let focused=[];const active={main:true,id:'',hasAttribute:key=>key==='data-next-undo'},input=fixture(),ui=uiFixture(input);globalThis.document={activeElement:active};
 ui.container.querySelector=selector=>selector==='[data-next-undo]'&&ui.container.innerHTML.includes('data-next-undo')?{focus(){focused.push('undo');}}:selector==='#navigate-route'&&ui.container.innerHTML.includes('navigate-route')?{focus(){focused.push('navigate');}}:null;
 try{ui.controller.restore(journey(input,2).progress);focused=[];ui.handlers.get('click')({target:{closest:()=>active},preventDefault(){}});assert.ok(focused.includes('undo'));focused=[];ui.handlers.get('click')({target:{closest:()=>active},preventDefault(){}});assert.ok(focused.includes('navigate'));assert.equal(ui.controller.getProgress().reachedCount,0);}finally{ui.controller.destroy();globalThis.document=oldDocument;}
});
test('arrival expiry refreshes an open card/dialog without calls, coordinates, progress changes or abandoned timers',()=>{
 const oldDocument=globalThis.document,oldNow=Date.now,oldSet=globalThis.setTimeout,oldClear=globalThis.clearTimeout;let clock=now,timer=null,cleared=[];Date.now=()=>clock;globalThis.document={activeElement:null};globalThis.setTimeout=(callback,delay)=>{timer={callback,delay};return 123;};globalThis.clearTimeout=id=>cleared.push(id);
 const input=fixture(),ui=uiFixture(input);input.now=now;
 try{ui.controller.render();assert.equal(timer.delay,60005);ui.handlers.get('click')({target:{closest:()=>({main:true,hasAttribute:key=>key==='data-next-open'})},preventDefault(){}});assert.match(ui.linksContainer.innerHTML,/data-next-arrival/);clock=now+60001;timer.callback();assert.match(ui.container.innerHTML,/Planned arrival · <b>Unknown/);assert.match(ui.linksContainer.innerHTML,/Planned arrival · <b>Unknown/);assert.equal(ui.controller.getProgress().reachedCount,0);assert.doesNotMatch(ui.container.innerHTML,/48,3|48,2/);ui.controller.destroy();assert.ok(cleared.includes(123));}finally{Date.now=oldNow;globalThis.document=oldDocument;globalThis.setTimeout=oldSet;globalThis.clearTimeout=oldClear;}
});

test('ambiguous DST departure, detached road result and unknown overnight dates never invent arrival or nights',()=>{
 const input=fixture();input.departureDate='2026-10-25';input.schedule.departureTime='02:30';assert.equal(projectNavigationStopContext(journey(input),input).arrivalInstant,null);
 const original=fixture(),detached=structuredClone(original);detached.snapshot.result.quoteExpiresAt=new Date(now+300000).toISOString();assert.equal(projectNavigationStopContext(journey(original),detached).arrivalInstant,null);
 const undated=fixture();undated.snapshot.stops[1].checkin=null;undated.snapshot.stops[1].checkout=null;const context=projectNavigationStopContext(journey(undated,1),undated);assert.equal(context.stay.nights,null);assert.equal(context.stay.checkin,null);assert.equal(context.stay.checkout,null);
});
test('a retained old contact action cannot launch the previous place after the current itinerary changes',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};const input=fixture(),ui=uiFixture(input);let prevented=0;
 try{ui.controller.render();input.snapshot.stops[0].phone='+33111111111';ui.handlers.get('click')({target:{closest:()=>({main:true,hasAttribute:key=>key==='data-next-call',getAttribute:()=> 'tel:+33123456789'})},preventDefault(){prevented++;}});assert.equal(prevented,1);assert.match(ui.container.innerHTML,/href="tel:\+33111111111"/);assert.equal(ui.controller.getProgress().reachedCount,0);}finally{ui.controller.destroy();globalThis.document=oldDocument;}
});
