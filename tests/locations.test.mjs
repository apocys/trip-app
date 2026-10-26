import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCoordinateInput,validPoint,freshMemoryRoad,plannedStopMapPoints} from '../public/locations.mjs';
import {validRoadPreferences,validRoadSnapshot,readRoadDrafts,saveRoadDraft,deleteRoadDraft,clearRoadDrafts,updateRoadDraftProgress,roadSnapshotForStorage} from '../public/route-drafts.mjs';
import {tripWaypointPoints} from '../public/trip-stops.mjs';

test('human coordinate input keeps latitude/longitude order explicit and rejects invalid locations',()=>{
 assert.deepEqual(parseCoordinateInput('48.8566, 2.3522'),[2.3522,48.8566]);assert.deepEqual(parseCoordinateInput('-33.86;151.21'),[151.21,-33.86]);
 for(const value of ['91,2','48,181','NaN,2','https://example.com','48,2,3','2e2,3'])assert.equal(parseCoordinateInput(value),null);
 assert.equal(validPoint({label:'Place',coordinates:[2,48]}),true);assert.equal(validPoint({label:'Place',coordinates:['2',48]}),false);
});
const snapshot=()=>({origin:{label:'Start',coordinates:[2,48]},destination:{label:'End',coordinates:[4,45]},selectedRouteId:'road-1',result:{dataMode:'provider-reference',routes:[{id:'road-1',distanceMeters:450000,durationSeconds:18000,geometry:{type:'LineString',coordinates:[[2,48],[4,45]]}}]}});
const preferences=()=>({destination:'Barcelona',departureDate:'2026-10-08',party:{adults:2,children:0,rooms:1},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}});
const storage=()=>{const data=new Map();return{getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};};
test('saved road drafts require real provider geometry and preserve the selected route',()=>{
 const store=storage();assert.equal(saveRoadDraft({name:'My route',snapshot:snapshot(),preferences:preferences()},store),true);
 const [draft]=readRoadDrafts(store);assert.equal(draft.snapshot.selectedRouteId,'road-1');assert.equal(deleteRoadDraft(draft.id,store),true);assert.deepEqual(readRoadDrafts(store),[]);
 const invalid=snapshot();invalid.result.dataMode='demo';assert.equal(validRoadSnapshot(invalid),false);
 const unknown=snapshot();unknown.selectedRouteId='missing';assert.equal(validRoadSnapshot(unknown),false);
 const bad=snapshot();bad.result.routes[0].geometry.coordinates=[[2,48],[900,48]];assert.equal(validRoadSnapshot(bad),false);
});
const stay=()=>({id:'stay-one',point:{label:'Public hotel address',coordinates:[3,47]},kind:'stay',reservation:'confirmed',checkin:'2026-10-08',checkout:'2026-10-09',phone:'+33123456789',sourceUrl:'https://hotel.example.com/',party:{adults:2,children:0,rooms:1}});
test('map stop identity follows a reordered stop without leaking reservation metadata into points',()=>{
 const first=stay(),second={...stay(),id:'stay-two',point:{label:'Another hotel',coordinates:[3,47]}};
 const source=[first,second],mapped=plannedStopMapPoints(source);
 assert.deepEqual(mapped,[{...first.point,stopId:'stay-one'},{...second.point,stopId:'stay-two'}]);
 assert.deepEqual(plannedStopMapPoints([second,first]).map(row=>row.stopId),['stay-two','stay-one']);
 assert.deepEqual(tripWaypointPoints(source),source.map(row=>row.point));
 mapped[0].coordinates[0]=100;assert.equal(first.point.coordinates[0],3);
 assert.throws(()=>plannedStopMapPoints([{...first,point:{label:'Invalid',coordinates:[181,48]}}]));
});
test('saved stop routes retain user reservation notes and road legs but strip provider tickets and quotes',()=>{
 const route=snapshot();route.stops=[stay()];route.result.waypoints=[route.stops[0].point];route.result.routes[0].legs=[{distanceMeters:200000,durationSeconds:9000},{distanceMeters:250000,durationSeconds:9000}];
 route.result.quoteToken='private-temporary-ticket';route.result.quoteExpiresAt='2026-10-08T12:00:00Z';route.result.hotels={offerId:'offer-secret'};route.result.routes[0].cost={totalEstimateCents:12345};route.result.routes[0].geometry.quoteToken='private-temporary-ticket';
 const safe=roadSnapshotForStorage(route);assert.deepEqual(safe.stops,[stay()]);assert.deepEqual(safe.result.routes[0].legs,route.result.routes[0].legs);assert.doesNotMatch(JSON.stringify(safe),/private-temporary-ticket|quoteToken|quoteExpiresAt|offer-secret|totalEstimateCents/);
 const store=storage();assert.equal(saveRoadDraft({name:'Booked stop',snapshot:route,preferences:preferences()},store),true);assert.deepEqual(readRoadDrafts(store)[0].snapshot.stops,[stay()]);
 store.setItem('miloroute.road-drafts.v1',JSON.stringify([{id:'legacy',name:'Legacy',savedAt:'2026-10-01',snapshot:route,preferences:preferences()}]));assert.doesNotMatch(JSON.stringify(readRoadDrafts(store)),/private-temporary-ticket|offer-secret/);
 const changed=structuredClone(route);changed.result.waypoints=[];assert.equal(validRoadSnapshot(changed),false);const missing=structuredClone(route);missing.result.routes[0].legs=[];assert.equal(validRoadSnapshot(missing),false);
 const extra=structuredClone(route);extra.stops[0].offerId='offer-secret';assert.equal(validRoadSnapshot(extra),false);
});


test('direct saved routes reject unrecorded detours while legacy direct snapshots still reopen',()=>{
 const direct=snapshot();assert.equal(validRoadSnapshot(direct),true);direct.result.waypoints=[];assert.equal(validRoadSnapshot(direct),true);
 direct.result.waypoints=[stay().point];direct.result.routes[0].legs=[{distanceMeters:200000,durationSeconds:9000},{distanceMeters:250000,durationSeconds:9000}];
 assert.equal(validRoadSnapshot(direct),false);direct.stops=[];assert.equal(validRoadSnapshot(direct),false);
 assert.throws(()=>roadSnapshotForStorage(direct),TypeError);
});
test('a full road history rejects oversized additions without losing existing drafts',()=>{
 const route=snapshot(),store=storage();
 const geometry={type:'LineString',coordinates:Array.from({length:20000},()=>[-122.12345678901235,48.123456789012344])};
 route.result.routes=Array.from({length:3},(_,index)=>({...route.result.routes[0],id:`road-${index+1}`,geometry}));
 assert.equal(saveRoadDraft({name:'Existing large road',snapshot:route,preferences:preferences()},store),true);
 const prior=store.getItem('miloroute.road-drafts.v1');assert.equal(readRoadDrafts(store).length,1);
 assert.equal(saveRoadDraft({name:'Too large together',snapshot:route,preferences:preferences()},store),false);
 assert.equal(store.getItem('miloroute.road-drafts.v1'),prior);assert.equal(readRoadDrafts(store)[0].name,'Existing large road');
});
test('local history projects only public source links and known preference fields',()=>{
 const route=snapshot();route.origin.source={name:'Public geocoder',url:'https://example.com/address?token=private-ticket#secret=hidden'};
 route.destination.source={name:'Credentialed source',url:'https://user:secret@example.com/address'};
 route.result.source={name:'Road source',url:'https://example.com/docs?api_key=private-ticket',fixMapUrl:'https://example.com/map#token=secret',termsUrl:'http://example.com/terms'};
 const pref=preferences();pref.offerToken='private-ticket';pref.party.offerId='private-offer';pref.preferences.quoteToken='private-ticket';pref.vehicle.authorization='secret';
 const store=storage();assert.equal(saveRoadDraft({name:'Public history',snapshot:route,preferences:pref},store),true);
 const [draft]=readRoadDrafts(store);assert.equal(draft.snapshot.origin.source.url,'https://example.com/address');assert.equal(draft.snapshot.destination.source,undefined);assert.deepEqual(draft.snapshot.result.source,{name:'Road source',url:'https://example.com/docs',fixMapUrl:'https://example.com/map'});
 assert.doesNotMatch(JSON.stringify(draft),/private-ticket|private-offer|authorization|token=|secret/);
 store.setItem('miloroute.road-drafts.v1',JSON.stringify([{...draft,providerOffer:'private-offer',preferences:pref,snapshot:route}]));assert.doesNotMatch(JSON.stringify(readRoadDrafts(store)),/private-ticket|private-offer|providerOffer|secret/);
});


test('corrupt saved preferences are excluded before the reopening handler can read them',()=>{
 const store=storage(),incomplete={party:{adults:2},vehicle:{kind:'ev'},preferences:{maxDailyDrivingHours:6}};
 assert.equal(validRoadPreferences(incomplete),false);
 assert.equal(saveRoadDraft({name:'Bad',snapshot:snapshot(),preferences:incomplete},store),false);
 store.setItem('miloroute.road-drafts.v1',JSON.stringify([{id:'old',name:'Old',savedAt:'2026-10-01',snapshot:snapshot(),preferences:incomplete}]));
 assert.deepEqual(readRoadDrafts(store),[]);
 for(const altered of [{...preferences(),departureDate:'2026-02-30'},{...preferences(),party:{adults:'2',children:0,rooms:1}},{...preferences(),preferences:{...preferences().preferences,foodPreferences:'halal'}}])assert.equal(validRoadPreferences(altered),false);
});

// A small DOM surface exercises planner state and asynchronous provider races.
// It intentionally never renders tiles or asks the operating system for GPS.
function plannerDom() {
 const globals=['document','HTMLElement','requestAnimationFrame','cancelAnimationFrame','ResizeObserver','matchMedia','fetch'];
 const originals=new Map(globals.map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
 class Node {
  constructor(){this.value='';this.hidden=false;this.dataset={};this.listeners=new Map();this.attributes=new Map();this.children=[];this.clientWidth=600;this.clientHeight=400;this.classList={add(){},remove(){},toggle(){}};this.style={};this.innerHTML='';this.textContent='';}
  addEventListener(type,listener){this.listeners.set(type,listener);}
  removeEventListener(){}
  querySelector(){return null;}
  setAttribute(key,value){this.attributes.set(key,value);}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  remove(){}
  focus(){document.activeElement=this;document.fire?.('focusin',{target:this});}
  scrollIntoView(){}
  getBoundingClientRect(){return this.box??{left:0,top:0,right:this.clientWidth,bottom:this.clientHeight,width:this.clientWidth,height:this.clientHeight};}
  getClientRects(){return this.hidden?[]:[this.getBoundingClientRect()];}
  fire(type,detail={}){return this.listeners.get(type)?.({preventDefault(){},...detail});}
 }
 const ids=new Map(['location-origin','location-destination','origin-matches','destination-matches','origin-confirmed','destination-confirmed','road-options','road-details','road-map'].map(id=>[id,new Node()]));
 const mapNodes=new Map(['.route-map__viewport','.route-map__tiles','svg','.route-map__status','.route-map__coordinates','.route-map__attribution'].map(key=>[key,new Node()]));
 ids.get('road-map').querySelector=key=>{if(!mapNodes.has(key))mapNodes.set(key,new Node());return mapNodes.get(key);};
 const overlays=[new Node(),new Node()];
 const pickButtons=['origin','destination'].map(key=>{const button=new Node();button.dataset.pickPoint=key;return button;});
 const lookupButtons=['origin','destination'].map(key=>{const button=new Node();button.dataset.lookupPoint=key;return button;});
 const listeners=new Map(),dialog=new Node(),alerts=new Node();dialog.open=false;alerts.hidden=true;ids.set('notifications-panel',alerts);
 globalThis.HTMLElement=Node;
 globalThis.document={body:{dataset:{}},activeElement:null,getElementById:key=>ids.get(key),querySelector:key=>key==='dialog[open]'?(dialog.open?dialog:null):key==='#road-map .route-map__viewport'?mapNodes.get('.route-map__viewport'):pickButtons.find(button=>key===`[data-pick-point="${button.dataset.pickPoint}"]`)??null,querySelectorAll:key=>key==='[data-pick-point]'?pickButtons:key==='[data-lookup-point]'?lookupButtons:key.includes('.journey-panel')?overlays:[],createElement:()=>new Node(),createElementNS:()=>new Node(),addEventListener(type,listener){listeners.set(type,[...(listeners.get(type)??[]),listener]);},removeEventListener(type,listener){listeners.set(type,(listeners.get(type)??[]).filter(value=>value!==listener));},fire(type,detail={}){const event={defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...detail};for(const listener of listeners.get(type)??[])listener(event);return event;}};
 let renderFrame=null;globalThis.requestAnimationFrame=callback=>{renderFrame=callback;return 1;};globalThis.cancelAnimationFrame=()=>{};const observers=[];globalThis.ResizeObserver=class{constructor(callback){this.callback=callback;this.observed=[];observers.push(this);}observe(node){this.observed.push(node);}disconnect(){}};globalThis.matchMedia=()=>({matches:true});
 return {ids,pickButtons,lookupButtons,overlays,dialog,alerts,resizeOverlays(){for(const observer of observers)if(observer.observed.some(node=>overlays.includes(node)))observer.callback();},viewport:mapNodes.get('.route-map__viewport'),svg:mapNodes.get('svg'),flush(){const callback=renderFrame;renderFrame=null;callback?.();},restore(){for(const [key,descriptor]of originals){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}};
}
test('address typing invalidates once until confirmation or reset and closes late suggestions',async()=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs'),changes=[];
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange:value=>changes.push(value),onFeedback(){},onReady(){}});
  const input=dom.ids.get('location-origin');
  for(const character of 'Twenty character query'){input.value+=character;input.fire('input');}
  assert.deepEqual(changes,[null]);
  planner.restore(snapshot());changes.length=0;
  input.value+='x';input.fire('input');assert.equal(planner.snapshot(),null);assert.deepEqual(changes,[null]);
  for(const character of 'more input'){input.value+=character;input.fire('input');}
  input.setAttribute('aria-expanded','true');input.fire('input');
  assert.deepEqual(changes,[null]);assert.equal(input.attributes.get('aria-expanded'),'false');
  planner.setPoint('origin',snapshot().origin);changes.length=0;input.fire('input');assert.deepEqual(changes,[null]);
  planner.reset();changes.length=0;input.fire('input');assert.deepEqual(changes,[null]);
 }finally{dom.restore();}
});

test('Escape cancels either endpoint picker without changing its ready road or requesting providers',async()=>{
 const dom=plannerDom(),requests=[];
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  globalThis.fetch=async(url,options)=>{requests.push(url);const input=JSON.parse(options.body);return {ok:true,json:async()=>({status:'ready',routes:[{id:'road',distanceMeters:1000,durationSeconds:600,geometry:{type:'LineString',coordinates:[input.origin.coordinates,input.destination.coordinates]}}]})};};
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  planner.setPoint('origin',{label:'Departure street',coordinates:[2,48]});planner.setPoint('destination',{label:'Arrival street',coordinates:[3,47]});assert.equal(await planner.plan(),'success');const ready=planner.snapshot();
  for(const button of dom.pickButtons){button.fire('click');dom.viewport.focus();assert.equal(document.body.dataset.picking,'true');assert.equal(document.fire('keydown',{key:'Escape'}).defaultPrevented,true);assert.equal(document.body.dataset.picking,'false');assert.equal(button.attributes.get('aria-pressed'),'false');assert.equal(document.activeElement,button);assert.deepEqual(planner.snapshot(),ready);}
  assert.deepEqual(requests,['/api/route']);assert.equal(document.fire('keydown',{key:'Escape'}).defaultPrevented,false);
 }finally{dom.restore();}
});

test('Escape leaves an active picker intact while modal or alert dismissal owns the key',async()=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');let queries=0;globalThis.fetch=async()=>{queries++;throw new Error('No request during cancellation');};
  createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  dom.pickButtons[0].fire('click');dom.dialog.open=true;assert.equal(document.fire('keydown',{key:'Escape'}).defaultPrevented,false);assert.equal(document.body.dataset.picking,'true');dom.dialog.open=false;
  dom.alerts.hidden=false;assert.equal(document.fire('keydown',{key:'Escape'}).defaultPrevented,false);assert.equal(document.body.dataset.picking,'true');dom.alerts.hidden=true;
  document.fire('keydown',{key:'Escape',defaultPrevented:true});assert.equal(document.body.dataset.picking,'true');document.fire('keydown',{key:'Escape'});assert.equal(document.body.dataset.picking,'false');assert.equal(queries,0);
 }finally{dom.restore();}
});

test('Escape uses the map viewport when the picker button has become hidden',async()=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  planner.setPoint('origin',{label:'Departure street',coordinates:[2,48]});const point=planner.getPoint('origin');dom.pickButtons[0].fire('click');dom.pickButtons[0].hidden=true;dom.viewport.focus();document.fire('keydown',{key:'Escape'});
  assert.equal(document.body.dataset.picking,'false');assert.equal(document.activeElement,dom.viewport);assert.deepEqual(planner.getPoint('origin'),point);
 }finally{dom.restore();}
});

test('precise stop edits invalidate old road replies and route only ordered public points',async()=>{
 const dom=plannerDom();let stops=[stay()];const requests=[];let release;
 try {
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  globalThis.fetch=async(url,options)=>{requests.push(JSON.parse(options.body));return new Promise(resolve=>{release=data=>resolve({ok:true,json:async()=>data});});};
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),getStops:()=>stops,onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  planner.setPoint('origin',snapshot().origin);planner.setPoint('destination',snapshot().destination);planner.refreshStops();dom.flush();
  assert.deepEqual(dom.svg.children.filter(node=>node.attributes.has('transform')).map(node=>node.children[1].textContent),['A','1','B']);assert.doesNotMatch(dom.viewport.attributes.get('aria-label'),/47,3|3,47/);
  const pending=planner.plan();assert.deepEqual(requests[0].waypoints,[stay().point]);assert.doesNotMatch(JSON.stringify(requests[0]),/reservation|phone|checkin|confirmed/);
  stops=[];planner.refreshStops();const old=snapshot().result;old.status='ready';old.waypoints=[stay().point];old.routes[0].legs=[{distanceMeters:200000,durationSeconds:9000},{distanceMeters:250000,durationSeconds:9000}];release(old);
  assert.equal(await pending,'cancelled');assert.equal(planner.snapshot(),null);dom.flush();assert.deepEqual(dom.svg.children.filter(node=>node.attributes.has('transform')).map(node=>node.children[1].textContent),['A','B']);
  const next=planner.plan();assert.equal(requests[1].waypoints,undefined);release({...snapshot().result,status:'ready'});assert.equal(await next,'success');assert.deepEqual(planner.snapshot().stops,[]);
  planner.refreshStops();const hiddenDetour=planner.plan();release({...old});assert.equal(await hiddenDetour,'failed');assert.equal(planner.snapshot(),null);
 }finally{dom.restore();}
});

test('map pins retain exact coordinates through reverse lookup, ignore stale results and swap safely',async()=>{
 const dom=plannerDom();
 try {
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  let release;const requests=[];
  globalThis.fetch=(url,options)=>{requests.push({url,signal:options.signal});return new Promise(resolve=>{release=payload=>resolve({ok:true,json:async()=>payload});});};
  const changes=[],feedback=[];
  const planner=createPrecisePlanner({t:key=>key==='mapPin'?'Map pin':key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange:value=>changes.push(value),onFeedback:value=>feedback.push(value),onReady(){}});
  dom.ids.get('location-origin').value='48.8566, 2.3522';
  dom.lookupButtons[0].fire('click');await Promise.resolve();
  assert.equal(requests.length,0);assert.equal(await planner.plan(),'failed');assert.equal(planner.getPoint('origin'),null);
  dom.pickButtons[0].fire('click');assert.equal(document.body.dataset.picking,'true');
  dom.viewport.fire('keydown',{key:'Enter'});
  assert.equal(document.body.dataset.picking,'false');
  const initial=planner.getPoint('origin');assert.equal(initial.label,'Map pin');assert.ok(initial.coordinates.every(Number.isFinite));
  assert.match(requests[0].url,/^\/api\/reverse\?lon=/);
  const reverseUrl=new URL(requests[0].url,'https://app.test');
  assert.match(reverseUrl.searchParams.get('lon'),/^-?\d+\.\d{8}$/);assert.match(reverseUrl.searchParams.get('lat'),/^-?\d+\.\d{8}$/);
  const stale=release;
  planner.setPoint('origin',{label:'10 Rue de Paris',coordinates:[2,48]});assert.equal(requests[0].signal.aborted,true);
  stale({status:'ready',candidates:[{label:'Stale address',coordinates:[3,47]}]});await new Promise(resolve=>setImmediate(resolve));
  assert.equal(planner.getPoint('origin').label,'10 Rue de Paris');
  dom.pickButtons[0].fire('click');dom.viewport.fire('keydown',{key:'Enter'});
  const exact=planner.getPoint('origin').coordinates;
  release({status:'ready',candidates:[{label:'Nearby door',coordinates:[exact[0]+.001,exact[1]+.001]}]});await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(planner.getPoint('origin').coordinates,exact);assert.equal(planner.getPoint('origin').label,'Map pin · Nearby door');
  assert.doesNotMatch(dom.ids.get('origin-confirmed').innerHTML,/\d+\.\d+\s*,/);
  planner.setPoint('destination',{label:'Lyon (45.757800, 4.832000)',coordinates:[4.832,45.7578]});
  planner.swap();assert.equal(planner.getPoint('origin').label,'Lyon');assert.deepEqual(planner.getPoint('destination').coordinates,exact);assert.equal(planner.snapshot(),null);
  globalThis.fetch=async()=>({ok:true,json:async()=>({status:'ready',routes:[{id:'road',distanceMeters:450000,durationSeconds:18000,geometry:{type:'LineString',coordinates:[planner.getPoint('origin').coordinates,planner.getPoint('destination').coordinates]}}]})});
  assert.equal(await planner.plan(),'success');planner.setUserLocation({label:'Current location',coordinates:[4,46]},25);dom.flush();
  assert.equal(dom.svg.children.filter(node=>node.attributes.get('class')==='route-map__gps').length,1);
  assert.equal(dom.svg.children.filter(node=>node.attributes.get('class')==='route-map__accuracy').length,1);
  assert.match(dom.viewport.attributes.get('aria-label'),/Lyon.*Nearby door/);assert.doesNotMatch(dom.viewport.attributes.get('aria-label'),/\d+\.\d+\s*,/);
  const preserved=planner.snapshot();planner.focusUserLocation({label:'Current fix',coordinates:[3,46]},40);dom.flush();
  assert.deepEqual(planner.snapshot(),preserved);
  const gps=dom.svg.children.find(node=>node.attributes.get('class')==='route-map__gps');assert.equal(Number(gps.attributes.get('cx')),300);assert.equal(Number(gps.attributes.get('cy')),200);
  planner.setActive(false);dom.flush();
  assert.equal(dom.svg.children.length,0);assert.doesNotMatch(dom.viewport.attributes.get('aria-label'),/Lyon|Nearby door|Current location/);assert.deepEqual(planner.snapshot(),preserved);
  planner.setActive(true);dom.flush();assert.equal(dom.svg.children.filter(node=>node.attributes.get('class')==='route-map__route route-map__route--selected').length,1);
  dom.pickButtons[1].fire('click');planner.setActive(false);assert.equal(document.body.dataset.picking,'false');planner.setActive(true);
  dom.pickButtons[1].fire('click');planner.reset();assert.equal(document.body.dataset.picking,'false');assert.equal(planner.getPoint('origin'),null);assert.equal(planner.getPoint('destination'),null);
 } finally {dom.restore();}
});

test('animated mobile trip-sheet height changes refit both pins into the exposed map',async()=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  dom.viewport.clientWidth=390;dom.viewport.clientHeight=786;dom.viewport.box={left:0,top:58,right:390,bottom:844,width:390,height:786};
  dom.overlays[0].box={left:12,top:70,right:378,bottom:299,width:366,height:229};
  const sheet=top=>({left:0,top,right:390,bottom:779,width:390,height:779-top});
  dom.overlays[1].box=sheet(724);
  globalThis.fetch=async()=>({ok:true,json:async()=>({status:'ready',routes:[{id:'test-paris-lyon',distanceMeters:467400,durationSeconds:18120,geometry:{type:'LineString',coordinates:[[2.2945,48.8584],[4.832,45.7578]]}}]})});
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  planner.setPoint('origin',{label:'Test Eiffel Tower',coordinates:[2.2945,48.8584]});planner.setPoint('destination',{label:'Test Lyon',coordinates:[4.832,45.7578]});await planner.plan();dom.flush();
  function assertVisible(){
   const pins=dom.svg.children.filter(node=>node.attributes.has('transform'));
   assert.equal(pins.length,2);
   for(const pin of pins){
    const [x,y]=pin.attributes.get('transform').match(/translate\(([^ ]+) ([^)]+)\)/).slice(1).map(Number);
    assert.ok(x>=14&&x<=390-14,`pin x ${x} outside map`);
    assert.ok(y+58-14>=299,`pin y ${y+58} under address panel`);
    assert.ok(y+58+14<=dom.overlays[1].box.top,`pin y ${y+58} under trip sheet at ${dom.overlays[1].box.top}`);
   }
  }
  assertVisible();
  // ResizeObserver notifications model successive CSS max-height frames, not a
  // second explicit fit call. This was the missing signal in the live app.
  for(const top of [650,570,488.1875,570,650,724,488.1875]){
   dom.overlays[1].box=sheet(top);dom.resizeOverlays();dom.flush();assertVisible();
  }
 }finally{dom.restore();}
});


test('only exact fresh session roads can retain current UI status after restoration',()=>{
 const now=Date.parse('2026-10-02T10:00:00Z'),road=snapshot();road.stops=[stay()];road.historical=false;
 Object.assign(road.result,{status:'ready',providerMode:'reference',origin:road.origin,destination:road.destination,waypoints:road.stops.map(row=>row.point),quoteToken:'x'.repeat(32),fetchedAt:new Date(now).toISOString(),quoteExpiresAt:new Date(now+900000).toISOString()});
 assert.equal(freshMemoryRoad(road,road.stops,{now}),true);
 for(const mutate of [r=>r.historical=true,r=>delete r.historical,r=>r.result.providerMode='sample',r=>r.result.quoteToken='missing',r=>r.result.quoteExpiresAt=new Date(now).toISOString(),r=>r.result.fetchedAt=new Date(now+1).toISOString(),r=>r.result.fetchedAt=new Date(now-900000).toISOString(),r=>r.selectedRouteId='missing',r=>r.result.waypoints=[],r=>r.result.origin={label:'Another origin',coordinates:[2,48]}]){const changed=structuredClone(road);mutate(changed);assert.equal(freshMemoryRoad(changed,road.stops,{now}),false);}
 const changed=structuredClone(road.stops);changed[0].reservation='planned';assert.equal(freshMemoryRoad(road,changed,{now}),false);
});


test('road history retains an exact optional cash ceiling without supplier prices',()=>{
 for(const cap of [0,12345,10000000,null]){
  const store=storage(),pref=preferences();pref.preferences.totalBudgetCents=cap;pref.preferences.quoteToken='private-budget-quote';
  assert.equal(saveRoadDraft({name:'Budget road',snapshot:snapshot(),preferences:pref},store),true);
  const [saved]=readRoadDrafts(store);assert.equal(saved.preferences.preferences.totalBudgetCents,cap);
  assert.doesNotMatch(JSON.stringify(saved),/private-budget-quote/);
 }
 const store=storage();assert.equal(saveRoadDraft({name:'Legacy road',snapshot:snapshot(),preferences:preferences()},store),true);
 assert.equal(readRoadDrafts(store)[0].preferences.preferences.totalBudgetCents,undefined);
});
test('malformed budget preferences never overwrite valid local road history',()=>{
 const store=storage();saveRoadDraft({name:'Existing',snapshot:snapshot(),preferences:preferences()},store);
 const before=store.getItem('miloroute.road-drafts.v1');
 for(const cap of [-1,0.5,'12345',10000001,NaN,Infinity]){
  const pref=preferences();pref.preferences.totalBudgetCents=cap;assert.equal(validRoadPreferences(pref),false);
  assert.equal(saveRoadDraft({name:'Invalid',snapshot:snapshot(),preferences:pref},store),false);
  assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
 }
});


test('denied default storage never interrupts road history or navigation progress',()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('Storage blocked','SecurityError');}});
 try{
  assert.deepEqual(readRoadDrafts(),[]);
  assert.equal(saveRoadDraft({name:'Unsaved trip',snapshot:snapshot(),preferences:preferences()}),false);
  assert.equal(deleteRoadDraft('saved-trip'),false);
  assert.equal(clearRoadDrafts(),false);
  assert.equal(updateRoadDraftProgress('saved-trip',null,snapshot(),preferences().departureDate),false);
 }finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;}
});

test('explicit road storage works without touching a denied global getter',()=>{
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),store=storage();
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new DOMException('Storage blocked','SecurityError');}});
 try{
  assert.equal(saveRoadDraft({name:'Retained trip',snapshot:snapshot(),preferences:preferences()},store),true);
  const [draft]=readRoadDrafts(store);assert.equal(draft.name,'Retained trip');
  assert.equal(updateRoadDraftProgress(draft.id,null,snapshot(),preferences().departureDate,store),false);
  assert.equal(deleteRoadDraft(draft.id,store),true);assert.deepEqual(readRoadDrafts(store),[]);
  assert.equal(clearRoadDrafts(store),true);
 }finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;}
});

test('a failed history read cannot overwrite saved trips during save, delete or progress',()=>{
 const store=storage();assert.equal(saveRoadDraft({name:'Existing trip',snapshot:snapshot(),preferences:preferences()},store),true);
 const before=store.getItem('miloroute.road-drafts.v1'),[draft]=readRoadDrafts(store);let writes=0;
 const blocked={...store,getItem(){throw new DOMException('Read blocked','SecurityError');},setItem(){writes++;throw new Error('A failed read must not dispatch a write');}};
 assert.deepEqual(readRoadDrafts(blocked),[]);
 assert.equal(saveRoadDraft({name:'New trip',snapshot:snapshot(),preferences:preferences()},blocked),false);
 assert.equal(deleteRoadDraft(draft.id,blocked),false);
 assert.equal(updateRoadDraftProgress(draft.id,null,snapshot(),preferences().departureDate,blocked),false);
 assert.equal(writes,0);assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
});

test('failed writes and removals report failure without losing the existing road history',()=>{
 const store=storage();assert.equal(saveRoadDraft({name:'Existing trip',snapshot:snapshot(),preferences:preferences()},store),true);
 const before=store.getItem('miloroute.road-drafts.v1'),[draft]=readRoadDrafts(store);
 const blocked={...store,setItem(){throw new DOMException('Full','QuotaExceededError');},removeItem(){throw new DOMException('Blocked','SecurityError');}};
 assert.equal(saveRoadDraft({name:'New trip',snapshot:snapshot(),preferences:preferences()},blocked),false);
 assert.equal(deleteRoadDraft(draft.id,blocked),false);assert.equal(clearRoadDrafts(blocked),false);
 assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
});

test('undecodable or non-array history stays intact until explicitly cleared',()=>{
 for(const before of ['{invalid historical data','null','{}','42','"future version"']){
  const store=storage();store.setItem('miloroute.road-drafts.v1',before);
  assert.deepEqual(readRoadDrafts(store),[]);
  assert.equal(saveRoadDraft({name:'New trip',snapshot:snapshot(),preferences:preferences()},store),false);
  assert.equal(deleteRoadDraft('missing',store),false);assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
  assert.equal(clearRoadDrafts(store),true);assert.deepEqual(readRoadDrafts(store),[]);
 }
});

test('oversized unreadable history cannot be replaced by save or delete',()=>{
 const store=storage(),before=' '.repeat(4500001);store.setItem('miloroute.road-drafts.v1',before);
 assert.deepEqual(readRoadDrafts(store),[]);
 assert.equal(saveRoadDraft({name:'New trip',snapshot:snapshot(),preferences:preferences()},store),false);
 assert.equal(deleteRoadDraft('missing',store),false);assert.equal(store.getItem('miloroute.road-drafts.v1'),before);
});

test('planner preserves captured route credit through fresh selection, restore, reroute, replay, clear and mode changes',async()=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  const {locationMessages}=await import('../public/location-i18n.mjs');
  let source={name:'TomTom Routing',url:'https://www.tomtom.com/copyright',attribution:'© TomTom'};
  globalThis.fetch=async(url,options)=>{const input=JSON.parse(options.body);return {ok:true,json:async()=>({status:'ready',dataMode:'provider-reference',source,fetchedAt:new Date().toISOString(),routes:[{id:'road',distanceMeters:1000,durationSeconds:600,geometry:{type:'LineString',coordinates:[input.origin.coordinates,input.destination.coordinates]}}]})};};
  const planner=createPrecisePlanner({t:key=>locationMessages.en[key]??key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  const credit=()=>dom.ids.get('road-map').querySelector('[data-map-route-credit]'),text=()=>credit().children.map(n=>n.textContent).join('');
  planner.setPoint('origin',{label:'Departure',coordinates:[2,48]});planner.setPoint('destination',{label:'Arrival',coordinates:[3,47]});assert.equal(await planner.plan(),'success');dom.flush();assert.match(text(),/© TomTom/);
  const saved=planner.snapshot();planner.restore(saved);dom.flush();assert.match(text(),/Saved.*© TomTom/);planner.refresh();dom.flush();assert.match(text(),/Saved.*© TomTom/);
  source={name:'OSRM · FOSSGIS reference server',url:'https://routing.openstreetmap.de/about.html',attribution:'© OpenStreetMap contributors · OSRM · FOSSGIS'};assert.equal(await planner.plan(),'success');dom.flush();assert.match(text(),/OSRM/);assert.doesNotMatch(text(),/Saved|TomTom/);
  const road=planner.snapshot().result.routes[0];planner.setDrivingRoute(road,{source:{name:'TomTom Routing',url:'https://www.tomtom.com/copyright',attribution:'© TomTom'},dataMode:'provider-reference',replay:true});dom.flush();assert.match(text(),/Replay.*© TomTom/);
  planner.setDrivingRoute({...road,id:'foreign'});dom.flush();assert.match(text(),/Route source unconfirmed/);assert.doesNotMatch(text(),/OSRM|TomTom/);
  planner.setDrivingRoute(null);dom.flush();assert.match(text(),/OSRM/);assert.doesNotMatch(text(),/Replay|TomTom/);
  planner.setActive(false);dom.flush();assert.equal(credit().hidden,true);planner.setActive(true);dom.flush();assert.match(text(),/OSRM/);
  planner.refreshStops();dom.flush();assert.equal(credit().hidden,true);
  planner.restore(saved);dom.flush();assert.match(text(),/Saved.*© TomTom/);planner.reset();dom.flush();assert.equal(credit().hidden,true);
 }finally{dom.restore();}
});

test('synchronous snapshot batches share one frozen long road and ordinary callers remain detached',async context=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}}),draft=snapshot();
  draft.result.routes[0].geometry.coordinates=Array.from({length:20000},(_,i)=>[2+i/100000,48]);planner.restore(draft);
  const original=globalThis.structuredClone;let copies=0;
  context.mock.method(globalThis,'structuredClone',value=>{if(Array.isArray(value?.routes)&&value.routes[0]?.geometry?.coordinates.length===20000)copies++;return original(value);});
  let shared;
  planner.withSnapshotBatch(()=>{
   shared=planner.snapshot();for(let i=0;i<20;i++)assert.equal(planner.snapshot(),shared);
   planner.withSnapshotBatch(()=>assert.equal(planner.snapshot(),shared));
   assert.equal(Object.isFrozen(shared.result.routes[0].geometry.coordinates[0]),true);
   assert.throws(()=>{shared.result.routes[0].geometry.coordinates[0][0]=999;},TypeError);
  });
  assert.equal(copies,1,'a refresh batch copies the road once');
  const a=planner.snapshot(),b=planner.snapshot();assert.notEqual(a,b);assert.notEqual(a.result,b.result);assert.equal(Object.isFrozen(a.result),false);a.result.routes[0].geometry.coordinates[0][0]=100;assert.notEqual(planner.snapshot().result.routes[0].geometry.coordinates[0][0],100);assert.equal(copies,4);
 }finally{dom.restore();}
});
test('snapshot batch cleanup survives exceptions and does not cache across an async boundary',async()=>{
 const dom=plannerDom();
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),onBusy(){},onChange(){},onFeedback(){},onReady(){}});planner.restore(snapshot());
  assert.throws(()=>planner.withSnapshotBatch(()=>{planner.snapshot();throw new Error('test boundary');}),/test boundary/);assert.equal(Object.isFrozen(planner.snapshot()),false);
  let shared;const ordinary=await planner.withSnapshotBatch(async()=>{shared=planner.snapshot();await Promise.resolve();return planner.snapshot();});assert.notEqual(ordinary,shared);assert.equal(Object.isFrozen(ordinary),false);
 }finally{dom.restore();}
});
test('snapshot batches detect source invalidation, replacement and changed stops immediately',async()=>{
 const dom=plannerDom();let stops=[];
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs');const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),getStops:()=>stops,onBusy(){},onChange(){},onFeedback(){},onReady(){}});planner.restore(snapshot());
  planner.withSnapshotBatch(()=>{
   const initial=planner.snapshot();stops=[stay()];const changed=planner.snapshot();assert.notEqual(changed,initial);assert.deepEqual(changed.stops,stops);
   planner.setPoint('destination',{label:'Changed point',coordinates:[5,44]});assert.equal(planner.snapshot(),null);
   stops=[];const next=snapshot();next.result.routes[0].geometry.coordinates[0]=[1,47];planner.restore(next);const replaced=planner.snapshot();assert.notEqual(replaced,initial);assert.deepEqual(replaced.result.routes[0].geometry.coordinates[0],[1,47]);
  });
 }finally{dom.restore();}
});

test('unchanged screen batches reuse one frozen projection while source, stops, pins and expiry stay live',async()=>{
 const dom=plannerDom();let stops=[];
 try{
  const {createPrecisePlanner}=await import('../public/locations.mjs'),{roadSearchIdentity}=await import('../public/road-search.mjs');
  const planner=createPrecisePlanner({t:key=>key,getLanguage:()=> 'en',getPreferences:()=>({maxDailyDrivingHours:6}),getStops:()=>stops,onBusy(){},onChange(){},onFeedback(){},onReady(){}});
  const clock=Date.now(),draft=snapshot();draft.historical=false;draft.stops=[];Object.assign(draft.result,{status:'ready',providerMode:'reference',quoteToken:'r'.repeat(32),fetchedAt:new Date(clock).toISOString(),quoteExpiresAt:new Date(clock+1000).toISOString(),origin:draft.origin,destination:draft.destination,waypoints:[]});
  planner.restore(draft,{fromFreshMemory:true});const read=()=>planner.withSnapshotBatch(()=>planner.snapshot());
  const first=read();assert.equal(read(),first,'a later synchronous refresh reuses immutable data');assert.equal(roadSearchIdentity(first,{now:clock+999}).routeId,'road-1');assert.equal(roadSearchIdentity(read(),{now:clock+1000}),null,'memoization never extends the provider lifetime');assert.equal(roadSearchIdentity(read(),{now:clock,online:false}),null);
  const ordinary=planner.snapshot();ordinary.result.routes[0].geometry.coordinates[0][0]=77;assert.equal(read(),first);assert.notEqual(first.result.routes[0].geometry.coordinates[0][0],77);
  stops=[stay()];const changedStops=read();assert.notEqual(changedStops,first);assert.deepEqual(changedStops.stops,stops);
  stops=[];const replacement=structuredClone(draft);replacement.result.routes[0].geometry.coordinates[0]=[1,47];planner.restore(replacement,{fromFreshMemory:true});const changedSource=read();assert.notEqual(changedSource,first);assert.equal(changedSource.result.quoteToken,first.result.quoteToken);assert.deepEqual(changedSource.result.routes[0].geometry.coordinates[0],[1,47]);
  const renamed=structuredClone(replacement);renamed.origin.label='New origin label';renamed.result.origin.label=renamed.origin.label;planner.restore(renamed,{fromFreshMemory:true});assert.equal(read().origin.label,'New origin label');assert.notEqual(read(),changedSource);
  planner.reset();assert.equal(read(),null);planner.restore(draft,{fromFreshMemory:true});assert.notEqual(read(),first,'cleared road projections are never reused');
 }finally{dom.restore();}
});
