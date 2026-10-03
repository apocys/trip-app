import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareStopChange,stopChangeReady,stopChangeIdentity,createStopUndo,restoreStopUndo} from '../public/trip-stop-change.mjs';
import {freshMemoryRoad} from '../public/locations.mjs';
import {createTripStopChange} from '../public/trip-stop-change-ui.mjs';
const now=Date.parse('2026-10-04T08:00:00Z'),iso=offset=>new Date(now+offset).toISOString();
const point=(label,x)=>({label:'TEST ONLY '+label,coordinates:[x,48]});
const newPoint=point('Replacement avenue',2.35);
function road(request,extra=0){
 const legs=Array.from({length:request.waypoints.length+1},()=>({distanceMeters:10000,durationSeconds:3600+extra}));
 return {status:'ready',dataMode:'provider-reference',providerMode:'reference',source:{name:'OSRM reference',url:'https://project-osrm.org/'},quoteToken:'a'.repeat(32),fetchedAt:iso(0),quoteExpiresAt:iso(60000),...structuredClone(request),routes:[{id:'road',distanceMeters:legs.length*10000,durationSeconds:legs.length*(3600+extra),legs,geometry:{type:'LineString',coordinates:[request.origin,...request.waypoints,request.destination].map(row=>row.coordinates)}}]};
}
function fixture(){
 const origin=point('Origin station',2),destination=point('Destination station',3);
 const stops=['meal','hotel','charge'].map((id,i)=>({id,point:point(id,2.2+i*.2),kind:id==='hotel'?'stay':'break',reservation:'planned',checkin:id==='hotel'?'2026-10-06':null,checkout:id==='hotel'?'2026-10-07':null,party:id==='hotel'?{adults:2,children:0,rooms:1}:null,phone:'+33123456789',sourceUrl:'https://example.com/old'}));
 const result=road({origin,destination,waypoints:stops.map(row=>row.point)});
 return {snapshot:{origin,destination,stops,result,historical:false,selectedRouteId:'road'},settings:{departureDate:'2026-10-06',vehicle:{kind:'ev'},party:{adults:2,children:0,rooms:1}},schedule:{version:1,timeZone:'Europe/Paris',departureTime:'11:00',stops:stops.map(stop=>({stopId:stop.id,breakMinutes:stop.kind==='break'?30:null,nextDepartureLocal:stop.kind==='stay'?'2026-10-07T08:00':null,activitySeconds:0}))},meals:{version:1,meals:[{stopId:'meal',point:stops[0].point,intent:{meal:'lunch',localDate:'2026-10-06',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]},energyDraft:{joint:true,capacity:'50',initial:'40',stops:stops.map(stop=>({id:stop.id,pointIdentity:JSON.stringify(stop.point),pointVersion:1,stopKind:stop.kind,required:false,offers:[],cost:'',pause:'0',rest:'480',window:{required:false,earliest:'',latest:'',allowWait:false,open:false}}))},expenses:{version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:2000,parkingCents:null,otherCents:0}};
}
const prepare=(state,id='meal',options={})=>prepareStopChange(state,{stopId:id,point:newPoint},{route:async request=>road(request,60),now:()=>now,...options});
test('replacement stays detached, changes one exact point, keeps order, dates, party and reported commitments',async()=>{
 const state=fixture();state.snapshot.stops[2].reservation='confirmed';const before=structuredClone(state),candidate=await prepare(state,'hotel');
 assert.deepEqual(state,before);assert.deepEqual(candidate.after.snapshot.stops.map(row=>row.id),['meal','hotel','charge']);
 assert.deepEqual(candidate.after.snapshot.stops[2],state.snapshot.stops[2]);
 assert.deepEqual(candidate.after.snapshot.stops[1],{...state.snapshot.stops[1],point:newPoint,phone:null,sourceUrl:null});
 assert.deepEqual(candidate.after.settings,state.settings);assert.deepEqual(candidate.after.expenses,state.expenses);assert.equal(candidate.effects.prices,'needs-recheck');assert.equal(candidate.effects.drivingSeconds,240);assert.equal(candidate.effects.distanceMeters,0);
 assert.throws(()=>candidate.after.snapshot.stops.push({}));assert.ok(stopChangeReady(candidate,state,{now}));
});
test('explicit meal change rebinds original dated user intent and assesses its shifted meal window',async()=>{
 const state=fixture(),candidate=await prepare(state);assert.deepEqual(candidate.after.meals.meals[0].intent,state.meals.meals[0].intent);assert.deepEqual(candidate.after.meals.meals[0].point,newPoint);assert.equal(candidate.after.schedule.stops[0].breakMinutes,30);assert.deepEqual(candidate.effects.mealIssues,[]);
 const late=await prepare(state,'meal',{route:async request=>road(request,7200)});assert.equal(late.effects.mealIssues[0].status,'outside-window');
});
test('charging/fuel changes cannot transplant located offers, compatibility, costs or arrival windows',async()=>{
 for(const source of ['evSource','fuelSource']){
  const state=fixture(),row=state.energyDraft.stops[2];row.required=true;row.cost='4.00';row.pause='30';row.window={required:true,earliest:'2026-10-07T10:00',latest:'2026-10-07T12:00',allowWait:true,open:true};row.offers=[{id:'old',[source]:{token:'private-source'},compatible:true,eligible:true,price:'2.00'}];state.schedule.stops[2].activitySeconds=1800;
  const candidate=await prepare(state,'charge'),next=candidate.after.energyDraft.stops[2];assert.equal(next.required,true);assert.deepEqual(next.offers,[]);assert.equal(next.cost,'');assert.equal(next.pause,'');assert.equal(next.window.required,true);assert.equal(next.window.earliest,'');assert.equal(next.window.latest,'');assert.equal(next.pointIdentity,JSON.stringify(newPoint));assert.equal(candidate.after.schedule.stops[2].activitySeconds,null);assert.equal(candidate.effects.destinationInstant,null);assert.equal(candidate.effects.energyNeedsReview,true);assert.doesNotMatch(JSON.stringify(candidate.after),/private-source/);
 }
});
test('changing an earlier stop revokes later EV sessions and blocks their clock while preserving their energy obligation',async()=>{
 const state=fixture();state.energyDraft.stops[2].offers=[{evSource:{sessionToken:'old-session'}}];state.schedule.stops[2].activitySeconds=1800;
 const candidate=await prepare(state);assert.equal(candidate.after.energyDraft.stops[2].required,true);assert.deepEqual(candidate.after.energyDraft.stops[2].offers,[]);assert.equal(candidate.after.schedule.stops[2].activitySeconds,null);assert.equal(candidate.effects.destinationInstant,null);assert.equal(candidate.effects.energyNeedsReview,true);
});
test('confirmed target, absent IDs and duplicate endpoints/stops fail before road requests',async()=>{
 for(const [id,pointChange,reserved] of [['hotel',newPoint,true],['absent',newPoint,false],['meal',point('duplicate',2),false],['meal',point('duplicate',2.6),false],['meal',point('same',2.2),false]]){
  const state=fixture();if(reserved)state.snapshot.stops[1].reservation='confirmed';let calls=0;
  await assert.rejects(prepareStopChange(state,{stopId:id,point:pointChange},{now:()=>now,route:async()=>{calls++;}}));assert.equal(calls,0);
 }
});
test('route request contains public routing points only, never reservation/profile/timing/contact/price sidecars',async()=>{
 const state=fixture();state.snapshot.origin.source={name:'source',url:'https://example.com/source'};let request;
 await prepare(state,'meal',{route:async value=>{request=value;return road(value);}});
 assert.deepEqual(Object.keys(request).sort(),['destination','origin','waypoints']);assert.deepEqual(Object.keys(request.origin).sort(),['coordinates','label']);assert.doesNotMatch(JSON.stringify(request),/phone|party|reservation|capacity|expenses|activitySeconds|source/);
});
test('held response is discarded for changed context, expiry, cancellation and offline without mutation',async()=>{
 for(const change of ['changed','expired','cancelled','offline']){
  const state=fixture(),copy=structuredClone(state),controller=new AbortController();let time=now,valid=true,online=true;
  await assert.rejects(prepare(state,'meal',{signal:controller.signal,now:()=>time,isCurrent:()=>valid,online:()=>online,route:async request=>{if(change==='changed')valid=false;if(change==='expired')time+=60000;if(change==='cancelled')controller.abort();if(change==='offline')online=false;return road(request);}}));assert.deepEqual(state,copy);
 }
});
test('malformed, wrong-provider, wrong-order, future and expired returned road cannot become a preview',async()=>{
 for(const mutate of [r=>r.source.url='https://other.example/',r=>r.waypoints.reverse(),r=>r.routes[0].geometry.coordinates.reverse(),r=>r.routes[0].legs.pop(),r=>r.fetchedAt=iso(1),r=>r.quoteExpiresAt=iso(0)])await assert.rejects(prepare(fixture(),'meal',{route:async request=>{const result=road(request);mutate(result);return result;}}),/unavailable/);
});
test('Apply admission refuses any intervening trip/stop/schedule/meal/profile/expense/energy edit or expired/offline source',async()=>{
 const base=fixture(),prepared=await prepare(base);
 for(const edit of [s=>s.snapshot.stops[1].reservation='confirmed',s=>s.schedule.departureTime='10:00',s=>s.meals.meals[0].intent.start='11:00',s=>s.settings.party.adults=3,s=>s.expenses.mealsCents=1000,s=>s.energyDraft.initial='20']){const state=structuredClone(base);edit(state);assert.equal(stopChangeReady(prepared,state,{now}),false);}
 assert.equal(stopChangeReady(prepared,base,{now:now+60000}),false);assert.equal(stopChangeReady(prepared,base,{now,online:false}),false);assert.deepEqual(stopChangeIdentity(base),prepared.binding);
});
test('Undo restores original declarations as historical with no tickets/proofs and no transfer of original energy authority',async()=>{
 const state=fixture();state.energyDraft.stops[2].offers=[{fuelSource:{quoteToken:'old-fuel'}}];const prepared=await prepare(state),undo=createStopUndo(state,prepared.after),restored=restoreStopUndo(undo,prepared.after);
 assert.deepEqual(restored.snapshot.stops,state.snapshot.stops);assert.deepEqual(restored.meals,state.meals);assert.equal(restored.snapshot.historical,true);assert.equal(restored.snapshot.result.quoteToken,undefined);assert.equal(freshMemoryRoad(restored.snapshot,restored.snapshot.stops,{now}),false);assert.deepEqual(restored.energyDraft.stops[2].offers,[]);assert.equal(restored.energyDraft.stops[2].required,true);assert.equal(restored.schedule.stops[2].activitySeconds,null);assert.doesNotMatch(JSON.stringify(restored),/old-fuel|appliedJourney/);assert.deepEqual(restored.expenses,state.expenses);
});
test('Undo cannot overwrite an intervening reservation, route, declaration or new trip',async()=>{
 const state=fixture(),prepared=await prepare(state),undo=createStopUndo(state,prepared.after);
 for(const edit of [s=>s.snapshot.stops[1].reservation='confirmed',s=>s.settings.departureDate='2026-10-08',s=>s.schedule.stops[0].breakMinutes=45,s=>s.snapshot.selectedRouteId='other',s=>s.energyDraft.initial='10',s=>s.expenses.otherCents=300]){const current=structuredClone(prepared.after);edit(current);assert.throws(()=>restoreStopUndo(undo,current),/changed/);}
 assert.equal(restoreStopUndo(undo,prepared.after).snapshot.historical,true);
});
test('provider-shaped address choices strip metadata while a neutral joint hotel retains its explicit activity declaration',async()=>{
 const state=fixture(),candidate=await prepareStopChange(state,{stopId:'hotel',point:{...newPoint,id:'provider-place',displayName:'Display name',context:'Postal district',source:{name:'IGN',url:'https://example.com/'}}},{route:async request=>road(request),now:()=>now});
 assert.deepEqual(candidate.after.snapshot.stops[1].point,newPoint);assert.equal(candidate.after.schedule.stops[1].activitySeconds,0);assert.equal(candidate.after.energyDraft.stops[1].pause,'0');assert.notEqual(candidate.effects.destinationInstant,null);
});
test('retained required arrival windows suppress preview arrival instead of omitting enforced waiting',async()=>{
 for(const destination of [true,false]){const state=fixture();if(destination)state.energyDraft.destinationWindow={required:true,earliest:'2026-10-07T18:00',latest:'2026-10-07T19:00',allowWait:true};else state.energyDraft.stops[1].window.required=true;const candidate=await prepare(state);assert.equal(candidate.effects.destinationInstant,null);assert.equal(candidate.effects.arrivalNeedsReview,true);assert.equal(candidate.effects.timingStatus,'partial');}
});
test('a replaced venue retains its required-arrival obligation with unknown new hours instead of silently dropping it',async()=>{
 const state=fixture();state.energyDraft.stops[0].window={required:true,earliest:'2026-10-06T12:00',latest:'2026-10-06T14:00',allowWait:true,open:false};
 const candidate=await prepare(state);assert.equal(candidate.after.energyDraft.stops[0].window.required,true);assert.equal(candidate.after.energyDraft.stops[0].window.earliest,'');assert.equal(candidate.after.energyDraft.stops[0].window.latest,'');assert.equal(candidate.effects.destinationInstant,null);assert.equal(candidate.effects.arrivalNeedsReview,true);
});
test('controller locks reentrant Apply/Undo, catches invalid current state and retains only the post-Apply Undo binding',async()=>{
 const previous={document:globalThis.document,fetch:globalThis.fetch,clock:Date.now};let state=fixture(),failRead=false,applies=0,controller;
 const listeners=new Map(),nodes=new Map(),buttons=[];
 const node=attrs=>({value:'TEST ONLY Replacement',checked:true,disabled:false,textContent:'',innerHTML:'',type:'button',setAttribute(key){attrs.add(key);},hasAttribute:key=>attrs.has(key),closest(){return this;},addEventListener(key,fn){this[key]=fn;},append(child){buttons.push(child);},replaceChildren(){buttons.length=0;},focus(){}});
 for(const key of ['query','status','places','preview','reviewed','apply'])nodes.set(`[data-change-${key}]`,node(new Set([`data-change-${key}`])));
 const dialog={open:false,innerHTML:'',querySelector:key=>nodes.get(key),addEventListener:(key,fn)=>listeners.set(key,fn),showModal(){this.open=true;},close(){this.open=false;listeners.get('close')?.();}};
 globalThis.document={activeElement:{focus(){}},createElement:()=>node(new Set())};Date.now=()=>now;
 globalThis.fetch=async(url,options)=>({ok:true,json:async()=>url.startsWith('/api/geocode')?{candidates:[newPoint]}:road(JSON.parse(options.body))});
 try{
  controller=createTripStopChange({dialog,getState:()=>{if(failRead)throw new Error('invalid expenses');return state;},getLanguage:()=> 'en',onDetails:()=>{},onApply:next=>{applies++;listeners.get('click')({target:nodes.get('[data-change-apply]')});assert.equal(controller.undoLast(),false);state=structuredClone(next);return true;}});
  assert.equal(controller.open('meal'),true);listeners.get('submit')({preventDefault(){}});await new Promise(setImmediate);buttons[0].click();await new Promise(setImmediate);
  failRead=true;listeners.get('change')({target:nodes.get('[data-change-reviewed]')});assert.equal(nodes.get('[data-change-apply]').disabled,true);assert.equal(applies,0);
  failRead=false;listeners.get('change')({target:nodes.get('[data-change-reviewed]')});listeners.get('click')({target:nodes.get('[data-change-apply]')});assert.equal(applies,1);assert.equal(controller.canUndo(),true);
  assert.equal(controller.undoLast(),true);assert.equal(applies,2);assert.equal(state.snapshot.historical,true);assert.equal(controller.canUndo(),false);assert.equal(controller.undoLast(),false);
 }finally{controller?.cancel();globalThis.document=previous.document;globalThis.fetch=previous.fetch;Date.now=previous.clock;}
});
