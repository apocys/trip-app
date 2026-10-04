import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';
import {emptyTripMeals} from '../public/trip-meals.mjs';
import {journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
import {createTripSourcePreparation} from '../public/trip-source-preparation-ui.mjs';
import {overnightJourneyContext} from '../public/overnight-journeys-ui.mjs';
import {liveHotelRoadContext} from '../public/live-planner.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createItineraryComparisonService} from '../server/itinerary-comparison.mjs';
import {captureItineraryPlan,itineraryComparisonRequest,itineraryComparisonResponseCurrent,itineraryPlanForApply} from '../public/itinerary-comparison-ui.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
import {validateHotelQuery,HOTEL_SOURCE,HOTEL_DETAILS_SOURCE} from '../server/hotels.mjs';
import {selectedItineraryFixture,SELECTED_ITINERARY_CLOCK as CLOCK} from './fixtures/selected-itinerary-fixture.mjs';

const decodeHtml=value=>value.replace(/&(?:amp|lt|gt|quot|#39);/g,entity=>({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"}[entity]));
const matches=(node,selector)=>selector==='button'?node.tag==='button':/^\[([^=\]]+)(?:="([^"]*)")?\]$/.test(selector)&&(()=>{const [,name,value]=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);return node.hasAttribute(name)&&(value===undefined||node.getAttribute(name)===value);})();
class Node {
 constructor(tag,attrs){this.tag=tag;this.attrs=attrs;this.value=attrs.value??'';this.checked=Object.hasOwn(attrs,'checked');this.open=Object.hasOwn(attrs,'open');this.disabled=Object.hasOwn(attrs,'disabled');this.isConnected=true;this.scrollTop=0;this.parentNode=null;this.children=[];}
 getAttribute(name){return this.attrs[name]??null;}
 hasAttribute(name){return Object.hasOwn(this.attrs,name);}
 removeAttribute(name){delete this.attrs[name];}
 closest(selector){return matches(this,selector)?this:this.parentNode?.closest(selector)??null;}
 querySelector(selector){for(const node of this.children){if(matches(node,selector))return node;const descendant=node.querySelector(selector);if(descendant)return descendant;}return null;}
 focus(){globalThis.document.activeElement=this;}
}
class Surface {
 constructor(){this.listeners=new Map();this.classList={add(){}};this.open=false;this.nodes=[];this.html='';}
 set innerHTML(value){
  for(const node of this.nodes)node.isConnected=false;this.html=value;this.nodes=[];const stack=[];
  for(const match of value.matchAll(/<(\/?)([a-z][a-z0-9-]*)\b([^>]*)>/g)){
   const [,closing,tag,raw]=match;if(closing){const index=stack.findLastIndex(node=>node.tag===tag);if(index>=0)stack.splice(index);continue;}
   const attrs={};for(const item of raw.matchAll(/([^\s=]+)(?:="([^"]*)")?/g))attrs[item[1]]=decodeHtml(item[2]??'');
   const node=new Node(tag,attrs);node.parentNode=stack.at(-1)??null;node.parentNode?.children.push(node);if(['input','button','a','div','li','small','article','span','select','option','details','summary','p','dl','dt','dd','section'].includes(tag))this.nodes.push(node);
   if(!['input','img','br','hr','meta','link','area','base','col','embed','param','source','track','wbr'].includes(tag)&&!raw.endsWith('/'))stack.push(node);
  }
  for(const node of this.nodes.filter(node=>node.tag==='select'))node.value=node.children.find(child=>child.tag==='option'&&child.hasAttribute('selected'))?.value??node.children.find(child=>child.tag==='option')?.value??'';
 }
 get innerHTML(){return this.html;}
 addEventListener(name,handler){this.listeners.set(name,handler);}
 removeEventListener(name){this.listeners.delete(name);}
 querySelectorAll(selector){return this.nodes.filter(node=>matches(node,selector));}
 querySelector(selector){if(selector==='.source-body')return this.nodes.find(node=>node.getAttribute('class')==='source-body')??null;const field=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);return field?this.nodes.find(node=>node.hasAttribute(field[1])&&(field[2]===undefined||node.getAttribute(field[1])===field[2]))??null:null;}
 replaceChildren(){this.innerHTML='';}
 showModal(){this.open=true;}
 close(){this.open=false;}
 submit(selector){return this.listeners.get('submit')({preventDefault(){},submitter:selector?this.querySelector(selector):null});}
 click(selector){const target=this.querySelector(selector);assert.ok(target,selector);const event={target,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}};this.listeners.get('click')(event);return event;}
}
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}
function harness(context,{hold=false,noTicket=false,missingNights=0,guidance=missingNights>0,overnight=false,partialHotels=false,onPublish=()=>true,onGenerate,onApplyDraft,onVenueDetails,withOperation=false}={}){
 const originalNow=Date.now,originals=new Map(['document','navigator','Element','CSS','setTimeout','clearTimeout'].map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)]));
 let clock=CLOCK,guard='TEST ONLY raw collector revision',timerSequence=0,sourceCalls=0,hotelCalls=0,holding=false,language='en';
 const timers=new Map(),requests=[],publications=[],reviews=[],held=deferred(),operationStarts=[],boundRequests=[];let operationDisposals=0;
 Object.defineProperty(globalThis,'document',{configurable:true,value:{activeElement:null}});Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}});Object.defineProperty(globalThis,'Element',{configurable:true,value:Node});
 Object.defineProperty(globalThis,'CSS',{configurable:true,value:{escape:value=>value}});
 Object.defineProperty(globalThis,'setTimeout',{configurable:true,value:(callback,delay)=>{const id=++timerSequence;timers.set(id,{callback,delay});return id;}});Object.defineProperty(globalThis,'clearTimeout',{configurable:true,value:id=>timers.delete(id)});Date.now=()=>clock;
 const fixture=selectedItineraryFixture({overnight}),current=structuredClone(fixture.current);current.snapshot.historical=false;current.energyDraft.joint=false;current.mode='roads-stays';
 if(missingNights){const road=current.snapshot.result.routes[0];road.durationSeconds=(missingNights+1)*4*3600;road.legs=road.legs.map(leg=>({...leg,durationSeconds:road.durationSeconds/road.legs.length}));}
 if(guidance){const road=current.snapshot.result.routes[0],points=[current.snapshot.origin.point??current.snapshot.origin,...current.snapshot.stops.map(stop=>stop.point),current.snapshot.destination];road.guidance={status:'ready',steps:road.legs.flatMap((leg,index)=>[{legIndex:index,stepIndex:0,...leg,geometry:{type:'LineString',coordinates:[points[index].coordinates,points[index+1].coordinates]},maneuver:{type:'depart'}},{legIndex:index,stepIndex:1,distanceMeters:0,durationSeconds:0,geometry:{type:'LineString',coordinates:[points[index+1].coordinates,points[index+1].coordinates]},maneuver:{type:'arrive'}}])};}
 current.journey={road:{quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId},context:{departureDate:current.settings.departureDate,party:structuredClone(current.settings.party),stops:structuredClone(current.snapshot.stops),schedule:structuredClone(current.schedule)}};
 const api=createLiveTripServices({env:{},now:()=>clock,hotels:{capabilities:()=>({configured:true}),query:async body=>{hotelCalls++;if(partialHotels&&hotelCalls===2)return {status:'disabled'};const normalized=validateHotelQuery(body,clock);return {...normalized,status:'ready',environment:'production',sandbox:false,sourceUrl:HOTEL_SOURCE,fetchedAt:new Date(clock).toISOString(),hotels:[{id:'hotel-'+normalized.checkin,name:'TEST ONLY Hotel',address:'TEST ONLY hotel street',phone:'+33123456789',coordinates:[2.4,48.1],sourceUrl:HOTEL_DETAILS_SOURCE,sandbox:false,offers:[{id:'hotel-offer',checkin:normalized.checkin,checkout:normalized.checkout,nights:normalized.nights,occupancies:structuredClone(normalized.occupancies),occupancyConfirmed:true,sandbox:false,price:{currency:'EUR',totalCents:10000,retailTotalCents:10000,publicPriceCents:10000,providerPublicSubtotalCents:10000,excludedTaxesAndFeesCents:0,taxesAndFees:[],basis:'whole-stay-all-requested-rooms',status:'complete-provider-quote',complete:true}}]}]};}}}),roadRequest={origin:current.snapshot.origin,destination:current.snapshot.destination,waypoints:current.snapshot.stops.map(stop=>stop.point)};
 current.snapshot.result=api.register(current.snapshot.result,roadRequest);current.sourceExpiry=current.snapshot.result.quoteExpiresAt;
 const input={current,areas:{roadIdentity:liveHotelRoadContext(current.snapshot,{now:CLOCK}).identity,expiry:CLOCK+900000,anchors:[]},sourceBusy:false,kind:'petrol',fuelGrade:'E10',chargingFilters:{connector:'any',minPowerKw:0},guestNationality:'',childAges:[],retainedEnergy:false,retainedRecords:[]};
 if(overnight){const stay=current.snapshot.stops.find(stop=>stop.kind==='stay');input.areas.anchors=[{kind:'overnight-anchor',day:1,anchorToken:'A'.repeat(32),checkin:stay.checkin,checkout:stay.checkout,anchorExpiresAt:new Date(CLOCK+900000).toISOString()}];}
 if(missingNights){input.areas.anchors=api.stops({quoteToken:current.snapshot.result.quoteToken,routeId:current.snapshot.selectedRouteId,maxDailyDrivingHours:4,departureDate:current.settings.departureDate}).anchors.filter(row=>row.kind==='overnight-anchor');input.guestNationality='FR';input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};}
 assert.equal(overnightJourneyContext(current,input.areas,{now:CLOCK}).reason,missingNights?'':overnight?'noNewNight':'noOvernight','the current registered road must reach real source preparation');
 const feed=async search=>{sourceCalls++;return {status:'ready',searchMode:'coordinates',coordinates:search.coordinates,radiusKm:10,reportedPricesOnly:true,sourceUrl:FUEL_SOURCE,fuel:'E10',fetchedAt:new Date(CLOCK).toISOString(),totalReportedMatches:1,truncated:false,stations:[{id:'test-fuel-'+sourceCalls,address:'10 TEST ONLY road',city:'Test city',fuel:'E10',sourceUrl:FUEL_SOURCE,observedAt:new Date(noTicket?CLOCK-86400001:CLOCK).toISOString(),fetchedAt:new Date(CLOCK).toISOString(),stockStatus:'unknown',priceMilliEurosPerLitre:1700,coordinates:{lon:search.coordinates[0],lat:search.coordinates[1]}}]};};
 const container=new Surface(),dialog=new Surface();
 const sourceRequest=async(path,body,{signal})=>{requests.push({path,body:structuredClone(body),signal});assert.ok(['/api/fuel-corridor','/api/hotels/search'].includes(path),'unexpected discovery '+path);const payload=path==='/api/hotels/search'?await api.hotelSearch(body):await api.fuelCorridor(body,{queryFuel:feed,signal});if(hold){holding=true;await held.promise;}return payload;};
 const ui=createTripSourcePreparation({container,dialog,getInput:()=>input,getGuard:()=>guard,getLanguage:()=>language,request:sourceRequest,beginOperation:withOperation?async(body,{signal})=>{operationStarts.push({body:structuredClone(body),signal});return {signal,throwIfStopped(){if(signal.aborted)throw new TypeError('cancelled');},request:(path,body,options)=>{boundRequests.push({path,signal:options.signal});return sourceRequest(path,body,options);},dispose(){operationDisposals++;}};}:null,onPrepared:(prepared,original)=>{publications.push({prepared:structuredClone(prepared),original:structuredClone(original)});return onPublish(prepared,input,value=>{clock=value;});},onReview:panel=>reviews.push(panel),onGenerate,onApplyDraft,onVenueDetails});
 context.after(()=>{ui.destroy();Date.now=originalNow;for(const [name,descriptor]of originals)if(descriptor)Object.defineProperty(globalThis,name,descriptor);else delete globalThis[name];});ui.open();
 return {ui,input,container,dialog,requests,publications,reviews,timers,held,operationStarts,boundRequests,get operationDisposals(){return operationDisposals;},get holding(){return holding;},get sourceCalls(){return sourceCalls;},get hotelCalls(){return hotelCalls;},setClock:value=>{clock=value;},setGuard:value=>{guard=value;},setLanguage:value=>{language=value;}};
}
async function awaitRequest(h){for(let i=0;i<100&&!h.holding;i++)await Promise.resolve();assert.equal(h.requests.length,1);assert.equal(h.sourceCalls,3,'real private corridor service must finish the sampled source pool');assert.equal(h.holding,true,'the validated private reply must remain held before publication');}

function refillInput(h){h.input.mealInput??={snapshot:h.input.current.snapshot,schedule:h.input.current.schedule,departureDate:h.input.current.settings.departureDate,mealPreferences:{...defaultMealPreferences(),lunch:{...defaultMealPreferences().lunch,mode:'skip'},dinner:{...defaultMealPreferences().dinner,mode:'skip'}},foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.dialog.click('[data-source-close]');delete h.input.current.mode;h.input.current.energyDraft.joint=true;h.input.current.energyDraft.mode='equal-inventory';for(const row of h.input.current.energyDraft.stops){row.offers=[];row.required=false;}const c=h.input.current;c.journey=journeyRequestFromDraft(c.snapshot,c.settings.vehicle.kind,c.snapshot.stops,c.energyDraft,{...c.settings,schedule:c.schedule,stops:c.snapshot.stops},{now:CLOCK});c.journey.energy.routeIds=[c.snapshot.selectedRouteId];h.ui.open();const toggle=h.dialog.querySelector('[data-source-field="fuelPlan"]');assert.ok(toggle);toggle.checked=true;h.dialog.listeners.get('change')({target:toggle});}
for(const language of ['en','fr'])test(`generation capacity retains editable refill declarations for explicit retry · ${language}`,async context=>{
 const generated=[],h=harness(context,{guidance:true,onGenerate:async prepared=>{generated.push(prepared);throw Object.assign(new TypeError('capacity'),{code:'PLANNER_CAPACITY'});}});refillInput(h);h.setLanguage(language);h.ui.render();
 const declared={'fuel-service':'5','fuel-break':'15','fuel-fee':'1.25','fuel-compatible':true};
 for(const [name,value]of Object.entries(declared)){const field=h.dialog.querySelector(`[data-source-field="${name}"]`);if(typeof value==='boolean')field.checked=value;else field.value=value;}
 const original=structuredClone(h.input.current);await h.dialog.submit('[data-source-generate]');
 assert.equal(h.dialog.open,true);assert.match(h.dialog.innerHTML,language==='en'?/Planning is busy/:/Planification occupée/);assert.doesNotMatch(h.dialog.innerHTML,/Sources expired|Sources expirées/);assert.deepEqual(h.input.current,original);
 for(const [name,value]of Object.entries(declared)){const field=h.dialog.querySelector(`[data-source-field="${name}"]`);assert.ok(field,`Editable declaration remains visible: ${name}`);assert.equal(typeof value==='boolean'?field.checked:field.value,value);}
 assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);assert.equal(generated.length,1);
 await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,2);assert.deepEqual(generated[1].fuelDeclaration,generated[0].fuelDeclaration);assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);
});
for(const language of ['en','fr'])test(`rate cooldown retains refill declarations and permits only deliberate retry · ${language}`,async context=>{
 const generated=[],h=harness(context,{guidance:true,onGenerate:async prepared=>{generated.push(prepared);throw Object.assign(new TypeError('rate-limit'),{code:'RATE_LIMITED',retryAfterSeconds:2});}});refillInput(h);h.setLanguage(language);h.ui.render();
 const declared={'fuel-service':'5','fuel-break':'15','fuel-fee':'1.25','fuel-compatible':true};
 for(const [name,value]of Object.entries(declared)){const field=h.dialog.querySelector(`[data-source-field="${name}"]`);if(typeof value==='boolean')field.checked=value;else field.value=value;}
 const original=structuredClone(h.input.current);await h.dialog.submit('[data-source-generate]');
 assert.match(h.dialog.innerHTML,language==='en'?/Too many searches/:/Trop de recherches/);assert.deepEqual(h.input.current,original);
 for(const [name,value]of Object.entries(declared)){const field=h.dialog.querySelector(`[data-source-field="${name}"]`);assert.ok(field);assert.equal(typeof value==='boolean'?field.checked:field.value,value);}
 assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);const requests=h.requests.length;
 await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,1);assert.equal(h.requests.length,requests,'cooldown must not dispatch another source search');
 const timer=[...h.timers.values()].find(row=>row.delay===2001);assert.ok(timer,'known cooldown has a bounded UI timer');h.setClock(CLOCK+2001);timer.callback();
 assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);assert.equal(generated.length,1,'elapsed cooldown must not retry automatically');
 await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,2);assert.deepEqual(generated[1].fuelDeclaration,generated[0].fuelDeclaration);
});
for(const [name,value]of [['fuel-service',''],['fuel-service','61'],['fuel-break','1441'],['fuel-fee','not a price'],['fuel-compatible',false]])test(`fresh Easy refill ${name} ${value} blocks source work`,async context=>{
 const generated=[],h=harness(context,{guidance:true,onGenerate:async(prepared)=>{generated.push(prepared);throw new TypeError('fuel-incomplete');}});refillInput(h);
 for(const [field,value]of Object.entries({'fuel-service':'10','fuel-break':'15','fuel-fee':'','fuel-compatible':true})){const node=h.dialog.querySelector(`[data-source-field="${field}"]`);if(typeof value==='boolean')node.checked=value;else node.value=value;}
 const field=h.dialog.querySelector(`[data-source-field="${name}"]`);if(typeof value==='boolean')field.checked=value;else field.value=value;await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(generated.length,0);assert.equal(h.dialog.querySelector(`[data-source-field="${name}"]`).getAttribute('aria-invalid'),'true');
});
test('fresh Easy refill declaration is explicit while ordinary source search stays unchanged',async context=>{
 const generated=[],h=harness(context,{guidance:true,onGenerate:async(prepared)=>{generated.push(prepared);throw new TypeError('fuel-incomplete');}});refillInput(h);
 for(const [field,value]of Object.entries({'fuel-service':'0','fuel-break':'0','fuel-fee':'','fuel-compatible':true})){const node=h.dialog.querySelector(`[data-source-field="${field}"]`);if(typeof value==='boolean')node.checked=value;else node.value=value;}
 await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,1);assert.deepEqual(generated[0].fuelDeclaration,{fuelGrade:'E10',compatible:true,serviceMinutes:0,breakMinutes:0,extraCost:''});assert.equal(generated[0].meals,null);assert.equal(h.requests.length,1);assert.equal(h.dialog.querySelector('[data-easy-draft]'),null);
 h.dialog.click('[data-source-close]');h.ui.open();assert.equal(h.dialog.querySelector('[data-source-field="fuelPlan"]').checked,false);await h.dialog.submit('[data-source-search]');assert.equal(Object.hasOwn(h.publications.at(-1).prepared,'fuelDeclaration'),false);
});

test('valid registered corridor prepares options without selecting or rewriting detailed trip declarations',async context=>{
 const h=harness(context),before=structuredClone(h.input);await h.dialog.submit();
 assert.equal(h.publications.length,1);assert.equal(h.publications[0].prepared.energy.status,'ready');assert.equal(h.publications[0].prepared.energy.candidateCount,3);assert.equal(h.publications[0].prepared.expiry,CLOCK+600000);assert.deepEqual(h.input,before);assert.deepEqual(h.publications[0].original,before);assert.equal(h.requests.length,1);assert.equal(h.sourceCalls,3);assert.match(h.dialog.innerHTML,/Options ready to review/);assert.equal(h.dialog.querySelector('[data-source-review="fuel"]').disabled,false);
 h.dialog.click('[data-source-review="fuel"]');assert.deepEqual(h.reviews,['fuel']);assert.equal(h.dialog.open,false);
});
test('completed ticket expiry blocks review at its exact deadline without running expiry timers',async context=>{
 const h=harness(context);await h.dialog.submit();assert.equal(h.publications.length,1);assert.ok(h.timers.size>0);h.setClock(CLOCK+600000);
 h.dialog.click('[data-source-review="inputs"]');assert.deepEqual(h.reviews,[]);assert.equal(h.dialog.open,true);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]').disabled,true);assert.equal(h.requests.length,1);
});
for(const [name,change]of [['trip input',h=>{h.input.current.settings.party.adults=3;}],['raw collector guard',h=>h.setGuard('TEST ONLY replacement raw collector')]])test(`${name} changed during a held request prevents publication`,async context=>{
 const h=harness(context,{hold:true}),pending=h.dialog.submit();await awaitRequest(h);change(h);const changed=structuredClone(h.input);h.held.resolve();await pending;
 assert.equal(h.publications.length,0);assert.deepEqual(h.input,changed);assert.deepEqual(h.reviews,[]);assert.equal(h.requests.length,1);assert.equal(h.dialog.open,true);assert.match(h.dialog.innerHTML,/Trip changed/);
});
test('cancel aborts held request and prevents any late publication or reopening',async context=>{
 const h=harness(context,{hold:true}),before=structuredClone(h.input),pending=h.dialog.submit();await awaitRequest(h);h.dialog.click('[data-source-close]');assert.equal(h.requests[0].signal.aborted,true);h.held.resolve();await pending;
 assert.equal(h.publications.length,0);assert.deepEqual(h.input,before);assert.equal(h.dialog.open,false);assert.deepEqual(h.reviews,[]);assert.equal(h.requests.length,1);
});
test('host preflight rejection never advertises a successful source batch',async context=>{
 const h=harness(context,{onPublish:()=>false}),before=structuredClone(h.input);await h.dialog.submit();assert.equal(h.publications.length,1);assert.deepEqual(h.input,before);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]'),null);assert.match(h.dialog.innerHTML,/Trip changed/);assert.deepEqual(h.reviews,[]);
});
test('deadline crossing during synchronous host publication cannot leave ready result cards',async context=>{
 const h=harness(context,{onPublish:(prepared,input,setClock)=>{setClock(prepared.expiry);return true;}});await h.dialog.submit();assert.equal(h.publications.length,1);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]'),null);assert.doesNotMatch(h.dialog.innerHTML,/Options ready to review|Milo is finding/);assert.match(h.dialog.innerHTML,/Sources expired/);assert.deepEqual(h.reviews,[]);
});
test('reported rows without price authority review read-only fuel discovery',async context=>{
 const h=harness(context,{noTicket:true});await h.dialog.submit();assert.equal(h.publications.length,1);assert.equal(h.publications[0].prepared.energy.status,'no-eligible-sources');assert.equal(h.publications[0].prepared.energy.results.stations.length,3);assert.match(h.dialog.innerHTML,/No current price ticket/);h.dialog.click('[data-source-review="fuel-discovery"]');assert.deepEqual(h.reviews,['fuel-discovery']);assert.equal(h.requests.length,1);
});
test('unsupported declared fuel cannot trigger a source batch even if its disabled control is altered',async context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');h.input.fuelGrade='GPLc';h.ui.open();
 assert.equal(h.dialog.querySelector('[data-source-field="energy"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="energy"]').checked,false);assert.match(h.dialog.innerHTML,/Source not supported/);
 h.dialog.querySelector('[data-source-field="energy"]').checked=true;await h.dialog.submit();assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.match(h.dialog.innerHTML,/Source not supported/);
});
test('lost previous energy choices stay explicit and never advertise kept current sources',context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');h.input.retainedEnergy=true;h.input.energyChoicesLost=true;h.ui.open();
 assert.equal(h.dialog.querySelector('[data-source-field="energy"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="energy"]').checked,false);assert.match(h.dialog.innerHTML,/Review previous energy choices/);assert.doesNotMatch(h.dialog.innerHTML,/Chosen stops kept|Your chosen energy stops stay/);assert.equal(h.requests.length,0);
});
test('closing expired sources restores an enabled route action when the original entry is disabled',context=>{
 const h=harness(context),fallback=new Node('button',{});globalThis.document.querySelector=()=>fallback;h.setClock(h.input.areas.expiry);h.ui.render();h.container.querySelector('[data-source-open]').disabled=true;h.dialog.click('[data-source-close]');assert.equal(globalThis.document.activeElement,fallback);assert.equal(h.dialog.open,false);
});

test('missing meal departure time opens actual timing review without any discovery request',context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');const current=h.input.current;h.input.mealInput={snapshot:current.snapshot,schedule:{...current.schedule,departureTime:null},departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();
 assert.equal(h.dialog.querySelector('[data-source-field="meals"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,false);assert.match(h.dialog.innerHTML,/Set departure timing/);h.dialog.click('[data-source-review="inputs"]');assert.deepEqual(h.reviews,['inputs']);assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);
});
test('skip preferences do not offer or infer an unnecessary restaurant search',context=>{
 const h=harness(context);h.dialog.click('[data-source-close]');const current=h.input.current,preferences=defaultMealPreferences();preferences.lunch.mode='skip';preferences.dinner.mode='skip';h.input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:preferences,foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();assert.equal(h.dialog.querySelector('[data-source-field="meals"]'),null);assert.equal(h.requests.length,0);
});

function easyBundle(captured,{meals=false,eligible=true,expiry=CLOCK+300000}={}){
 const plan=structuredClone(captured.current),stop=plan.snapshot.stops.find(stop=>stop.kind==='break');plan.id='TEST-ONLY-easy-1';plan.expiry=expiry;plan.snapshot.meals={version:1,meals:meals?[{stopId:stop.id,point:structuredClone(stop.point),intent:{meal:'lunch',localDate:'2026-10-04',start:'12:00',end:'14:00',timeZone:'Europe/Paris',minimumMinutes:30}}]:[]};
 return {plans:[plan],scope:plan.snapshot.stops.some(stop=>stop.kind==='stay')?'scheduled-trip-source-shortlist':'same-day-source-shortlist',expiry,assessment:{mode:'roads-stays',quoteExpiresAt:new Date(expiry).toISOString(),plans:[{candidateId:plan.id,planId:'TEST-ONLY-road-1',drivingSeconds:7200,distanceMeters:200000,mealsEligible:eligible,knownSubtotalCents:0,totalTripCostCents:null}]}};
}
test('explicit same-day generation accepts unchanged draft without supplier requests or automatic Apply',async context=>{
 const calls=[],applied=[],h=harness(context,{onGenerate:async(prepared,captured,options)=>{assert.equal(options.isCurrent(),true);calls.push({prepared,captured,options});return easyBundle(captured);},onApplyDraft:plan=>{applied.push(plan);return true;}});
 const original=structuredClone(h.input);
 const button=h.dialog.querySelector('[data-source-generate]');assert.ok(button);assert.equal(button.disabled,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;
 await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,1);assert.equal(calls.length,1);assert.equal(applied.length,0);assert.deepEqual(h.input,original);assert.match(h.dialog.innerHTML,/Shortest driving|Fuel and charging are not planned/);
 h.dialog.click('[data-easy-apply="TEST-ONLY-easy-1"]');assert.equal(applied.length,1);assert.equal(h.dialog.open,false);assert.equal(h.dialog.querySelector('[data-easy-review]'),null);
});
test('meal draft Apply needs its own explicit location and opening-hours acknowledgement',async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-1"]').disabled,true);h.dialog.click('[data-easy-apply="TEST-ONLY-easy-1"]');assert.equal(applied.length,0);
 assert.equal(h.dialog.querySelector('[data-easy-source]').getAttribute('href'),'https://example.com/meal');assert.equal(h.dialog.querySelector('[data-easy-call]').getAttribute('href'),'tel:+33123456789');const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-easy-1"]');assert.ok(ack);ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-1"]').disabled,false);h.dialog.click('[data-easy-apply="TEST-ONLY-easy-1"]');assert.equal(applied.length,1);
});
for(const [name,mutate]of [['close',h=>h.dialog.click('[data-source-close]')],['offline',()=>{globalThis.navigator.onLine=false;}],['trip changed',h=>{h.input.current.settings.party.adults=3;}],['raw source changed',h=>h.setGuard('different source')],['source expired',h=>h.setClock(CLOCK+900000)]])test(`held draft generation cannot publish or Apply after ${name}`,async context=>{
 const held=deferred(),applied=[],calls=[],h=harness(context,{onGenerate:async(_prepared,captured,options)=>{calls.push(options);options.onProgress({completed:1,total:3});await held.promise;return easyBundle(captured);},onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;const pending=h.dialog.submit('[data-source-generate]');for(let i=0;i<20&&!calls.length;i++)await Promise.resolve();assert.equal(calls.length,1);assert.match(h.dialog.innerHTML,/1\/3/);assert.equal(calls[0].isCurrent(),true);mutate(h);assert.equal(calls[0].isCurrent(),false);held.resolve();await pending;assert.equal(applied.length,0);assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.equal(h.requests.length,0);if(name==='close'){assert.equal(calls[0].signal.aborted,true);assert.equal(h.dialog.open,false);}
});
test('source publication is rebased before generation and later source changes still revoke drafts',async context=>{
 let h;const calls=[];h=harness(context,{onPublish:(_prepared,input)=>{input.retainedRecords=[{id:'TEST ONLY freshly delivered record'}];h.setGuard('post-publication guard');return true;},onGenerate:async(_prepared,captured,options)=>{assert.equal(options.isCurrent(),true);assert.deepEqual(captured.retainedRecords,h.input.retainedRecords);calls.push(captured);return easyBundle(captured);},onApplyDraft:()=>true});await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,1);assert.equal(calls.length,1);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,false);h.setGuard('later source edit');h.dialog.click('[data-easy-apply]');assert.equal(h.dialog.open,true);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
});
test('each candidate needs its own acknowledgement and changing a check preserves focus',async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured,{meals:true}),second=structuredClone(bundle.plans[0]);second.id='TEST-ONLY-easy-2';bundle.plans.push(second);bundle.assessment.plans.push({...bundle.assessment.plans[0],candidateId:second.id,planId:'TEST-ONLY-road-2',drivingSeconds:9000});return bundle;},onApplyDraft:plan=>{applied.push(plan.id);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-easy-1"]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(globalThis.document.activeElement.getAttribute('data-easy-review'),'TEST-ONLY-easy-1');assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-1"]').disabled,false);assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-easy-2"]').disabled,true);h.dialog.click('[data-easy-apply="TEST-ONLY-easy-2"]');assert.deepEqual(applied,[]);
});
test('draft acknowledgement and language redraw preserve review scroll but reopening starts at the top',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;h.dialog.querySelector('.source-body').scrollTop=90;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('.source-body').scrollTop,0,'new result stage starts at its top');
 h.dialog.querySelector('.source-body').scrollTop=482;const ack=h.dialog.querySelector('[data-easy-review]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('.source-body').scrollTop,482,'acknowledgement keeps the selected card visible');assert.equal(globalThis.document.activeElement.getAttribute('data-easy-review'),'TEST-ONLY-easy-1');
 h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Appliquer ce trajet/);assert.equal(h.dialog.querySelector('.source-body').scrollTop,482,'language redraw keeps the same review position');assert.equal(h.dialog.querySelector('[data-easy-review]').checked,true);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,false);
 h.dialog.click('[data-source-close]');h.ui.open();assert.equal(h.dialog.querySelector('.source-body').scrollTop,0);assert.equal(h.dialog.querySelector('[data-easy-review]'),null);
});
for(const reason of ['meal timing','exceeded budget'])test(`${reason} blocks Apply even after explicit review`,async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured,{meals:true,eligible:reason!=='meal timing'});if(reason==='exceeded budget')bundle.assessment.plans[0].budgetStatus='exceeded';return bundle;},onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');const ack=h.dialog.querySelector('[data-easy-review]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);h.dialog.click('[data-easy-apply]');assert.equal(applied.length,0);assert.equal(h.dialog.querySelector('[data-easy-recommended]'),null);
});
test('bundle expiry is checked on Apply without relying on timers',async context=>{
 const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:plan=>{applied.push(plan);return true;}});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');h.setClock(CLOCK+300000);h.dialog.click('[data-easy-apply]');assert.equal(applied.length,0);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);assert.equal(h.dialog.open,true);
});
test('refused Apply leaves reviewed choices open and does not report success',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:()=>false});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');h.dialog.click('[data-easy-apply]');assert.equal(h.dialog.open,true);assert.match(h.dialog.innerHTML,/Draft was not applied/);
});
test('missing meal timing blocks forged Easy submit before source work',async context=>{
 const calls=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{calls.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');const current=h.input.current;h.input.mealInput={snapshot:current.snapshot,schedule:{...current.schedule,departureTime:null},departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.equal(calls.length,0);
});
test('unchecking an unmet suggested meal blocks generation before any source query',async context=>{
 const calls=[],h=harness(context,{guidance:true,onGenerate:async(_prepared,captured)=>{calls.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');const current=h.input.current;current.schedule.departureTime='11:00';h.input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};h.ui.open();const meals=h.dialog.querySelector('[data-source-field="meals"]');assert.equal(meals.checked,true);meals.checked=false;h.dialog.listeners.get('change')({target:meals});assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.equal(calls.length,0);assert.match(h.dialog.innerHTML,/Include meals/);
});
test('fulfilled mandatory meal remains intact and generates without a restaurant lookup',async context=>{
 const calls=[],h=harness(context,{onGenerate:async(prepared,captured)=>{calls.push({prepared,captured});return easyBundle(captured,{meals:true});},onApplyDraft:()=>true});h.dialog.click('[data-source-close]');const current=h.input.current,preferences=defaultMealPreferences();preferences.minimumMinutes=15;current.schedule.departureTime='11:00';current.snapshot.meals={version:1,meals:[{stopId:current.snapshot.stops[0].id,point:structuredClone(current.snapshot.stops[0].point),intent:{meal:'lunch',localDate:current.settings.departureDate,timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:15}}]};h.input.mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:preferences,foodPreferences:[],meals:current.snapshot.meals,radiusMeters:1000};const original=structuredClone(h.input);h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(calls.length,1);assert.equal(calls[0].prepared.meals,null);assert.deepEqual(calls[0].captured.current.snapshot.meals,original.current.snapshot.meals);assert.deepEqual(h.input,original);assert.equal(h.requests.length,0);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
});
test('advanced mode does not expose Easy generation',context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');h.input.current.mode='energy-timing';h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]'),null);assert.equal(h.requests.length,0);
});
test('chosen scheduled stay permits Easy generation and preserves reservation and contacts on Apply',async context=>{
 const applied=[],h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:plan=>{applied.push(plan);return true;}}),original=structuredClone(h.input.current.snapshot.stops);assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);assert.equal(h.dialog.querySelector('[data-source-field="stays"]').checked,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.ok(h.dialog.querySelector('[data-easy-stay]'));assert.match(h.dialog.innerHTML,/2026-10-03.*2026-10-04/);assert.match(h.dialog.innerHTML,/2026-10-04.*08:00/);assert.equal(h.dialog.querySelector('[data-easy-source]').getAttribute('href'),'https://example.com/hotel');assert.equal(h.dialog.querySelector('[data-easy-call]').getAttribute('href'),'tel:+33111111111');h.dialog.click('[data-easy-apply]');assert.equal(applied.length,1);assert.deepEqual(applied[0].snapshot.stops,original);assert.deepEqual(h.input.current.snapshot.stops,original);assert.equal(applied[0].snapshot.stops[0].reservation,'confirmed');
});
test('chosen stay with no remaining source anchors still permits complete scheduled drafts',async context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');h.input.areas.anchors=[];h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.ok(h.dialog.querySelector('[data-easy-draft]'));assert.equal(h.requests.length,0);
});
test('Easy stay and meal reviews use their retained points without Google matching or supplier calls',async context=>{
 let generated;const h=harness(context,{missingNights:1,onGenerate:async(prepared,captured)=>{const bundle=freshHotelBundle(prepared,captured);bundle.plans[0].snapshot.meals=easyBundle(captured,{meals:true}).plans[0].snapshot.meals;generated=bundle;return bundle;},onApplyDraft:()=>true});
 setNightClocks(h);await h.dialog.submit('[data-source-generate]');const original=structuredClone(h.input),requests=h.requests.length;
 for(const [language,label]of [['en','Google Maps reviews'],['fr','Avis Google Maps']]){
  h.setLanguage(language);h.ui.render();const links=h.dialog.nodes.filter(node=>node.hasAttribute('data-easy-reviews'));
  assert.equal(links.length,2,'both retained stay and meal must offer reviews');
  const plan=generated.plans[0],stops=plan.snapshot.stops.filter(stop=>stop.kind==='stay'||plan.snapshot.meals.meals.some(meal=>meal.stopId===stop.id));
  for(const [index,link]of links.entries()){const url=new URL(link.getAttribute('href').replaceAll('&amp;','&'));assert.equal(url.searchParams.get('query'),stops[index].point.label+', '+stops[index].point.coordinates.slice().reverse().join(','));assert.equal(url.origin,'https://www.google.com');assert.equal(url.pathname,'/maps/search/');assert.equal(url.searchParams.get('api'),'1');assert.equal(link.getAttribute('target'),'_blank');assert.equal(link.getAttribute('rel'),'noopener noreferrer');}
  assert.match(h.dialog.innerHTML,new RegExp(label));assert.equal(h.dialog.querySelector('[data-google-venue]'),null,'no invented source-to-Google match');assert.equal(h.requests.length,requests);assert.deepEqual(h.input,original);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
 }
});
for(const [name,change]of [['missing overnight departure',h=>{h.input.current.schedule.stops[0].nextDepartureLocal=null;}],['checkout conflict',h=>{h.input.current.schedule.stops[0].nextDepartureLocal='2026-10-05T08:00';}],['unknown break duration',h=>{h.input.current.schedule.stops[1].breakMinutes=null;}],['unknown departure',h=>{h.input.current.schedule.departureTime=null;}]])test(`${name} withholds Easy before providers even without meal preferences`,async context=>{
 const generated=[],h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>{generated.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');change(h);h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,0);assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);h.dialog.click('[data-source-review="inputs"]');assert.deepEqual(h.reviews,['inputs']);assert.equal(h.dialog.open,false);
});
for(const [departureDate,checkout]of [['2026-03-28','2026-03-29'],['2026-10-24','2026-10-25']])test('invalid or ambiguous DST stay departure cannot consume source calls',async context=>{
 const calls=[],h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>{calls.push(captured);return easyBundle(captured);}});h.dialog.click('[data-source-close]');const value=h.input.current,stay=value.snapshot.stops[0];value.settings.departureDate=departureDate;value.journey.context.departureDate=departureDate;stay.checkin=departureDate;stay.checkout=checkout;value.schedule.stops[0].nextDepartureLocal=checkout+'T02:30';h.input.areas.anchors=[];h.input.areas.roadIdentity=liveHotelRoadContext(value.snapshot,{now:CLOCK}).identity;h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(calls.length,0);assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);
});
test('more than two retained stays keeps Easy outside its bounded scope',context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');const stay=h.input.current.snapshot.stops[0];h.input.current.snapshot.stops.push({...structuredClone(stay),id:'TEST ONLY second stay'},{...structuredClone(stay),id:'TEST ONLY third stay'});h.input.areas.anchors=[];h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]'),null);assert.equal(h.requests.length,0);
});
test('uncovered source night keeps manual hotel preparation while Easy requires explicit inputs',context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured)});h.dialog.click('[data-source-close]');h.input.areas.anchors=[{kind:'overnight-anchor',day:1,anchorToken:'A'.repeat(32),checkin:'2026-10-03',checkout:'2026-10-04',anchorExpiresAt:new Date(CLOCK+900000).toISOString()}];h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="stays"]').checked,true);assert.ok(h.dialog.querySelector('[data-source-search]'));assert.equal(h.requests.length,0);
});
test('scheduled meal draft shows its dated intent and scoped EN/FR labels',async context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.match(h.dialog.innerHTML,/Scheduled trip drafts/);assert.match(h.dialog.innerHTML,/Lunch.*2026-10-04.*12:00.*14:00.*Europe\/Paris/);assert.ok(h.dialog.querySelector('[data-easy-meal-window]'));assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Trajets avec séjours prévus/);assert.match(h.dialog.innerHTML,/Déjeuner/);assert.match(h.dialog.innerHTML,/Départ suivant/);
});
for(const [name,quote,foreign,expected]of [['ready',{status:'ready',priceCents:10000,currency:'EUR'},false,'€100.00'],['unknown',{status:'unknown',priceCents:10000,currency:'EUR'},false,'Price unconfirmed'],['foreign candidate',{status:'ready',priceCents:10000,currency:'EUR'},true,'Price unconfirmed']])test(`stay price uses only its matching assessment ${name} evidence`,async context=>{
 const h=harness(context,{overnight:true,onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured),plan=bundle.plans[0];bundle.assessment.candidateContexts=[{candidateId:foreign?'OTHER-CANDIDATE':plan.id,stayQuotes:[{stopId:plan.snapshot.stops.find(stop=>stop.kind==='stay').id,...quote}]}];return bundle;},onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.ok(h.dialog.querySelector('[data-easy-stay-price]'));assert.ok(h.dialog.innerHTML.includes(expected));assert.match(h.dialog.innerHTML,/Hotel quote/);assert.match(h.dialog.innerHTML,/Full trip cost and budget remain unverified/);if(name!=='ready')assert.equal(h.dialog.innerHTML.includes('€100.00'),false);h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Séjour estimé/);
});
for(const [overnight,scope]of [[true,'same-day-source-shortlist'],[false,'scheduled-trip-source-shortlist']])test('bundle scope must match whether the captured trip has scheduled stays',async context=>{
 const h=harness(context,{overnight,onGenerate:async(_prepared,captured)=>({...easyBundle(captured),scope}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.equal(h.dialog.open,true);
});
for(const mutate of [bundle=>{bundle.scope='full-trip';},bundle=>{bundle.plans.push(bundle.plans[0]);},bundle=>{bundle.assessment.plans[0].candidateId='forged';},bundle=>{bundle.expiry=CLOCK;}])test('invalid or unmatched bundle cannot render an applicable draft',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured);mutate(bundle);return bundle;},onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.equal(h.dialog.open,true);
});

function setNightClocks(h,value='08:00'){
 for(const anchor of h.input.areas.anchors){const field=h.dialog.querySelector('[data-source-field="night-'+anchor.anchorToken+'"]');assert.ok(field);assert.equal(field.value,'');field.value=value;h.dialog.listeners.get('change')({target:field});}
 h.dialog.querySelector('[data-source-field="energy"]').checked=false;
}
function freshHotelBundle(prepared,captured){
 const bundle=easyBundle(captured);bundle.scope='fresh-hotel-source-shortlist';
 const plan=bundle.plans[0];for(const row of prepared.stays.nights){if(!row.choices.length)continue;const stop={...structuredClone(row.choices[0]),id:'TEST ONLY drafted '+row.anchor.day,kind:'stay',reservation:'none',checkin:row.anchor.checkin,checkout:row.anchor.checkout};plan.snapshot.stops.push(stop);plan.schedule.stops.push({stopId:stop.id,breakMinutes:null,nextDepartureLocal:stop.checkout+'T'+prepared.nightDepartures.find(value=>value.anchorToken===row.anchor.anchorToken).nextDepartureTime});}
 return bundle;
}
for(const missingNights of [1,2])test('fresh hotel '+missingNights+' nights require explicit clocks and defer original meal searches',async context=>{
 const generated=[],applied=[],h=harness(context,{missingNights,onGenerate:async(prepared,captured)=>{generated.push({prepared,captured});return freshHotelBundle(prepared,captured);},onApplyDraft:plan=>{applied.push(plan);return true;}}),before=structuredClone(h.input);
 assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').disabled,false);
 await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);setNightClocks(h);assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);
 await h.dialog.submit('[data-source-generate]');assert.equal(h.hotelCalls,missingNights);assert.equal(h.requests.length,missingNights);assert.equal(generated.length,1);assert.equal(generated[0].prepared.meals,null);assert.deepEqual(generated[0].prepared.nightDepartures,h.input.areas.anchors.map(anchor=>({anchorToken:anchor.anchorToken,nextDepartureTime:'08:00'})));assert.deepEqual(h.input,before);assert.equal(applied.length,0);assert.ok(h.dialog.querySelector('[data-easy-stay]'));assert.ok(h.dialog.querySelector('[data-easy-review]'));assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
 const review=h.dialog.querySelector('[data-easy-review]');review.checked=true;h.dialog.listeners.get('change')({target:review});assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,false);h.dialog.click('[data-easy-apply]');assert.equal(applied.length,1);
});
for(const choice of ['stays','meals'])test('fresh hotel '+choice+' inclusion is required before any supplier',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async(prepared,captured)=>freshHotelBundle(prepared,captured)});setNightClocks(h);const field=h.dialog.querySelector('[data-source-field="'+choice+'"]');field.checked=false;h.dialog.listeners.get('change')({target:field});assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);
});
test('ordinary hotel Find options does not require Easy next departure clocks or meal input',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async()=>{throw new Error('should not generate');}});h.dialog.click('[data-source-close]');delete h.input.mealInput;h.ui.open();h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-search]');assert.equal(h.hotelCalls,1);assert.equal(h.publications.length,1);assert.equal(Object.hasOwn(h.publications[0].prepared,'nightDepartures'),false);assert.equal(h.dialog.querySelector('[data-easy-draft]'),null);
});
test('fresh hotel Generate with missing meal input cannot query hotels',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async(prepared,captured)=>freshHotelBundle(prepared,captured)});h.dialog.click('[data-source-close]');delete h.input.mealInput;h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);
});
test('editing a fresh hotel clock during its held supplier call discards all work',async context=>{
 const generated=[],h=harness(context,{missingNights:1,hold:true,onGenerate:async(prepared,captured)=>{generated.push(prepared);return freshHotelBundle(prepared,captured);}});setNightClocks(h);const pending=h.dialog.submit('[data-source-generate]');for(let i=0;i<100&&!h.holding;i++)await Promise.resolve();assert.equal(h.holding,true);const field=h.dialog.querySelector('[data-source-field="night-'+h.input.areas.anchors[0].anchorToken+'"]');assert.ok(field);field.value='09:00';h.dialog.listeners.get('input')({target:field});h.held.resolve();await pending;assert.equal(h.publications.length,0);assert.equal(generated.length,0);assert.match(h.dialog.innerHTML,/Trip changed/);
});
test('fresh hotel partial coverage remains explicit and cannot select or Apply automatically',async context=>{
 const generated=[],h=harness(context,{missingNights:2,partialHotels:true,onGenerate:async prepared=>{generated.push(prepared);throw new TypeError('meal-policy');}});setNightClocks(h);await h.dialog.submit('[data-source-generate]');assert.equal(h.hotelCalls,2);assert.equal(generated.length,1);assert.equal(generated[0].stays.status,'incomplete');assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.match(h.dialog.innerHTML,/different meal windows/);h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/créneaux repas différents/);
});
for(const [name,mutate]of [['original departure',h=>{h.input.current.schedule.departureTime=null;}],['original break',h=>{h.input.current.schedule.stops[0].breakMinutes=null;}],['invalid meal preferences',h=>{h.input.mealInput.mealPreferences.minimumMinutes=0;}],['detached meal timetable',h=>{h.input.mealInput.schedule={...h.input.current.schedule,departureTime:'11:00'};}],['invalid radius',h=>{h.input.mealInput.radiusMeters=999;}]])test('fresh hotel '+name+' blocks supplier work',async context=>{
 const generated=[],h=harness(context,{missingNights:1,onGenerate:async prepared=>{generated.push(prepared);return null;}});h.dialog.click('[data-source-close]');mutate(h);h.ui.open();assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);assert.equal(generated.length,0);
});
for(const [departureDate,checkout]of [['2026-03-28','2026-03-29'],['2026-10-24','2026-10-25']])test('fresh hotel ambiguous or invalid DST departure cannot trigger suppliers',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async()=>null});h.dialog.click('[data-source-close]');h.input.current.settings.departureDate=departureDate;h.input.current.journey.context.departureDate=departureDate;h.input.areas.anchors[0].checkin=departureDate;h.input.areas.anchors[0].checkout=checkout;h.input.mealInput.departureDate=departureDate;h.ui.open();setNightClocks(h,'02:30');assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(globalThis.document.activeElement.getAttribute('data-source-field'),'night-'+h.input.areas.anchors[0].anchorToken);assert.match(h.dialog.innerHTML,/Set each next departure time/);
});
test('packed and skipped fresh hotel meals need no original meal query but still require hotel acknowledgement',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async(prepared,captured)=>freshHotelBundle(prepared,captured),onApplyDraft:()=>true});h.dialog.click('[data-source-close]');h.input.mealInput.mealPreferences.lunch.mode='packed';h.input.mealInput.mealPreferences.dinner.mode='skip';h.ui.open();assert.equal(h.dialog.querySelector('[data-source-field="meals"]'),null);setNightClocks(h);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,1);assert.equal(h.publications[0].prepared.meals,null);assert.ok(h.dialog.querySelector('[data-easy-review]'));assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
});
test('raw disabled clock edits without DOM events are still rejected at supplier await boundary',async context=>{
 const h=harness(context,{missingNights:1,hold:true,onGenerate:async(prepared,captured)=>freshHotelBundle(prepared,captured)});setNightClocks(h);const pending=h.dialog.submit('[data-source-generate]');for(let i=0;i<100&&!h.holding;i++)await Promise.resolve();assert.equal(h.holding,true);h.dialog.querySelector('[data-source-field="night-'+h.input.areas.anchors[0].anchorToken+'"]').value='09:00';h.held.resolve();await pending;assert.equal(h.publications.length,0);assert.equal(h.dialog.querySelector('[data-easy-draft]'),null);assert.match(h.dialog.innerHTML,/Trip changed/);
});
test('next departure edits during detached generation revoke already published sources and discard drafts',async context=>{
 const held=deferred(),calls=[],h=harness(context,{missingNights:1,onGenerate:async(prepared,captured,options)=>{calls.push(options);await held.promise;return freshHotelBundle(prepared,captured);}});setNightClocks(h);const pending=h.dialog.submit('[data-source-generate]');for(let i=0;i<100&&!calls.length;i++)await Promise.resolve();assert.equal(calls.length,1);assert.equal(h.publications.length,1);const field=h.dialog.querySelector('[data-source-field="night-'+h.input.areas.anchors[0].anchorToken+'"]');assert.ok(field);field.value='09:00';h.dialog.listeners.get('input')({target:field});assert.equal(calls[0].isCurrent(),false);assert.equal(calls[0].signal.aborted,true);held.resolve();await pending;assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.match(h.dialog.innerHTML,/Trip changed/);
});
test('fresh hotel bundle cannot claim the existing scheduled-stay or same-day scope',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async(prepared,captured)=>({...freshHotelBundle(prepared,captured),scope:'scheduled-trip-source-shortlist'}),onApplyDraft:()=>true});setNightClocks(h);await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('[data-easy-draft]'),null);assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);
});
test('fresh hotel meal dates, stay contacts and explicit departures survive EN/FR review',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async(prepared,captured)=>{const bundle=freshHotelBundle(prepared,captured),meal=easyBundle(captured,{meals:true}).plans[0].snapshot.meals;bundle.plans[0].snapshot.meals=meal;return bundle;},onApplyDraft:()=>true});setNightClocks(h);await h.dialog.submit('[data-source-generate]');assert.match(h.dialog.innerHTML,/Trips with new stays/);assert.ok(h.dialog.querySelector('[data-easy-meal-window]'));assert.match(h.dialog.innerHTML,/2026-10-04.*08:00/);assert.ok(h.dialog.querySelector('[data-easy-source]'));assert.ok(h.dialog.querySelector('[data-easy-call]'));assert.match(h.dialog.innerHTML,/18 dated meal searches/);assert.match(h.dialog.innerHTML,/aria-label="Up to 2 stay searches, 1 energy corridor, 18 dated meal corridors/);h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Trajets avec nouveaux séjours/);assert.match(h.dialog.innerHTML,/Déjeuner.*2026-10-04/);assert.match(h.dialog.innerHTML,/18 recherches de repas datées/);assert.match(h.dialog.innerHTML,/aria-label="Au plus 2 recherches de séjour, 1 corridor d’énergie, 18 corridors repas datés/);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);
});

for(const [name,patch]of [['missing departure',h=>{h.input.current.schedule.departureTime=null;}],['missing provider guidance',()=>{}]])test('manual fresh hotel search with '+name+' keeps unsupported meals off and prepares only selected hotels and fuel',async context=>{
 const h=harness(context,{missingNights:1,guidance:name!=='missing provider guidance',onGenerate:async()=>{throw new Error('manual source search must not generate');}});h.dialog.click('[data-source-close]');patch(h);h.ui.open();const meals=h.dialog.querySelector('[data-source-field="meals"]');assert.ok(meals);assert.equal(meals.checked,false);assert.equal(meals.disabled,true);assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-search]');assert.equal(h.hotelCalls,1);assert.equal(h.sourceCalls,3);assert.deepEqual(h.requests.map(row=>row.path),['/api/hotels/search','/api/fuel-corridor']);assert.equal(h.publications.length,1);assert.equal(h.publications[0].prepared.meals,null);assert.equal(Object.hasOwn(h.publications[0].prepared,'nightDepartures'),false);
});
test('manual Find options does not query future meals when timed original road has no current meal window',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async()=>{throw new Error('manual source search must not generate');}});h.dialog.click('[data-source-close]');h.input.current.schedule.departureTime='23:00';h.ui.open();assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,true);assert.equal(h.dialog.querySelector('[data-source-field="meals"]').disabled,false);await h.dialog.submit('[data-source-search]');assert.equal(h.hotelCalls,1);assert.equal(h.sourceCalls,3);assert.deepEqual(h.requests.map(row=>row.path),['/api/hotels/search','/api/fuel-corridor']);assert.equal(h.publications.length,1);assert.equal(h.publications[0].prepared.meals,null);
});
test('forged unsupported manual meal selection with malformed preferences blocks all supplier work',async context=>{
 const h=harness(context,{missingNights:1,onGenerate:async()=>null});h.dialog.click('[data-source-close]');h.input.mealInput.mealPreferences.minimumMinutes=0;h.ui.open();const meal=h.dialog.querySelector('[data-source-field="meals"]');assert.equal(meal.disabled,true);assert.equal(meal.checked,false);meal.checked=true;await h.dialog.submit('[data-source-search]');assert.equal(h.requests.length,0);assert.equal(h.publications.length,0);
});
test('future-only meal inclusion cannot enable ordinary Find options without a current source query',context=>{
 const h=harness(context,{missingNights:1,onGenerate:async()=>null});h.dialog.click('[data-source-close]');h.input.current.schedule.departureTime='23:00';h.ui.open();assert.equal(h.dialog.querySelector('[data-source-field="meals"]').checked,true);for(const choice of ['stays','energy']){const node=h.dialog.querySelector('[data-source-field="'+choice+'"]');node.checked=false;h.dialog.listeners.get('change')({target:node});}assert.equal(h.dialog.querySelector('[data-source-search]').disabled,true);assert.equal(h.requests.length,0);
});

test('fresh refill requires future meal consent even when the original road misses lunch',async context=>{
 const generated=[],h=harness(context,{guidance:true,onGenerate:async prepared=>{generated.push(prepared);throw new TypeError('fuel-incomplete');}});
 h.input.current.schedule.departureTime='08:00';
 h.input.mealInput={snapshot:h.input.current.snapshot,schedule:h.input.current.schedule,departureDate:h.input.current.settings.departureDate,mealPreferences:defaultMealPreferences(),foodPreferences:[],meals:emptyTripMeals(),radiusMeters:1000};
 refillInput(h);
 for(const [name,value]of Object.entries({'fuel-service':'60','fuel-break':'120','fuel-compatible':true})){const n=h.dialog.querySelector(`[data-source-field="${name}"]`);if(typeof value==='boolean')n.checked=value;else n.value=value;h.dialog.listeners.get('input')({target:n});}
 const meals=h.dialog.querySelector('[data-source-field="meals"]');assert.ok(meals);assert.equal(meals.disabled,false,'a future fuel-road window needs explicit inclusion');assert.equal(meals.checked,false,'opting into fuel must not silently grant meal consent');
 assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,true);await h.dialog.submit('[data-source-generate]');assert.equal(h.requests.length,0);assert.equal(generated.length,0);
 const included=h.dialog.querySelector('[data-source-field="meals"]');included.checked=true;h.dialog.listeners.get('change')({target:included});assert.equal(h.dialog.querySelector('[data-source-generate]').disabled,false);await h.dialog.submit('[data-source-generate]');assert.equal(generated.length,1);assert.equal(generated[0].meals,null,'meal discovery is deferred until the refill road exists');
});

for(const language of ['en','fr'])for(const phase of ['source','generation'])test(`single loading feedback lives with actions during held ${phase} ${language}`,async context=>{
 const held=deferred();let generating=false;const h=harness(context,{hold:phase==='source',onGenerate:async(_prepared,captured)=>{generating=true;await held.promise;return easyBundle(captured);}});h.setLanguage(language);h.ui.render();
 if(phase==='generation')h.dialog.querySelector('[data-source-field="energy"]').checked=false;
 const pending=h.dialog.submit(phase==='generation'?'[data-source-generate]':'[data-source-search]');
 if(phase==='source')await awaitRequest(h);else{for(let i=0;i<100&&!generating;i++)await Promise.resolve();assert.equal(generating,true);}
 const html=h.dialog.innerHTML;assert.equal((html.match(/class="source-loading"/g)??[]).length,1);assert.equal((html.match(/<img data-milo/g)??[]).length,1);assert.equal((html.match(/<progress /g)??[]).length,1);assert.ok(html.indexOf('class="source-loading"')>html.indexOf('<footer class="source-footer"'),'loading feedback must be in the action footer');assert.equal((html.match(/role="status"/g)??[]).length,1,'busy feedback has one live status');assert.ok(h.dialog.querySelector('[data-source-close]'));
 const body=h.dialog.querySelector('.source-body');body.scrollTop=157;h.ui.render();assert.equal(h.dialog.querySelector('.source-body').scrollTop,157);
 if(phase==='source')h.held.resolve();else held.resolve();await pending;assert.equal((h.dialog.innerHTML.match(/class="source-loading"/g)??[]).length,0);
});

const stageLabels={en:{starting:'Starting search…',stays:'Finding stays…',energy:'Checking energy stops…',meals:'Finding meal stops…',route:'Checking roads…',comparison:'Comparing drafts…'},fr:{starting:'Recherche en cours…',stays:'Recherche des séjours…',energy:'Vérification des arrêts énergie…',meals:'Recherche des pauses repas…',route:'Vérification des routes…',comparison:'Comparaison des trajets…'}};
function assertOperationStage(h,language,stage){
 const html=h.dialog.innerHTML;assert.ok(h.dialog.querySelector(`[data-source-stage="${stage}"]`),`actual ${stage} stage must be rendered`);assert.ok(html.includes(stageLabels[language][stage]),'stage has visible translated text');
 assert.equal((html.match(/class="source-loading"/g)??[]).length,1);assert.equal((html.match(/<img data-milo/g)??[]).length,1);assert.equal((html.match(/<progress /g)??[]).length,1);assert.equal((html.match(/role="status"/g)??[]).length,1);
 assert.match(html,language==='en'?/data-source-close>Cancel<\/button>/:/data-source-close>Annuler<\/button>/);assert.equal(h.dialog.querySelector('[data-source-close]').disabled,false);
}
for(const language of ['en','fr'])test(`operation-bound loading stages stay translated and cancellable without resetting scroll · ${language}`,async context=>{
 const held=deferred();let generationOptions;const h=harness(context,{hold:true,withOperation:true,onGenerate:async(_prepared,captured,options)=>{generationOptions=options;await held.promise;return easyBundle(captured);}});h.setLanguage(language);h.ui.render();const before=structuredClone(h.input),pending=h.dialog.submit('[data-source-generate]');
 try{
  assert.equal(h.operationStarts.length,1);assertOperationStage(h,language,'starting');await awaitRequest(h);assertOperationStage(h,language,'energy');assert.equal(h.boundRequests.length,1);assert.equal(h.boundRequests[0].signal,h.operationStarts[0].signal);
  h.held.resolve();for(let i=0;i<100&&!generationOptions;i++)await Promise.resolve();assert.ok(generationOptions,'source publication reaches generation with operation callbacks');assert.equal(typeof generationOptions.request,'function');assert.equal(generationOptions.signal,h.operationStarts[0].signal);
  h.dialog.querySelector('.source-body').scrollTop=157;
  for(const stage of ['stays','energy','meals','route','comparison']){generationOptions.onStage(stage);assertOperationStage(h,language,stage);assert.equal(h.dialog.querySelector('.source-body').scrollTop,157,'workflow phase must not change render/scroll identity');}
  generationOptions.onProgress({completed:2,total:3});assert.ok(h.dialog.innerHTML.includes(language==='en'?'Candidate checks':'Vérifications des options'));assert.match(h.dialog.innerHTML,/2\/3/);assert.doesNotMatch(h.dialog.innerHTML,/\d+%/);
  h.dialog.click('[data-source-close]');assert.equal(generationOptions.signal.aborted,true);assert.equal(h.dialog.open,false);assert.deepEqual(h.input,before);
 }finally{h.held.resolve();held.resolve();await pending;}
 assert.equal(h.operationDisposals,1);assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);
});
for(const language of ['en','fr'])test(`operation-bound hotel discovery identifies held stays and cancels safely · ${language}`,async context=>{
 const h=harness(context,{missingNights:1,hold:true,withOperation:true});h.setLanguage(language);h.ui.render();const before=structuredClone(h.input),pending=h.dialog.submit('[data-source-search]');
 try{for(let i=0;i<100&&!h.holding;i++)await Promise.resolve();assert.equal(h.holding,true);assert.equal(h.requests[0].path,'/api/hotels/search');assertOperationStage(h,language,'stays');h.dialog.click('[data-source-close]');assert.equal(h.operationStarts[0].signal.aborted,true);assert.deepEqual(h.input,before);}finally{h.held.resolve();await pending;}
 assert.equal(h.publications.length,0);assert.equal(h.operationDisposals,1);assert.equal(h.dialog.open,false);
});

// Genuine private comparison responses remain separate when one road has a meal
// requirement and the other does not. No provider or native device is involved.
function groupedJointInput(h){
 refillInput(h);h.dialog.click('[data-source-close]');
 const current=h.input.current;current.schedule.departureTime='11:00';current.schedule.stops.find(row=>row.stopId==='meal-break').breakMinutes=30;
 current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:CLOCK});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];
 h.ui.open();h.dialog.querySelector('[data-source-field="energy"]').checked=false;
}
async function groupedJointBundle(captured,{bothMeals=false,multipleOptions=false}={}){
 const plans=[bothMeals,true].map((meals,index)=>{
  const current=structuredClone(captured.current),stop=current.snapshot.stops.find(row=>row.id==='meal-break');
  if(multipleOptions&&index===0){current.energyDraft.stops.find(row=>row.id===stop.id).offers=[{id:'fast',quantity:'1',from:'',duration:'0',price:'1',sourceMode:'manual'},{id:'selected',quantity:'2',from:'',duration:'10',price:'2',sourceMode:'manual'}];current.journey=journeyRequestFromDraft(current.snapshot,'petrol',current.snapshot.stops,current.energyDraft,{...current.settings,schedule:current.schedule,stops:current.snapshot.stops},{now:CLOCK});current.journey.energy.routeIds=[current.snapshot.selectedRouteId];}
  current.snapshot.meals={version:1,meals:meals?[{stopId:stop.id,point:structuredClone(stop.point),intent:{meal:'lunch',localDate:'2026-10-03',start:index===0&&bothMeals?'11:30':'12:00',end:'14:00',timeZone:'Europe/Paris',minimumMinutes:30}}]:[]};
  current.journey.context.meals=structuredClone(current.snapshot.meals);
  return captureItineraryPlan(current,{},[],{id:'TEST-ONLY-grouped-'+index,now:CLOCK});
 });
 const service=createItineraryComparisonService({now:()=>CLOCK,getRouteEntry:input=>{
  const plan=plans.find(plan=>plan.snapshot.result.quoteToken===input.quoteToken);if(!plan)return null;
  return {request:{origin:plan.snapshot.origin,destination:plan.snapshot.destination,waypoints:plan.snapshot.stops.map(stop=>stop.point)},result:plan.snapshot.result,routes:plan.snapshot.result.routes,expiresAt:plan.expiry};
 }});
 const assessmentGroups=[];
 for(const plan of plans){const assessment=await service.compare(itineraryComparisonRequest([plan],{now:CLOCK}));assert.equal(itineraryComparisonResponseCurrent(assessment,[plan],{now:CLOCK}),true);assert.ok(assessment.plans.length>0);itineraryPlanForApply(plan,assessment,[plan],{planId:assessment.plans[0].planId,now:CLOCK});assessmentGroups.push({plans:[plan],assessment,expiry:Date.parse(assessment.quoteExpiresAt)});}
 return {scope:'same-day-source-shortlist',assessmentMode:'joint',qualifiedEnergyScope:'retained-selected-offers',plans,assessment:null,assessmentGroups,expiry:Math.min(...assessmentGroups.map(group=>group.expiry))};
}
test('mixed meal groups show separate genuine rows and Apply only the selected private group',async context=>{
 let bundle,error;const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{try{return bundle=await groupedJointBundle(captured);}catch(cause){error=cause;throw cause;}},onApplyDraft:(...args)=>{applied.push(args);return false;}});groupedJointInput(h);await h.dialog.submit('[data-source-generate]');
 assert.ifError(error);assert.ok(bundle);assert.equal(h.dialog.nodes.filter(node=>node.hasAttribute('data-easy-draft')).length,2);assert.match(h.dialog.innerHTML,/Different meal timing · assessed separately/);assert.equal(h.dialog.querySelector('[data-easy-recommended]'),null);assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-grouped-0"]').disabled,false);assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-grouped-1"]').disabled,true);
 h.dialog.click('[data-easy-apply="TEST-ONLY-grouped-0"]');assert.equal(applied.length,1);assert.deepEqual(applied[0][0],bundle.plans[0]);assert.deepEqual(applied[0][1],bundle.assessmentGroups[0].assessment);assert.deepEqual(applied[0][2],bundle.assessmentGroups[0].plans);assert.deepEqual(applied[0][3],{planId:bundle.assessmentGroups[0].assessment.plans[0].planId});
 const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-grouped-1"]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-grouped-1"]').disabled,false);h.dialog.click('[data-easy-apply="TEST-ONLY-grouped-1"]');assert.equal(applied.length,2);assert.deepEqual(applied[1][1],bundle.assessmentGroups[1].assessment);assert.deepEqual(applied[1][2],bundle.assessmentGroups[1].plans);
 h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Horaires de repas différents · évalués séparément/);assert.equal(h.dialog.querySelector('[data-easy-recommended]'),null);
});
for(const [name,mutate]of [
 ['duplicate candidate membership',bundle=>{bundle.assessmentGroups[1].plans=[bundle.plans[0]];}],
 ['omitted candidate',bundle=>{bundle.assessmentGroups[1].plans=[];}],
 ['detached candidate declaration',bundle=>{bundle.assessmentGroups[1].plans=structuredClone(bundle.assessmentGroups[1].plans);bundle.assessmentGroups[1].plans[0].energyDraft.initial='4';}],
 ['incompatible group',bundle=>{assert.throws(()=>itineraryComparisonRequest(bundle.plans,{now:CLOCK}),/mismatch/);bundle.assessmentGroups[0].plans=bundle.plans;bundle.assessmentGroups[1].plans=[bundle.plans[1]];}],
 ['expired group',bundle=>{bundle.assessmentGroups[1].expiry=CLOCK;}],
 ['nonminimum global expiry',bundle=>{bundle.expiry--;}],
 ['foreign private response',bundle=>{bundle.assessmentGroups[1].assessment=bundle.assessmentGroups[0].assessment;}]
])test(`mixed meal bundle rejects ${name} without rendering an applicable card`,async context=>{
 let mutated=false;const applied=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=await groupedJointBundle(captured);mutate(bundle);mutated=true;return bundle;},onApplyDraft:(...args)=>{applied.push(args);return true;}});groupedJointInput(h);await h.dialog.submit('[data-source-generate]');assert.equal(mutated,true,'a genuine valid bundle must reach the invalid mutation');assert.equal(h.dialog.querySelector('[data-easy-draft]'),null);assert.equal(h.dialog.querySelector('[data-easy-apply]'),null);assert.deepEqual(applied,[]);assert.doesNotMatch(h.dialog.innerHTML,/Trip drafts ready/);
});

async function venueJointBundle(captured,{multipleOptions=false}={}){
 const bundle=await groupedJointBundle(captured,{bothMeals:true,multipleOptions});
 bundle.proposals=bundle.plans.map(plan=>{const stop=plan.snapshot.stops.find(row=>row.id==='meal-break');return {planId:plan.id,mealChoices:[{stopId:stop.id,point:structuredClone(stop.point),venueId:'osm-node-42',venueSource:{namespace:'restaurant-osm',id:'osm-node-42',name:'TEST ONLY Cafe',address:'1 Food Street',coordinates:structuredClone(stop.point.coordinates)}}]};});
 return bundle;
}
test('generated Google details requires an explicit click and passes only the exact display source without changing review or purchase choices',async context=>{
 let bundle,error;const opened=[],h=harness(context,{onGenerate:async(_prepared,captured)=>{try{return bundle=await venueJointBundle(captured,{multipleOptions:true});}catch(cause){error=cause;throw cause;}},onApplyDraft:()=>true,onVenueDetails:(...args)=>opened.push(args)});groupedJointInput(h);const original=structuredClone(h.input);await h.dialog.submit('[data-source-generate]');assert.ifError(error);assert.ok(bundle);assert.equal(opened.length,0);
 const rows=bundle.assessmentGroups[0].assessment.plans;assert.ok(rows.length>1,'the genuine private result must supply multiple purchase options');const variant=h.dialog.querySelector('[data-easy-variant="TEST-ONLY-grouped-0"]');assert.ok(variant);variant.value=rows[1].planId;h.dialog.listeners.get('change')({target:variant});const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-grouped-0"]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});
 const expected=bundle.proposals[0].mealChoices[0].venueSource,owner=h.dialog.querySelector('[data-easy-venue-plan="TEST-ONLY-grouped-0"]'),trigger=owner.querySelector('[data-google-venue]');assert.ok(trigger);assert.deepEqual(JSON.parse(trigger.getAttribute('data-google-venue')),expected);const clicked=h.dialog.click('[data-google-venue]');assert.equal(clicked.defaultPrevented,true);assert.equal(opened.length,1);assert.equal(opened[0].length,3);assert.deepEqual(opened[0][0],expected);assert.equal(opened[0][1],trigger);assert.equal(typeof opened[0][2].restoreFocus,'function');assert.deepEqual(Object.keys(opened[0][0]).sort(),['address','coordinates','id','name','namespace']);
 assert.equal(h.dialog.querySelector('[data-easy-review="TEST-ONLY-grouped-0"]').checked,true);assert.equal(h.dialog.querySelector('[data-easy-variant="TEST-ONLY-grouped-0"]').value,rows[1].planId);assert.deepEqual(h.input,original);assert.equal(h.dialog.open,true);assert.deepEqual(h.reviews,[]);
});
test('Google details return resolver finds the exact replacement trigger after EN/FR redraw when drafts share one venue',async context=>{
 let bundle;const opened=[],h=harness(context,{onGenerate:async(_prepared,captured)=>bundle=await venueJointBundle(captured),onApplyDraft:()=>true,onVenueDetails:(...args)=>opened.push(args)});groupedJointInput(h);await h.dialog.submit('[data-source-generate]');assert.ok(bundle);assert.equal(opened.length,0);
 const first=h.dialog.querySelector('[data-easy-venue-plan="TEST-ONLY-grouped-0"]').querySelector('[data-google-venue]'),second=h.dialog.querySelector('[data-easy-venue-plan="TEST-ONLY-grouped-1"]').querySelector('[data-google-venue]');assert.equal(first.getAttribute('data-google-venue'),second.getAttribute('data-google-venue'),'both drafts intentionally display the same source');let prevented=false;h.dialog.listeners.get('click')({target:second,preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(opened.length,1);assert.equal(opened[0][2].restoreFocus(),second);
 h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Infos Google/);assert.equal(second.isConnected,false);const replacement=opened[0][2].restoreFocus();assert.notEqual(replacement,first);assert.notEqual(replacement,second);assert.equal(replacement.closest('[data-easy-venue-plan]').getAttribute('data-easy-venue-plan'),'TEST-ONLY-grouped-1');assert.equal(replacement.closest('[data-easy-venue-plan]').getAttribute('data-easy-venue-stop'),'meal-break');assert.equal(replacement.getAttribute('data-google-venue'),second.getAttribute('data-google-venue'));
 replacement.attrs['data-google-venue']=JSON.stringify({...opened[0][0],id:'osm-node-43'});assert.equal(opened[0][2].restoreFocus(),h.dialog.querySelector('[data-source-close]'),'a different replacement descriptor cannot inherit the return target');
});
for(const boundary of ['expired','offline','closed'])test(`Google details return resolver safely falls back after ${boundary}`,async context=>{
 let bundle;const opened=[],h=harness(context,{onGenerate:async(_prepared,captured)=>bundle=await venueJointBundle(captured),onApplyDraft:()=>true,onVenueDetails:(...args)=>opened.push(args)});groupedJointInput(h);await h.dialog.submit('[data-source-generate]');assert.ok(bundle);h.dialog.click('[data-google-venue]');assert.equal(opened.length,1);
 if(boundary==='expired')h.setClock(bundle.expiry);else if(boundary==='offline')globalThis.navigator.onLine=false;else h.dialog.click('[data-source-close]');
 const fallback=opened[0][2].restoreFocus();assert.equal(fallback,boundary==='closed'?h.container.querySelector('[data-source-open]'):h.dialog.querySelector('[data-source-close]'));assert.notEqual(fallback,opened[0][1]);
 if(boundary!=='closed'){h.dialog.click('[data-google-venue]');assert.equal(opened.length,1,'stale or offline parents cannot open another venue');}
});
test('generated Google details action stays absent when no details callback is configured',async context=>{
 let bundle;const h=harness(context,{onGenerate:async(_prepared,captured)=>bundle=await venueJointBundle(captured),onApplyDraft:()=>true});groupedJointInput(h);await h.dialog.submit('[data-source-generate]');assert.ok(bundle);assert.equal(h.dialog.nodes.filter(node=>node.hasAttribute('data-easy-draft')).length,2);assert.equal(h.dialog.querySelector('[data-google-venue]'),null);assert.ok(h.dialog.querySelector('[data-easy-reviews]'),'ordinary Google review search remains available');
});


function outsideDetails(node){for(let parent=node?.parentNode;parent;parent=parent.parentNode)if(parent.tag==='details')return false;return Boolean(node);}
test('collapsed draft exposes decision facts and safeguards while preserving exact stop contact details',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured,{meals:true});bundle.assessment.plans[0].knownSubtotalCents=12345;return bundle;},onApplyDraft:()=>true});
 h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 const details=h.dialog.querySelector('[data-easy-details="TEST-ONLY-easy-1"]');assert.ok(details);assert.equal(details.open,false);
 for(const selector of ['[data-easy-driving]','[data-easy-elapsed]','[data-easy-cash]','[data-easy-counts]','[data-easy-cost-status]','[data-easy-review]','[data-easy-apply]'])assert.ok(outsideDetails(h.dialog.querySelector(selector)),selector+' remains visible when collapsed');
 assert.match(h.dialog.innerHTML,/€123.45/);assert.match(h.dialog.innerHTML,/With stops/);assert.match(h.dialog.innerHTML,/Unknown/);assert.match(h.dialog.innerHTML,/Full trip cost and budget remain unverified/);assert.match(h.dialog.innerHTML,/1.*Meals/);
 for(const selector of ['[data-easy-source]','[data-easy-call]','[data-easy-reviews]'])assert.equal(h.dialog.querySelector(selector).closest('[data-easy-details]'),details);
 assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,true);assert.equal(h.dialog.querySelector('[data-easy-recommended]'),null,'a single supplied draft is not presented as a comparison winner');
});
test('itinerary and source disclosures preserve expansion and summary focus across current language and review redraws',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 let details=h.dialog.querySelector('[data-easy-details]'),sources=h.dialog.querySelector('[data-source-disclosure]');assert.ok(details);assert.ok(sources);details.open=true;sources.open=true;
 const summary=h.dialog.querySelector('[data-easy-details-summary]');summary.focus();h.setLanguage('fr');h.ui.render();
 details=h.dialog.querySelector('[data-easy-details]');assert.equal(details.open,true);assert.equal(h.dialog.querySelector('[data-source-disclosure]').open,true);assert.equal(globalThis.document.activeElement.getAttribute('data-easy-details-summary'),'TEST-ONLY-easy-1');assert.match(h.dialog.innerHTML,/Itinéraire et détails/);
 const ack=h.dialog.querySelector('[data-easy-review]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});assert.equal(h.dialog.querySelector('[data-easy-details]').open,true);assert.equal(h.dialog.querySelector('[data-source-disclosure]').open,true);assert.equal(h.dialog.querySelector('[data-easy-apply]').disabled,false);
 h.dialog.querySelector('[data-easy-details]').open=false;h.ui.render();assert.equal(h.dialog.querySelector('[data-easy-details]').open,false,'explicit collapse persists');
});
for(const [reason,change]of [['expiry',h=>h.setClock(CLOCK+300000)],['input',h=>{h.input.current.settings.party.adults=3;}],['guard',h=>h.setGuard('TEST ONLY changed guard')],['offline',()=>{globalThis.navigator.onLine=false;}]])test('disclosure expansion is revoked at '+reason+' without weakening Apply',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 h.dialog.querySelector('[data-easy-details]').open=true;h.dialog.querySelector('[data-source-disclosure]').open=true;change(h);h.ui.render();
 assert.equal(h.dialog.querySelector('[data-easy-details]')?.open??false,false);assert.equal(h.dialog.querySelector('[data-source-disclosure]').open,false);assert.equal(h.dialog.querySelector('[data-easy-apply]')?.disabled??true,true);
});
test('cancel and replacement search cannot transfer expanded state to a reused draft id',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:()=>false});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');h.dialog.querySelector('[data-easy-details]').open=true;h.dialog.querySelector('[data-source-disclosure]').open=true;
 h.dialog.click('[data-source-close]');h.ui.open();assert.equal(h.dialog.querySelector('[data-source-disclosure]').open,false);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');assert.equal(h.dialog.querySelector('[data-easy-details]').open,false);
});
test('purchase choice redraw preserves itinerary expansion but resets its explicit review',async context=>{
 let bundle;const h=harness(context,{onGenerate:async(_prepared,captured)=>bundle=await venueJointBundle(captured,{multipleOptions:true}),onApplyDraft:()=>true});groupedJointInput(h);await h.dialog.submit('[data-source-generate]');
 const details=h.dialog.querySelector('[data-easy-details="TEST-ONLY-grouped-0"]');assert.ok(details);details.open=true;const ack=h.dialog.querySelector('[data-easy-review="TEST-ONLY-grouped-0"]');ack.checked=true;h.dialog.listeners.get('change')({target:ack});
 const variants=bundle.assessmentGroups[0].assessment.plans,field=h.dialog.querySelector('[data-easy-variant="TEST-ONLY-grouped-0"]');field.value=variants[1].planId;h.dialog.listeners.get('change')({target:field});
 assert.equal(h.dialog.querySelector('[data-easy-details="TEST-ONLY-grouped-0"]').open,true);assert.equal(h.dialog.querySelector('[data-easy-review="TEST-ONLY-grouped-0"]').checked,false);assert.equal(h.dialog.querySelector('[data-easy-apply="TEST-ONLY-grouped-0"]').disabled,true);
 assert.ok(outsideDetails(h.dialog.querySelector('[data-easy-variant]')),'purchase selection remains visible');assert.ok(outsideDetails(h.dialog.querySelector('[data-easy-cost-status]')),'full cost qualification remains visible');
});
test('exact search counters are disclosed while the no-booking search limit stays visible',context=>{
 const h=harness(context),sources=h.dialog.querySelector('[data-source-disclosure]'),allowance=h.dialog.nodes.find(node=>node.getAttribute('class')==='source-allowance');assert.ok(sources);assert.ok(allowance);assert.equal(allowance.closest('[data-source-disclosure]'),sources);assert.equal(sources.open,false);assert.ok(outsideDetails(h.dialog.querySelector('[data-source-limits]')));assert.match(h.dialog.innerHTML,/Bounded search · no booking/);
});

test('the actual expiry callback closes source disclosure before rendering the expired stage',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');const oldDetails=h.dialog.querySelector('[data-easy-details]'),oldSources=h.dialog.querySelector('[data-source-disclosure]');oldDetails.open=true;oldSources.open=true;
 const timer=[...h.timers.values()].at(-1);assert.ok(timer);h.setClock(CLOCK+300001);timer.callback();
 assert.equal(oldDetails.open,false);assert.equal(oldSources.open,false);assert.equal(h.dialog.querySelector('[data-easy-details]'),null);assert.equal(h.dialog.querySelector('[data-source-disclosure]').open,false);assert.match(h.dialog.innerHTML,/Sources expired/);
});
test('native toggle events do not reopen stale or detached disclosures',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured),onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');const detached=h.dialog.querySelector('[data-easy-details]');detached.open=true;h.ui.render();assert.equal(detached.isConnected,false);h.dialog.listeners.get('toggle')({target:detached});assert.equal(h.dialog.querySelector('[data-easy-details]').open,true);
 h.setClock(CLOCK+300000);const current=h.dialog.querySelector('[data-easy-details]');h.dialog.listeners.get('toggle')({target:current});assert.equal(current.open,false);h.ui.render();assert.equal(h.dialog.querySelector('[data-easy-details]').open,false);
});
test('shortest driving badge compares only feasible supplied roads and is removed when stale',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>{const bundle=easyBundle(captured);const second=structuredClone(bundle.plans[0]);second.id='TEST-ONLY-easy-2';bundle.plans.push(second);bundle.assessment.plans.push({...bundle.assessment.plans[0],candidateId:second.id,planId:'TEST-ONLY-road-2',drivingSeconds:8000});return bundle;},onApplyDraft:()=>true});h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 const badge=h.dialog.querySelector('[data-easy-recommended]');assert.ok(badge);assert.equal(badge.closest('[data-easy-draft]').getAttribute('data-easy-draft'),'TEST-ONLY-easy-1');assert.match(h.dialog.innerHTML,/Shortest driving.*road time only/);assert.doesNotMatch(h.dialog.innerHTML,/Cheapest|Best trip/);h.setClock(CLOCK+300000);h.ui.render();assert.equal(h.dialog.querySelector('[data-easy-recommended]'),null);
});
test('EV summary counts only the selected assessed purchases and distinguishes no selection from no charge',async context=>{
 let bundle;const h=harness(context,{onGenerate:async(_prepared,captured)=>{
  const plan=captureItineraryPlan(captured.current,{},[],{id:'TEST-ONLY-ev-summary',now:CLOCK}),service=createItineraryComparisonService({now:()=>CLOCK,getRouteEntry:()=>({request:{origin:plan.snapshot.origin,destination:plan.snapshot.destination,waypoints:plan.snapshot.stops.map(stop=>stop.point)},result:plan.snapshot.result,routes:plan.snapshot.result.routes,expiresAt:plan.expiry})});
  const assessment=await service.compare(itineraryComparisonRequest([plan],{now:CLOCK}));assert.equal(itineraryComparisonResponseCurrent(assessment,[plan],{now:CLOCK}),true);return bundle={plans:[plan],assessment,assessmentMode:'joint',qualifiedEnergyScope:'retained-selected-offers',scope:'same-day-source-shortlist',expiry:Date.parse(assessment.quoteExpiresAt)};
 },onApplyDraft:()=>true});h.dialog.click('[data-source-close]');const c=h.input.current;c.settings.vehicle.kind='ev';delete c.mode;c.energyDraft=structuredClone(selectedItineraryFixture({kind:'ev',optional:true}).draft);c.journey=journeyRequestFromDraft(c.snapshot,'ev',c.snapshot.stops,c.energyDraft,{...c.settings,schedule:c.schedule,stops:c.snapshot.stops},{now:CLOCK});c.journey.energy.routeIds=[c.snapshot.selectedRouteId];h.input.kind='ev';h.input.retainedEnergy=true;h.ui.open();await h.dialog.submit('[data-source-generate]');
 const rows=bundle.assessment.plans,none=rows.find(row=>row.actions.length===0),charge=rows.find(row=>row.actions.length===1);assert.ok(none);assert.ok(charge);const field=h.dialog.querySelector('[data-easy-variant]');assert.ok(field);assert.match(h.dialog.innerHTML,/Unknown.*Charging stops/);
 field.value=none.planId;h.dialog.listeners.get('change')({target:field});assert.match(h.dialog.innerHTML,/data-easy-ev-count[^>]*>.*<b>0<\/b> Charging stops/);
 const next=h.dialog.querySelector('[data-easy-variant]');next.value=charge.planId;h.dialog.listeners.get('change')({target:next});assert.match(h.dialog.innerHTML,/data-easy-ev-count[^>]*>.*<b>1<\/b> Charging stops/);
});

test('generated choices lead the result view while preparation reviews remain in source disclosure',async context=>{
 const h=harness(context,{onGenerate:async(_prepared,captured)=>easyBundle(captured,{meals:true}),onApplyDraft:()=>true});assert.match(h.dialog.innerHTML,/Find your stops/);h.dialog.querySelector('[data-source-field="energy"]').checked=false;await h.dialog.submit('[data-source-generate]');
 assert.match(h.dialog.innerHTML,/Choose your trip/);assert.equal(h.dialog.nodes.some(node=>node.getAttribute('class')==='source-result-cards'&&node.closest('[data-source-disclosure]')===null),false);assert.equal(h.dialog.querySelector('[data-easy-draft-scope]').closest('[data-source-disclosure]'),h.dialog.querySelector('[data-source-disclosure]'));
 const edit=h.dialog.querySelector('[data-source-review="inputs"]');assert.equal(edit.getAttribute('class'),'text-button');assert.ok(edit.hasAttribute('data-source-input-correction'));assert.match(h.dialog.innerHTML,/Edit trip inputs/);assert.equal(h.dialog.querySelector('[data-easy-cost-status]').closest('[data-source-disclosure]'),null);assert.equal(h.dialog.querySelector('[data-easy-review]').closest('[data-source-disclosure]'),null);
 h.setLanguage('fr');h.ui.render();assert.match(h.dialog.innerHTML,/Choisir votre trajet/);assert.match(h.dialog.innerHTML,/Modifier les saisies/);assert.match(h.dialog.innerHTML,/Inconnu/);assert.doesNotMatch(h.dialog.innerHTML,/Non confirmé/);
});
test('manual prepared-source review still shows its original cards and primary input review',async context=>{
 const h=harness(context);await h.dialog.submit('[data-source-search]');const cards=h.dialog.nodes.find(node=>node.getAttribute('class')==='source-result-cards');assert.ok(cards);assert.equal(cards.closest('[data-source-disclosure]'),null);assert.equal(h.dialog.querySelector('[data-source-review="inputs"]').getAttribute('class'),'primary-button');assert.equal(h.dialog.querySelector('[data-source-input-correction]'),null);assert.match(h.dialog.innerHTML,/Review choices and assumptions before trip assessment/);assert.match(h.dialog.innerHTML,/Find your stops/);
});
