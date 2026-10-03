import test from 'node:test';
import assert from 'node:assert/strict';
import {createLivePlanner,liveHotelRoadContext,liveHotelQuoteExpiry,liveAnchorDrivingTime} from '../public/live-planner.mjs';
import {retainItineraryHotelQuotes} from '../public/itinerary-comparison-ui.mjs';

const START=100000,iso=value=>new Date(value).toISOString();
function snapshot(expiry=START+10000){return {historical:false,selectedRouteId:'road',origin:{label:'TEST ONLY Paris',coordinates:[2,48]},destination:{label:'TEST ONLY Lyon',coordinates:[4,46]},stops:[],result:{status:'ready',dataMode:'provider-reference',providerMode:'reference',quoteToken:'r'.repeat(32),fetchedAt:iso(START-1000),quoteExpiresAt:iso(expiry),source:{name:'OSRM',url:'https://routing.openstreetmap.de/about.html'},waypoints:[],routes:[{id:'road',distanceMeters:200000,durationSeconds:10000,geometry:{type:'LineString',coordinates:[[2,48],[4,46]]}}]}};}
function anchor(expiry=START+10000){return {anchorToken:'a'.repeat(32),anchorExpiresAt:iso(expiry),coordinates:[3,47],checkin:'2026-10-02',checkout:'2026-10-03',kind:'destination'};}
function rates(expiry=START+10000){return {status:'ready',environment:'production',sandbox:false,quoteToken:'h'.repeat(32),quoteExpiresAt:iso(expiry),roadExpiresAt:iso(START+10000),fetchedAt:iso(START),detailToken:'d'.repeat(32),hotels:[{id:'hotel-one',name:'TEST ONLY Hotel',address:'TEST ONLY 12 rue des Voyageurs',coordinates:[3,47],sandbox:false,offers:[]}]};}
const settle=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};

class ElementStub {
  dataset={};value='';disabled=false;isConnected=true;hidden=false;open=false;html='';listeners=new Map();
  get innerHTML(){return this.html;}set innerHTML(value){this.html=value;}
  replaceChildren(){this.html='';}
  querySelectorAll(){return [];}
  querySelector(){return null;}
  closest(){return this;}
  addEventListener(name,handler){this.listeners.set(name,handler);}
  removeEventListener(name,handler){if(this.listeners.get(name)===handler)this.listeners.delete(name);}
  emit(name,target){this.listeners.get(name)?.({target,preventDefault(){}});}
}
class InputStub extends ElementStub {}
class SelectStub extends ElementStub {}
class FormStub extends ElementStub {}
class ButtonStub extends ElementStub {}
class ContainerStub extends ElementStub {
  nodes=new Map();inputs=[];classList={add(){}};
  set innerHTML(value){this.html=value;this.inputs=[];
    for(const tag of value.match(/<(?:input|select)\b[^>]*>/g)??[]){const name=/data-live-input="([^"]+)"/.exec(tag)?.[1];if(!name)continue;const node=tag.startsWith('<select')?new SelectStub():new InputStub();node.dataset.liveInput=name;node.dataset.liveScope=/data-live-scope="([^"]+)"/.exec(tag)?.[1];node.value=/value="([^"]*)"/.exec(tag)?.[1]??({anchor:'0',payment:'cash'}[name]??'');this.inputs.push(node);this.nodes.set(`#live-${name}`,node);}
    for(const tag of value.match(/<button\b[^>]*>/g)??[]){const name=/data-live-run="([^"]+)"/.exec(tag)?.[1];if(!name)continue;const node=new ButtonStub();node.disabled=/\sdisabled(?:\s|=|>)/.test(tag);this.nodes.set(`[data-live-run="${name}"]`,node);}
  }
  get innerHTML(){return this.html;}
  querySelectorAll(selector){if(selector==='[data-live-input]')return this.inputs;if(selector==='[data-live-hotel]'){const html=this.nodes.get('[data-live-hotel-results]')?.html??'';return [...html.matchAll(/data-live-hotel="([^"]+)"/g)].map(match=>{const article=new ElementStub();article.dataset.liveHotel=match[1];article.querySelector=()=>this.querySelector(`[data-live-detail="${match[1]}"]`);return article;});}return [];}
  querySelector(selector){if(selector==='img')return null;if(!this.nodes.has(selector))this.nodes.set(selector,new ElementStub());return this.nodes.get(selector);}
}
function harness(context,{road=snapshot(),online=true,onPreparationChange=(_planner)=>{}}={}){
  context.mock.timers.enable({apis:['Date','setTimeout'],now:START});
  const globals=['fetch','navigator','Element','HTMLInputElement','HTMLSelectElement','HTMLFormElement','HTMLButtonElement','addEventListener','removeEventListener'],original=new Map(globals.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
  const events=new EventTarget(),navigator={onLine:online},container=new ContainerStub(),calls=[],quotes=[],feedback=[],actions=[];let collector=[];
  const replies={'/api/trip-stops':()=>({status:'ready',anchors:[anchor()]}),'/api/hotels/search':()=>rates(),'/api/hotels/detail':()=>({status:'ready',hotel:{id:'hotel-one',phone:'+33123456789'}})};
  const fetch=async(path,options)=>{const record={path,body:JSON.parse(options.body),signal:options.signal};calls.push(record);const data=await replies[path](record);return {ok:true,json:async()=>data};};
  for(const [name,value]of Object.entries({fetch,navigator,Element:ElementStub,HTMLInputElement:InputStub,HTMLSelectElement:SelectStub,HTMLFormElement:FormStub,HTMLButtonElement:ButtonStub,addEventListener:events.addEventListener.bind(events),removeEventListener:events.removeEventListener.bind(events)}))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
  const planner=createLivePlanner({container,t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({departureDate:'2026-10-02',party:{adults:2,children:0,rooms:1},preferences:{maxDailyDrivingHours:6}}),getVehicleKind:()=> 'petrol',onPreparationChange:()=>onPreparationChange(planner),onFeedback:value=>feedback.push(value),onHotelQuotes:(data,query)=>{quotes.push({data,query});collector=retainItineraryHotelQuotes(collector,data,query);},onAddStay:value=>actions.push(value),onNavigateStop:value=>actions.push(value),onCompareStay:value=>actions.push(value)});
  context.after(()=>{planner.destroy();for(const [name,descriptor]of original)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});
  const field=(name,value)=>{const input=container.inputs.find(node=>node.dataset.liveInput===name);assert.ok(input,`field ${name} exists`);input.value=value;};
  const submit=()=>{field('checkin','2026-10-02');field('checkout','2026-10-03');field('adults','2');field('rooms','1');field('nationality','FR');const form=new FormStub();form.dataset.liveForm='hotels';container.emit('submit',form);};
  const click=key=>{const button=new ButtonStub();button.dataset[key]='hotel-one';container.emit('click',button);};
  planner.setSnapshot(road);
  return {planner,road,container,calls,replies,feedback,quotes,actions,submit,click,events,navigator,collector:()=>collector};
}

test('fresh road context requires online current source and original fetched lifetime',()=>{
 const value=snapshot();assert.equal(liveHotelRoadContext(value,{now:START}).expiry,START+10000);
 for(const change of [row=>row.historical=true,row=>row.historical=undefined,row=>row.result.source=null,row=>row.result.source.url='http://unsafe.example/',row=>row.result.providerMode='sample',row=>row.result.fetchedAt=iso(START+1),row=>row.result.fetchedAt=iso(START-900000),row=>row.result.quoteExpiresAt=iso(START)]){const bad=structuredClone(value);change(bad);assert.equal(liveHotelRoadContext(bad,{now:START}),null);}
 assert.equal(liveHotelRoadContext(value,{now:START,online:false}),null);
 const old=snapshot(START+9999999);old.result.fetchedAt=iso(START-899000);assert.equal(liveHotelRoadContext(old,{now:START}).expiry,START+1000);
});
test('same-token geometry, source, history and fetched timestamps affect road identity',()=>{
 const original=snapshot(),identity=liveHotelRoadContext(original,{now:START}).identity;
 for(const change of [row=>row.result.routes[0].geometry.coordinates[0][0]+=0.1,row=>row.result.source.name='Different source',row=>row.result.fetchedAt=iso(START-2000),row=>row.result.waypoints.push({coordinates:[3,47]}),row=>row.stops.push({id:'new-stop'})]){const value=structuredClone(original);change(value);assert.notEqual(liveHotelRoadContext(value,{now:START}).identity,identity);}
});
test('hotel display lifetime cannot exceed road, fetched ten minutes or issued rate ticket',()=>{
 const road=liveHotelRoadContext(snapshot(),{now:START});assert.equal(liveHotelQuoteExpiry(rates(START+2000),road,{now:START}),START+2000);
 const extended=rates(START+99999);assert.equal(liveHotelQuoteExpiry(extended,road,{now:START}),road.expiry);
 const detailBound={...rates(),detailExpiresAt:iso(START+500)};assert.equal(liveHotelQuoteExpiry(detailBound,road,{now:START}),START+500);
 for(const change of [row=>row.fetchedAt=iso(START+1),row=>row.fetchedAt=iso(START-600000),row=>row.quoteExpiresAt='bad',row=>row.quoteExpiresAt=iso(START),row=>row.roadExpiresAt='bad',row=>row.roadExpiresAt=iso(road.expiry+1),row=>row.detailExpiresAt='bad',row=>row.detailExpiresAt=iso(road.expiry+1)]){const value=rates();change(value);assert.equal(liveHotelQuoteExpiry(value,road,{now:START}),null);}
 const sample={status:'ready',sandbox:true,fetchedAt:iso(START)};assert.equal(liveHotelQuoteExpiry(sample,road,{now:START}),road.expiry);
});
for(const [name,change,online]of [['old',row=>{row.result.fetchedAt=iso(START-900000);},true],['historical',row=>{row.historical=true;},true],['offline',()=>{},false]])test(`${name} roads never load areas`,async context=>{
 const road=snapshot();change(road);const h=harness(context,{road,online});await settle();assert.equal(h.calls.length,0);assert.equal(h.container.querySelector('[data-live-status="anchors"]').html,'liveRefresh');
});
test('same-token geometry update aborts old area load and discards its late result',async context=>{
 const h=harness(context),held=deferred();await settle();h.replies['/api/trip-stops']=()=>held.promise;const next=structuredClone(h.road);next.result.source.name='New source';h.planner.setSnapshot(next);await settle();const pending=h.calls.at(-1);next.result.routes[0].geometry.coordinates[0][0]+=0.1;h.replies['/api/trip-stops']=()=>({status:'ready',anchors:[anchor()]});h.planner.setSnapshot(next);assert.equal(pending.signal.aborted,true);held.resolve({status:'ready',anchors:[{...anchor(),anchorToken:'z'.repeat(32)}]});await settle();assert.equal(h.container.querySelector('[data-live-run="hotels"]').disabled,false);
 // Only the new generation may provide areas; the old token is never submitted.
 h.submit();await settle();assert.equal(h.calls.at(-1).body.anchorToken,'a'.repeat(32));
});
test('in-place source mutation suppresses a late hotel response without a snapshot notification',async context=>{
 const h=harness(context);await settle();const held=deferred();h.replies['/api/hotels/search']=()=>held.promise;h.submit();await settle();const pending=h.calls.at(-1);h.road.result.source.name='Changed while loading';held.resolve(rates());await settle();assert.equal(pending.signal.aborted,true);assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');assert.equal(h.quotes.some(row=>row.data?.status==='ready'),false);assert.equal(h.container.querySelector('[data-live-status="anchors"]').html,'liveRefresh');assert.equal(h.container.querySelector('[data-live-status="hotels"]').html,'');assert.equal(['anchors','hotels'].filter(name=>h.container.querySelector(`[data-live-status="${name}"]`).html==='liveRefresh').length,1);
});
test('quote expiry clears current cards and blocks all stale quote actions',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>rates(START+1000);h.submit();await settle();assert.match(h.container.querySelector('[data-live-hotel-results]').html,/TEST ONLY Hotel/);context.mock.timers.tick(1000);assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');assert.equal(h.container.querySelector('[data-live-status="hotels"]').html,'liveRefresh');assert.equal(h.container.querySelector('[data-live-status="anchors"]').html,'');assert.equal(['anchors','hotels'].filter(name=>h.container.querySelector(`[data-live-status="${name}"]`).html==='liveRefresh').length,1);const before=h.calls.length;for(const action of ['liveDetail','liveCompareStay','liveItinerary','liveAdd'])h.click(action);await settle();assert.equal(h.actions.length,0);assert.equal(h.calls.length,before);
});
test('source expiry during detail fetch suppresses metadata and preserves independent rate collector',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>rates(START+50000);h.submit();await settle();assert.equal(h.collector().length,1);const held=deferred();h.replies['/api/hotels/detail']=()=>held.promise;h.click('liveDetail');await settle();const pending=h.calls.at(-1);context.mock.timers.tick(10000);assert.equal(pending.signal.aborted,true);held.resolve({status:'ready',hotel:{id:'hotel-one',phone:'+33123456789'}});await settle();assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');assert.equal(h.container.querySelector('[data-live-status="anchors"]').html,'liveRefresh');assert.equal(h.container.querySelector('[data-live-status="hotels"]').html,'');assert.equal(['anchors','hotels'].filter(name=>h.container.querySelector(`[data-live-status="${name}"]`).html==='liveRefresh').length,1);assert.equal(h.collector().length,1);assert.equal(h.collector()[0].expiry,START+50000);assert.equal(h.quotes.filter(row=>row.data?.hotels?.[0]?.phone).length,0);
});
test('offline and pagehide cancel outstanding work; pageshow only reloads free current areas',async context=>{
 const h=harness(context);await settle();const held=deferred();h.replies['/api/hotels/search']=()=>held.promise;h.submit();await settle();const pending=h.calls.at(-1);h.navigator.onLine=false;h.events.dispatchEvent(new Event('offline'));assert.equal(pending.signal.aborted,true);held.resolve(rates());await settle();assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');h.navigator.onLine=true;h.events.dispatchEvent(new Event('online'));await settle();const count=h.calls.filter(row=>row.path==='/api/trip-stops').length;h.events.dispatchEvent(new Event('pagehide'));context.mock.timers.tick(1000);assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');h.events.dispatchEvent(new Event('pageshow'));await settle();assert.equal(h.calls.filter(row=>row.path==='/api/trip-stops').length,count+1);assert.equal(h.calls.filter(row=>row.path==='/api/hotels/search').length,1);
});
test('destroy removes lifecycle listeners and cannot restart expiry or areas',async context=>{
 const h=harness(context);await settle();h.planner.destroy();const count=h.calls.length,quoteCount=h.quotes.length;context.mock.timers.tick(900000);for(const event of ['offline','online','pagehide','pageshow'])h.events.dispatchEvent(new Event(event));h.planner.setSnapshot(snapshot());await settle();assert.equal(h.calls.length,count);assert.equal(h.quotes.length,quoteCount);
});

test('action guard rejects an expired quote even when the timer has not run',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>rates(START+1000);h.submit();await settle();const count=h.calls.length;context.mock.timers.setTime(START+1000);h.click('liveDetail');await settle();assert.equal(h.calls.length,count);assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');assert.equal(h.feedback.at(-1),'liveRefresh');
});
test('invalid or extended area deadline never enables a paid hotel search',async context=>{
 const h=harness(context);await settle();h.replies['/api/trip-stops']=()=>({status:'ready',anchors:[{...anchor(),anchorExpiresAt:iso(START+10001)}]});const next=structuredClone(h.road);next.result.source.name='Rechecked source';h.planner.setSnapshot(next);await settle();assert.equal(h.container.querySelector('[data-live-run="hotels"]').disabled,true);h.submit();await settle();assert.equal(h.calls.filter(row=>row.path==='/api/hotels/search').length,0);assert.equal(h.feedback.at(-1),'liveRefresh');
});
test('a quote already expired on arrival never renders or enters the rate collector',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>rates(START);h.submit();await settle();assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');assert.equal(h.collector().length,0);assert.equal(h.container.querySelector('[data-live-status="hotels"]').html,'liveRefresh');
});

test('a shorter detail deadline clears cards and cancels an in-flight detail fetch',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>({...rates(),detailExpiresAt:iso(START+500)});h.submit();await settle();const held=deferred();h.replies['/api/hotels/detail']=()=>held.promise;h.click('liveDetail');await settle();const pending=h.calls.at(-1);context.mock.timers.tick(500);assert.equal(pending.signal.aborted,true);assert.equal(h.container.querySelector('[data-live-hotel-results]').html,'');held.resolve({status:'ready',hotel:{id:'hotel-one',phone:'+33123456789'}});await settle();assert.equal(h.quotes.filter(row=>row.data?.hotels?.[0]?.phone).length,0);assert.equal(h.container.querySelector('[data-live-status="hotels"]').html,'liveRefresh');
});

test('overnight driving labels require an explicit compatible source timing basis',()=>{
  const anchor={planningBasis:'provider-step-time',estimatedDrivingSeconds:18000,kind:'overnight',day:1};
  assert.equal(liveAnchorDrivingTime(anchor),'≈5h00');
  assert.equal(liveAnchorDrivingTime({...anchor,estimatedDrivingSeconds:3599}),'≈1h00');
  for(const update of [{planningBasis:'distance-only'},{planningBasis:undefined},{estimatedDrivingSeconds:null},{estimatedDrivingSeconds:NaN},{estimatedDrivingSeconds:-1},{estimatedDrivingSeconds:1.5},{estimatedDrivingSeconds:10000000}])assert.equal(liveAnchorDrivingTime({...anchor,...update}),null);
  assert.equal(liveAnchorDrivingTime({...anchor,planningBasis:'route-total'}),null);
  assert.equal(liveAnchorDrivingTime({...anchor,planningBasis:'route-total',kind:'destination',day:2}),null);
  assert.equal(liveAnchorDrivingTime({...anchor,planningBasis:'route-total',kind:'destination',day:1}),'≈5h00');
});

for(const [name,mutate]of [
 ['retargeted',reply=>{reply.hotel.coordinates=[3.5,47.5];}],
 ['stale',reply=>{reply.fetchedAt=iso(START-600000);}],
 ['future',reply=>{reply.fetchedAt=iso(START+1);}],
 ['wrong-source',reply=>{reply.sourceUrl='https://example.com/unrelated';}]
])test(`${name} hotel details cannot decorate source cards or any place action`,async context=>{
 const h=harness(context);await settle();h.submit();await settle();
 const reply={status:'ready',environment:'production',sandbox:false,fetchedAt:iso(START),sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',hotel:{id:'hotel-one',name:'UNTRUSTED DETAIL NAME',address:'UNTRUSTED DETAIL ADDRESS',coordinates:[3,47],phone:'+33123456789',sourceUrl:'https://example.com/detail-venue'}};
 mutate(reply);h.replies['/api/hotels/detail']=()=>reply;h.click('liveDetail');await settle();
 const html=h.container.querySelector('[data-live-hotel-results]').html;
 assert.doesNotMatch(html,/UNTRUSTED DETAIL|tel:\+33123456789/);
 for(const action of ['liveCompareStay','liveItinerary','liveAdd'])h.click(action);
 assert.equal(h.actions.length,3);
 for(const action of h.actions){const point=action.point??action;assert.deepEqual(point.coordinates,[3,47]);assert.doesNotMatch(point.label,/UNTRUSTED/);assert.ok(!action.phone);}
 assert.equal(h.calls.filter(row=>row.path==='/api/hotels/detail').length,1);
});

test('accepted detail contact expires independently while original rate point remains usable',async context=>{
 const h=harness(context);await settle();h.submit();await settle();
 h.replies['/api/hotels/detail']=()=>({status:'ready',environment:'production',sandbox:false,fetchedAt:iso(START-599800),sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',hotel:{id:'hotel-one',name:'TEST ONLY Fresh Detail',address:'TEST ONLY 12 rue des Voyageurs',coordinates:[3,47],phone:'+33123456789'}});
 h.click('liveDetail');await settle();assert.match(h.container.querySelector('[data-live-hotel-results]').html,/tel:\+33123456789/);
 context.mock.timers.tick(200);assert.doesNotMatch(h.container.querySelector('[data-live-hotel-results]').html,/tel:\+33123456789|TEST ONLY Fresh Detail/);
 h.click('liveCompareStay');assert.deepEqual(h.actions[0].point.coordinates,[3,47]);assert.equal(h.actions[0].phone,null);
 assert.match(h.container.querySelector('[data-live-hotel-results]').html,/TEST ONLY Hotel/);assert.equal(h.calls.filter(row=>row.path==='/api/hotels/search').length,1);
});

test('a filled missing rate point cannot be relocated by a later same-search detail',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>{const result=rates();result.hotels[0].coordinates=null;return result;};h.submit();await settle();
 const reply=point=>({status:'ready',environment:'production',sandbox:false,fetchedAt:iso(START),sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',hotel:{id:'hotel-one',name:point[0]===3?'TEST ONLY Accepted A':'UNTRUSTED B',coordinates:point,phone:point[0]===3?'+33111111111':'+33222222222'}});
 h.replies['/api/hotels/detail']=()=>reply([3,47]);h.click('liveDetail');await settle();h.click('liveCompareStay');assert.deepEqual(h.actions[0].point.coordinates,[3,47]);assert.equal(h.actions[0].phone,'+33111111111');
 h.replies['/api/hotels/detail']=()=>reply([3.5,47.5]);h.click('liveDetail');await settle();h.click('liveItinerary');assert.deepEqual(h.actions[1].point.coordinates,[3,47]);assert.equal(h.actions[1].phone,'+33111111111');assert.doesNotMatch(h.container.querySelector('[data-live-hotel-results]').html,/UNTRUSTED B|33222222222/);
});

test('fresh phone-only sandbox details remain labelled and cannot add a real stay',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>{const result=rates();result.sandbox=true;result.environment='sandbox';result.hotels[0].sandbox=true;return result;};h.submit();await settle();
 h.replies['/api/hotels/detail']=()=>({status:'ready',environment:'sandbox',sandbox:true,fetchedAt:iso(START),sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',hotel:{id:'hotel-one',phone:'+33123456789'}});
 h.click('liveDetail');await settle();const html=h.container.querySelector('[data-live-hotel-results]').html;assert.match(html,/tel:\+33123456789/);assert.match(html,/liveTestPrices/);for(const action of ['liveCompareStay','liveItinerary','liveAdd'])h.click(action);assert.equal(h.actions.length,0);
});

test('phone-only refresh retains the first detail point and its original deadline',async context=>{
 const h=harness(context);await settle();h.replies['/api/hotels/search']=()=>{const result=rates();result.hotels[0].coordinates=null;return result;};h.submit();await settle();
 let detailPoint=[3,47],observed=START-599800;
 h.replies['/api/hotels/detail']=()=>({status:'ready',environment:'production',sandbox:false,fetchedAt:iso(observed),sourceUrl:'https://docs.liteapi.travel/reference/get_data-hotel',hotel:{id:'hotel-one',name:'TEST ONLY Detail',coordinates:detailPoint,phone:'+33111111111'}});
 h.click('liveDetail');await settle();detailPoint=null;observed=START;h.click('liveDetail');await settle();h.click('liveCompareStay');assert.deepEqual(h.actions[0].point.coordinates,[3,47]);
 detailPoint=[3.5,47.5];h.click('liveDetail');await settle();h.click('liveCompareStay');assert.deepEqual(h.actions[1].point.coordinates,[3,47]);
 context.mock.timers.tick(200);const before=h.calls.length;h.click('liveCompareStay');assert.equal(h.actions[2].point,null);assert.equal(h.actions[2].phone,null);assert.equal(h.calls.length,before);assert.doesNotMatch(h.container.querySelector('[data-live-hotel-results]').html,/tel:\+33111111111/);
});


test('preparation readiness is notified after the existing area request releases busy state',async context=>{
 const states=[],h=harness(context,{onPreparationChange:planner=>states.push(planner.getPreparationContext())});await settle();
 assert.equal(states[0].busy,true);assert.equal(states.at(-1).busy,false);assert.equal(states.at(-1).areas.anchors.length,0);assert.equal(states.at(-1).areas.roadIdentity,liveHotelRoadContext(h.road,{now:START}).identity);assert.equal(h.calls.length,1);
});
test('stay publication can be fully preflighted without changing guest values or any collector',async context=>{
 const h=harness(context);await settle();const area=h.planner.getPreparationContext().areas,query={anchorToken:anchor().anchorToken,checkin:'2026-10-02',checkout:'2026-10-03',adults:2,children:[],rooms:1,guestNationality:'FR'},batch={areas:area,expiry:START+10000,observations:[{result:rates(),query}]};
 const before=h.quotes.length,calls=h.calls.length,prepare=h.planner.prepareStaySourceAcceptance(batch,{guestNationality:'FR',childAges:[]});
 assert.equal(typeof prepare,'function');assert.equal(h.quotes.length,before);assert.equal(h.container.querySelector('#live-nationality').value,'');assert.equal(h.calls.length,calls);
 batch.observations[0].result.hotels[0].name='MUTATED';prepare();assert.equal(h.quotes.length,before+1);assert.equal(h.container.querySelector('#live-nationality').value,'FR');assert.doesNotMatch(h.container.querySelector('[data-live-hotel-results]').html,/MUTATED/);assert.equal(h.calls.length,calls);
 const expired={...batch,expiry:START};assert.equal(h.planner.prepareStaySourceAcceptance(expired,{guestNationality:'DE',childAges:[]}),null);assert.equal(h.container.querySelector('#live-nationality').value,'FR');assert.equal(h.quotes.length,before+1);
});
