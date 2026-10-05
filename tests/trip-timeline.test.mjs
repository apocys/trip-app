import test from 'node:test';
import assert from 'node:assert/strict';
import {projectTripTimeline,timelineLocalDate} from '../public/trip-timeline.mjs';
import {emptyTripSchedule,assessTripSchedule} from '../public/trip-schedule.mjs';
import {createTripTimeline} from '../public/trip-timeline-ui.mjs';
const now=Date.parse('2026-10-04T12:00:00Z');
const stop=(id,kind='break')=>({id,kind,point:{label:`TEST ONLY ${id} address`,coordinates:[2+id.length/100,48]},reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null});
function fixture(){
 const stops=[stop('lunch'),{...stop('hotel','stay'),checkin:'2026-10-06',checkout:'2026-10-07',reservation:'confirmed'},stop('charge')],origin={label:'TEST ONLY Paris station',coordinates:[2,48]},destination={label:'TEST ONLY Lyon station',coordinates:[4,45]};
 const legs=stops.concat([null]).map(()=>({durationSeconds:3600,distanceMeters:50000})),route={id:'chosen',durationSeconds:14400,distanceMeters:200000,legs};
 const snapshot={origin,destination,stops,historical:false,selectedRouteId:'chosen',result:{status:'ready',dataMode:'provider-reference',providerMode:'reference',quoteToken:'a'.repeat(32),origin,destination,waypoints:stops.map(row=>row.point),fetchedAt:new Date(now).toISOString(),quoteExpiresAt:new Date(now+60000).toISOString(),routes:[route]}};
 const schedule=emptyTripSchedule(stops);schedule.departureTime='11:00';schedule.stops[0].breakMinutes=45;schedule.stops[1].nextDepartureLocal='2026-10-07T08:00';schedule.stops[2].breakMinutes=0;schedule.stops[2].activitySeconds=1800;
 return {snapshot:structuredClone(snapshot),stops,schedule,departureDate:'2026-10-06',now,online:true,vehicleKind:'ev',meals:{version:1,meals:[{stopId:'lunch',point:structuredClone(stops[0].point),intent:{meal:'lunch',localDate:'2026-10-06',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:30}}]},energyDraft:{joint:true,stops:[{id:'charge',pointIdentity:JSON.stringify(stops[2].point),stopKind:'break',required:true,offers:[{duration:'30'}]}]}};
}
const rows=value=>value.days.flatMap(day=>day.rows);
test('chosen multiday trip preserves exact ordered legs/stops with next morning restart and distinct local dates',()=>{
 const input=fixture(),before=structuredClone(input),model=projectTripTimeline(input);
 assert.equal(model.source,'estimated');assert.deepEqual(model.days.map(day=>day.date),['2026-10-06','2026-10-07']);assert.deepEqual(rows(model).map(row=>row.key),['origin','leg:0','stop:lunch','leg:1','stop:hotel','resume:hotel','leg:2','stop:charge','leg:3','destination']);
 assert.equal(rows(model).find(row=>row.stopId==='lunch').meal,'lunch');assert.equal(rows(model).find(row=>row.stopId==='charge').energyKind,'charging');assert.equal(rows(model).find(row=>row.stopId==='hotel').reservation,'confirmed');assert.deepEqual(input,before);
});
test('missing earlier pause blocks later dates/clocks even with a declared next morning hotel departure',()=>{
 const input=fixture();input.schedule.stops[0].breakMinutes=null;const model=projectTripTimeline(input),all=rows(model);assert.equal(model.status,'partial');assert.equal(all.find(row=>row.key==='stop:lunch').instant,'2026-10-06T10:00:00.000Z');assert.equal(all.find(row=>row.key==='stop:lunch').departureInstant,null);assert.ok(all.filter(row=>['stop:hotel','stop:charge','destination'].includes(row.key)).every(row=>row.instant===null));assert.equal(all.some(row=>row.type==='resume'),false);assert.equal(model.days.at(-1).date,null);
});
test('expired, historical, offline, future source, changed points/order and selected road cannot publish clocks or leg metrics',()=>{
 for(const change of [i=>i.now+=60000,i=>i.snapshot.historical=true,i=>i.online=false,i=>i.snapshot.result.fetchedAt=new Date(now+1).toISOString(),i=>i.snapshot.origin={...i.snapshot.origin,label:'Changed station'},i=>i.stops.reverse(),i=>i.snapshot.selectedRouteId='missing',i=>i.stops[0].point.label='Changed lunch']){const input=fixture();change(input);const model=projectTripTimeline(input);assert.notEqual(model.source,'estimated');assert.ok(rows(model).every(row=>!row.instant));assert.ok(rows(model).every(row=>row.type!=='drive'));assert.equal(rows(model).filter(row=>row.type==='stop').length,3);}
 const input=fixture();input.snapshot.result=null;assert.equal(projectTripTimeline(input).source,'needs-road');
});
test('meal/energy annotations bind exact stop, kind and one required offer without implying price or availability',()=>{
 for(const change of [i=>i.energyDraft.stops[0].pointIdentity='changed',i=>i.energyDraft.stops[0].stopKind='stay',i=>i.energyDraft.stops[0].required=false,i=>i.energyDraft.stops[0].offers.push({duration:'10'}),i=>i.energyDraft.stops.push(structuredClone(i.energyDraft.stops[0])),i=>i.energyDraft.joint=false]){const input=fixture();change(input);assert.equal(rows(projectTripTimeline(input)).find(row=>row.key==='stop:charge').energyKind,null);}
 const input=fixture();input.meals.meals[0].point.label='Changed meal';assert.equal(rows(projectTripTimeline(input)).find(row=>row.key==='stop:lunch').meal,null);const model=projectTripTimeline(fixture());assert.doesNotMatch(JSON.stringify(model),/quoteToken|costCents|availability|coordinates/);
});
test('admitted waiting is preserved only for a matching unexpired normalized timetable; drift falls back to declared time',()=>{
 const input=fixture(),route=input.snapshot.result.routes[0],timetable=assessTripSchedule(route,input.stops,input.schedule,{departureDate:input.departureDate});
 // A valid wait moves the first meal departure and every later same-day arrival.
 timetable.rows.forEach(row=>{row.activityStartInstant=row.arrivalInstant;row.waitingSeconds=0;});
 timetable.rows[0].activityStartInstant=new Date(Date.parse(timetable.rows[0].arrivalInstant)+600000).toISOString();timetable.rows[0].waitingSeconds=600;
 timetable.rows[0].departureInstant=new Date(Date.parse(timetable.rows[0].departureInstant)+600000).toISOString();timetable.rows[1].arrivalInstant=new Date(Date.parse(timetable.rows[1].arrivalInstant)+600000).toISOString();timetable.rows[1].activityStartInstant=timetable.rows[1].arrivalInstant;
 input.assessment={provenance:'assessed',expiresAt:now+30000,timetable};assert.equal(rows(projectTripTimeline(input)).find(row=>row.key==='stop:lunch').waitingSeconds,600);
 for(const mutate of [i=>i.assessment.expiresAt=now,i=>i.assessment.timetable.rows[0].stopId='wrong',i=>i.schedule.departureTime='10:00',i=>i.assessment.timetable.rows[0].waitingSeconds=1]){const copy=structuredClone(input);mutate(copy);assert.equal(rows(projectTripTimeline(copy)).find(row=>row.key==='stop:lunch').waitingSeconds,0);}
});
test('local midnight/DST arithmetic uses the declared zone and ambiguous departure produces undated rows',()=>{
 assert.equal(timelineLocalDate('2026-10-06T23:30:00Z','Europe/Paris'),'2026-10-07');const input=fixture();input.departureDate='2026-10-25';input.schedule.departureTime='02:30';assert.ok(rows(projectTripTimeline(input)).every(row=>row.date===null));
});
test('timeline actions recheck current exact ID, delegate only, and detached or removed controls cannot change a trip',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};let input=fixture(),handler,selected=[],details=0,map=0;
 const container={hidden:false,innerHTML:'',querySelectorAll:()=>[],contains:value=>Boolean(value),replaceChildren(){this.innerHTML='';},addEventListener(_name,fn){handler=fn;},removeEventListener:()=>{}};
 const controller=createTripTimeline({container,getInput:()=>({...input,now:Date.now(),snapshot:{...input.snapshot,historical:true}}),getLanguage:()=> 'en',onShowMap:id=>{map++;selected.push(id);},onDetails:id=>{details++;selected.push(id);}});
 try{controller.render();assert.match(container.innerHTML,/Reservation reported by you/);assert.match(container.innerHTML,/Saved journey/);const button=(id,type)=>({closest(){return this;},getAttribute:key=>key==='data-timeline-id'?id:null,hasAttribute:key=>key===type});handler({target:button('lunch','data-timeline-map')});handler({target:button('hotel','data-timeline-details')});assert.deepEqual(selected,['lunch','hotel']);const before=structuredClone(input);input.stops=input.stops.filter(row=>row.id!=='lunch');handler({target:button('lunch','data-timeline-map')});assert.equal(map,1);assert.equal(details,1);assert.deepEqual(input.snapshot,before.snapshot);assert.equal(controller.selectStop('removed'),false);}
 finally{controller.destroy();globalThis.document=oldDocument;}
});

test('direct roads reuse admitted total metrics when the provider omits individual legs, and malformed totals never publish them',()=>{
 const input=fixture();input.stops=[];input.snapshot.stops=[];input.snapshot.result.waypoints=[];input.schedule={...emptyTripSchedule(),departureTime:'08:00'};input.snapshot.result.routes[0].legs=[];
 assert.equal(rows(projectTripTimeline(input)).filter(row=>row.type==='drive').length,1);input.snapshot.result.routes[0].durationSeconds=Infinity;assert.equal(rows(projectTripTimeline(input)).filter(row=>row.type==='drive').length,0);
});
test('a hotel with a single required declared charge shows both purposes without a price or availability claim',()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};const input=fixture();input.snapshot.historical=true;input.energyDraft.stops.push({id:'hotel',pointIdentity:JSON.stringify(input.stops[1].point),stopKind:'stay',required:true,offers:[{duration:'30'}]});
 const container={hidden:false,innerHTML:'',querySelectorAll:()=>[],contains:()=>false,replaceChildren(){this.innerHTML='';},addEventListener:()=>{},removeEventListener:()=>{}};
 const controller=createTripTimeline({container,getInput:()=>input,getLanguage:()=> 'en'});try{controller.render();assert.match(container.innerHTML,/Overnight stay · Charging planned/);assert.match(container.innerHTML,/tariff and availability unconfirmed/);assert.doesNotMatch(container.innerHTML,/€/);}
 finally{controller.destroy();globalThis.document=oldDocument;}
});

test('a retained assessed timetable keeps its admitted exact driving legs at the extra-unit source rounding boundary',()=>{
 const input=fixture(),route=input.snapshot.result.routes[0],timetable=assessTripSchedule(route,input.stops,input.schedule,{departureDate:input.departureDate});timetable.rows.forEach(row=>{row.activityStartInstant=row.arrivalInstant;row.waitingSeconds=0;});
 route.distanceMeters+=route.legs.length+1;route.durationSeconds+=route.legs.length+1;input.assessment={provenance:'assessed',expiresAt:now+30000,timetable};const model=projectTripTimeline(input);assert.equal(model.status,'estimated');assert.equal(rows(model).filter(row=>row.type==='drive').length,4);assert.equal(rows(model).filter(row=>row.type==='drive').reduce((sum,row)=>sum+row.durationSeconds,0),14400);
 const ordinary=structuredClone(input);ordinary.assessment=null;assert.equal(rows(projectTripTimeline(ordinary)).filter(row=>row.type==='drive').length,0);input.assessment.expiresAt=now;assert.equal(rows(projectTripTimeline(input)).filter(row=>row.type==='drive').length,0);
});
test('timeline rerender retains the exact focused toolbar action instead of redirecting it to timing',()=>{
 const oldDocument=globalThis.document;let language='en';const input=fixture();input.snapshot.historical=true;
 for(const attribute of ['data-timeline-expand','data-timeline-edit-trip','data-timeline-timing']){
  let restored=false;const active={hasAttribute:key=>key===attribute,getAttribute:()=>null},replacement={getAttribute:()=>null,focus:()=>{restored=true;}};globalThis.document={activeElement:active};const container={innerHTML:'',contains:()=>true,querySelectorAll:selector=>selector===`[${attribute}]`?[replacement]:[],replaceChildren(){},addEventListener(){},removeEventListener(){}};
  const controller=createTripTimeline({container,getInput:()=>input,getLanguage:()=>language});try{controller.render();assert.equal(restored,true);language=language==='en'?'fr':'en';}finally{controller.destroy();}
 }
 globalThis.document=oldDocument;
});

test('expired assessed timing falls back to declarations and retains the next live road expiry',()=>{
 const input=fixture(),roadExpiry=Date.parse(input.snapshot.result.quoteExpiresAt);
 input.assessment={provenance:'assessed',expiresAt:now-1,timetable:assessTripSchedule(input.snapshot.result.routes[0],input.stops,input.schedule,{departureDate:input.departureDate})};
 const model=projectTripTimeline(input);
 assert.equal(model.source,'estimated');assert.ok(rows(model).some(row=>row.instant));assert.equal(model.expiresAt,roadExpiry);
 input.now=roadExpiry;const expired=projectTripTimeline(input);assert.equal(expired.expiresAt,null);assert.ok(rows(expired).every(row=>row.instant===null));
});

for(const [basis,metadata]of [
 ['no-traffic',{source:{name:'OSRM',url:'https://project-osrm.org/'},traffic:'unknown'}],
 ['departure-now',{source:{name:'TomTom Routing',url:'https://www.tomtom.com/legal/copyrights/'},routingProvider:'tomtom',traffic:'provider-estimate'}],
 ['departure-now',{source:{name:'TomTom Routing',url:'https://www.tomtom.com/copyright'},routingProvider:'tomtom',traffic:'provider-estimate'}],
 ['unknown',{source:{name:'Unrecognised',url:'https://example.com/'},traffic:'provider-estimate'}]
])test(`dated timeline distinguishes ${basis} road observation from future arrival traffic`,()=>{
 const input=fixture();Object.assign(input.snapshot.result,metadata);if(basis==='departure-now')input.snapshot.result.routes[0].traffic={status:'provider-estimate'};
 const model=projectTripTimeline(input);assert.equal(model.timingBasis,basis);assert.equal(model.roadObservedAt,new Date(now).toISOString());assert.equal(model.days[0].date,'2026-10-06');
 for(const change of [i=>i.online=false,i=>i.now+=60000,i=>i.snapshot.historical=true]){const copy=structuredClone(input);change(copy);const old=projectTripTimeline(copy);assert.equal(old.timingBasis,'unknown');assert.equal(old.roadObservedAt,null);assert.ok(rows(old).every(row=>row.instant===null));}
});
for(const language of ['en','fr'])test(`timeline copy qualifies TomTom departure-now traffic and exact observation on a future dated trip · ${language}`,()=>{
 const oldDocument=globalThis.document;globalThis.document={activeElement:null};const input=fixture();Object.assign(input.snapshot.result,{source:{name:'TomTom Routing',url:'https://www.tomtom.com/copyright'},routingProvider:'tomtom',traffic:'provider-estimate'});input.snapshot.result.routes[0].traffic={status:'provider-estimate'};
 const container={hidden:false,innerHTML:'',querySelectorAll:()=>[],contains:()=>false,replaceChildren(){this.innerHTML='';},addEventListener(){},removeEventListener(){}};
 const controller=createTripTimeline({container,getInput:()=>input,getLanguage:()=>language});try{controller.render();assert.match(container.innerHTML,language==='en'?/traffic at lookup/:/trafic à la recherche/);assert.match(container.innerHTML,language==='en'?/Later traffic is unconfirmed/:/Le trafic futur reste inconnu/);assert.match(container.innerHTML,/data-timeline-observed/);assert.doesNotMatch(container.innerHTML,/no live traffic|trafic non pris en compte/);assert.ok(container.innerHTML.includes('2026'));}finally{controller.destroy();globalThis.document=oldDocument;}
});

test('detached or contradictory traffic metadata never labels a timeline departure-now',()=>{
 const input=fixture();Object.assign(input.snapshot.result,{source:{name:'TomTom Routing',url:'https://www.tomtom.com/copyright'},routingProvider:'tomtom',traffic:'provider-estimate'});input.snapshot.result.routes[0].traffic={status:'provider-estimate'};
 for(const change of [i=>i.snapshot.result.source.url='https://example.com/',i=>i.snapshot.result.routingProvider='osrm',i=>i.snapshot.result.traffic='unknown',i=>i.snapshot.result.routes[0].traffic=null,i=>i.snapshot.result.routes[0].traffic.status='unknown',i=>i.snapshot.selectedRouteId='not-selected']){const copy=structuredClone(input);change(copy);assert.equal(projectTripTimeline(copy).timingBasis,'unknown');}
 const before=structuredClone(input);projectTripTimeline(input);assert.deepEqual(input,before);
});
