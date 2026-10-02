import test from 'node:test';
import assert from 'node:assert/strict';
import {chargingDiscoveryContext,chargingComparisonRequest,chargingResultReady,chargingResponseCurrent,chargingLeastAddedStationId,createChargingComparison} from '../public/charging-comparison-ui.mjs';
import {chargingComparisonMessages} from '../public/charging-comparison-i18n.mjs';
import {CHARGING_DIRECTORY_SOURCE} from '../public/charging-search.mjs';
const now=100000,iso=value=>new Date(value).toISOString(),point=(label,coordinates)=>({label,coordinates});
const origin=point('Paris departure',[2.3,48.8]),destination=point('Lyon destination',[4.8,45.7]),middle=point('Auxerre pause',[3.5,47.8]);
function snapshot(){return {origin,destination,selectedRouteId:'road',stops:[{id:'pause',point:middle,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null}],result:{status:'ready',dataMode:'provider-reference',quoteToken:'T'.repeat(32),fetchedAt:iso(90000),providerMode:'reference',source:{name:'OSRM',url:'https://routing.openstreetmap.de/about.html'},quoteExpiresAt:iso(200000),waypoints:[middle],routes:[{id:'road'}]}};}
function station(id='FR*station:one'){return {id,name:'Station des voyageurs',address:'12 rue des Voyageurs',city:'Beaune',coordinates:[4.7,47],sourceUrl:CHARGING_DIRECTORY_SOURCE,fetchedAt:iso(90000),points:[{id:'point-one',connectors:['ccs'],powerKw:150}]};}
function discovery(){return {stations:[station()],status:'ready',stationToken:'S'.repeat(32),fetchedAt:iso(90000),connector:'ccs',minPowerKw:150};}
const selected=value=>chargingDiscoveryContext(value,{now}).stations;
function response(rows){return {status:'ready',results:rows??[{stationId:station().id,status:'ready',extraDistanceMeters:1000,extraDrivingSeconds:60,distanceMeters:20000,durationSeconds:1200,drivingBeforeStopSeconds:500,drivingAfterStopSeconds:700,withinTimeLimit:true,totalTripCostCents:null,source:snapshot().result.source,fetchedAt:iso(90000)}],comparison:{scope:'selected-charging-driving-only',leastAddedDrivingStationId:'malicious-id'},quoteExpiresAt:iso(200000)};}

test('source projections retain exact full civic addresses, original observation and supported matching points',()=>{
 const input=discovery(),value=chargingDiscoveryContext(input,{now});assert.equal(value.stationToken,input.stationToken);assert.equal(value.expiry,690000);assert.equal(value.stations[0].point.label,'Station des voyageurs · 12 rue des Voyageurs · Beaune');assert.equal(value.stations[0].fetchedAt,input.stations[0].fetchedAt);assert.notEqual(value.stations[0].point.coordinates,input.stations[0].coordinates);assert.deepEqual(value.stations[0].points,[{id:'point-one',connectors:['ccs'],powerKw:150}]);
});
test('source station IDs permit actual reported punctuation and160characters while rejecting space and controls',()=>{
 for(const id of ['FR*station:one','x'.repeat(160),'station/one'])assert.equal(selected({...discovery(),stations:[station(id)]})[0].id,id);
 for(const id of ['x'.repeat(161),' station','station one','a\u202eb',''])assert.equal(selected({...discovery(),stations:[station(id)]}).length,0);
});
test('only fresh ready source tokens and supported filters authorize comparison',()=>{
 for(const change of [{status:'stale-cache'},{stationToken:'private'},{fetchedAt:iso(now+1)},{fetchedAt:iso(now-600000)},{connector:'tesla'},{minPowerKw:151}])assert.equal(chargingDiscoveryContext({...discovery(),...change},{now}),null);
 assert.equal(chargingDiscoveryContext(discovery(),{now,online:false}),null);assert.equal(chargingDiscoveryContext({...discovery(),stations:[station(),station()]},{now}),null);
});
test('a missing civic address, expired point or mismatched connector cannot qualify through station name',()=>{
 for(const change of [{address:null},{address:'4.7,47'},{sourceUrl:'https://example.com/stations'},{fetchedAt:iso(now-600000)},{fetchedAt:iso(now+1)},{points:[{id:'other',connectors:['type2'],powerKw:350}]}])assert.equal(selected({...discovery(),stations:[{...station(),...change}]}).length,0);
 const value=discovery();value.stations.push({...station('old'),fetchedAt:iso(now-600000)});assert.equal(selected(value).length,1);
});
test('explicit requests send only source identifiers and bounded driving assumptions',()=>{
 const source=discovery(),shortlist=selected(source),body=chargingComparisonRequest(snapshot(),shortlist,source,1,'30',{now});assert.deepEqual(body,{quoteToken:'T'.repeat(32),routeId:'road',stationToken:'S'.repeat(32),stationIds:[station().id],insertionAfterStop:1,maxExtraMinutes:30,connector:'ccs',minPowerKw:150});assert.ok(!JSON.stringify(body).includes('coordinates'));assert.equal(chargingComparisonRequest(snapshot(),shortlist,source,0,'0',{now}).maxExtraMinutes,0);assert.equal(chargingComparisonRequest(snapshot(),shortlist,source,1,'180',{now}).maxExtraMinutes,180);
 for(const limit of ['','-1','1.5','181','1e2'])assert.throws(()=>chargingComparisonRequest(snapshot(),shortlist,source,0,limit,{now}));
 for(const insertion of [-1,2,0.5,NaN])assert.throws(()=>chargingComparisonRequest(snapshot(),shortlist,source,insertion,'30',{now}));
});
test('source refresh never retargets selected identity, observation, coordinates, connector or point power',()=>{
 const source=discovery(),shortlist=selected(source);
 for(const change of [{fetchedAt:iso(95000)},{coordinates:[4.71,47]},{sourceUrl:'https://www.data.gouv.fr/datasets/123456789012345678901234/'},{points:[{id:'point-one',connectors:['ccs'],powerKw:200}]}]){const changed={...source,stations:[{...station(),...change}]};assert.throws(()=>chargingComparisonRequest(snapshot(),shortlist,changed,0,'30',{now}));}
 const filter={...source,connector:'type2'};assert.throws(()=>chargingComparisonRequest(snapshot(),shortlist,filter,0,'30',{now}));
});
test('duplicate reported coordinates and existing trip points never create a second charging stop',()=>{
 const source=discovery(),shortlist=selected(source);assert.throws(()=>chargingComparisonRequest(snapshot(),[...shortlist,...shortlist],source,0,'30',{now}));
 const inTrip={...source,stations:[{...station(),coordinates:middle.coordinates}]};assert.throws(()=>chargingComparisonRequest(snapshot(),selected(inTrip),inTrip,0,'30',{now}));
 const samePoint={...source,stations:[station(),station('second')]};assert.throws(()=>chargingComparisonRequest(snapshot(),selected(samePoint),samePoint,0,'30',{now}));
});
test('historical roads, detached stop order, route changes, offline state and full trips reject requests',()=>{
 const source=discovery(),shortlist=selected(source);
 for(const mutate of [value=>value.historical=true,value=>value.selectedRouteId='another',value=>value.result.dataMode='sample',value=>value.result.waypoints=[],value=>value.stops=Array.from({length:8},(_,index)=>({...value.stops[0],id:String(index)}))]){const road=snapshot();mutate(road);assert.throws(()=>chargingComparisonRequest(road,shortlist,source,0,'30',{now}));}
 assert.throws(()=>chargingComparisonRequest(snapshot(),shortlist,source,0,'30',{now,online:false}));
});
test('signed driving deltas require integral nonnegative full journey legs and never a payable cost',()=>{
 const row={...response().results[0],extraDistanceMeters:-1000,extraDrivingSeconds:-60};assert.equal(chargingResultReady(row),true);
 for(const change of [{status:'unknown'},{durationSeconds:1211},{drivingBeforeStopSeconds:-1},{extraDrivingSeconds:0.5},{extraDistanceMeters:Infinity},{withinTimeLimit:'true'},{totalTripCostCents:0},{totalTripCostCents:undefined}])assert.equal(chargingResultReady({...row,...change}),false);
});
test('raw responses require exact ID bijection, canonical road source and honest threshold flags',()=>{
 const source=discovery(),shortlist=selected(source),data=response(),current=value=>chargingResponseCurrent(value,shortlist,snapshot(),source,{now});assert.equal(current(data),true);
 for(const results of [[],[...data.results,...data.results],[{...data.results[0],stationId:'foreign'}],[{...data.results[0],source:{url:'https://example.com'}}],[{...data.results[0],withinTimeLimit:false}],[{...data.results[0],fetchedAt:iso(now+1)}],[{...data.results[0],totalTripCostCents:1}]])assert.equal(current({...data,results}),false);
 assert.equal(current({...data,comparison:{scope:'cheapest-charger'}}),false);assert.equal(chargingResponseCurrent(data,shortlist,snapshot(),source,{now,maxExtraMinutes:0}),false);assert.equal(chargingResponseCurrent(data,shortlist,snapshot(),source,{now,online:false}),false);
});
test('response expiration cannot outlive road, discovery or selected station original observations',()=>{
 const source=discovery(),shortlist=selected(source),data=response();for(const quoteExpiresAt of [null,iso(now),iso(200001)])assert.equal(chargingResponseCurrent({...data,quoteExpiresAt},shortlist,snapshot(),source,{now}),false);
 const older={...source,stations:[{...station(),fetchedAt:iso(-499000)}]},road=snapshot();road.result.quoteExpiresAt=iso(800000);road.result.fetchedAt=iso(-699000);const rows=response([{...data.results[0],fetchedAt:iso(-699000)}]);rows.quoteExpiresAt=iso(101000);assert.equal(chargingResponseCurrent(rows,selected(older),road,older,{now}),true);rows.quoteExpiresAt=iso(101001);assert.equal(chargingResponseCurrent(rows,selected(older),road,older,{now}),false);
});
test('least-added driving is derived from a complete eligible set and ignores a declared provider winner',()=>{
 const first=response().results[0],second={...first,stationId:'second',extraDrivingSeconds:30,extraDistanceMeters:2000},data=response([first,second]);data.comparison.leastAddedDrivingStationId=first.stationId;assert.equal(chargingLeastAddedStationId(data),'second');
 assert.equal(chargingLeastAddedStationId({...data,status:'partial'}),null);assert.equal(chargingLeastAddedStationId(response([first,{stationId:'second',status:'unknown',totalTripCostCents:null}])),null);assert.equal(chargingLeastAddedStationId(response([{...first,withinTimeLimit:false}])),null);assert.equal(chargingLeastAddedStationId(response([first,{...second,withinTimeLimit:false}])),first.stationId);
});
test('English and French keep every short driving-only warning without quoting live compatibility or price',()=>{
 assert.deepEqual(Object.keys(chargingComparisonMessages.en).sort(),Object.keys(chargingComparisonMessages.fr).sort());assert.match(chargingComparisonMessages.en.scope,/Price, range, access, availability and charging time unconfirmed/);assert.match(chargingComparisonMessages.fr.scope,/autonomie/);assert.match(chargingComparisonMessages.en.pick,/driving/);assert.match(chargingComparisonMessages.fr.noBooking,/Aucune réservation/);
});

test('corridor comparison remains bound to its road and does not outlive the explicit source ticket',()=>{
 const input={...discovery(),searchMode:'corridor',scope:'sampled-road-areas',coverageComplete:false,sourceUrl:CHARGING_DIRECTORY_SOURCE,stationExpiresAt:iso(120000),routeId:'road'},rows=selected(input);
 assert.equal(chargingDiscoveryContext(input,{now}).expiry,120000);
 assert.equal(chargingComparisonRequest(snapshot(),rows,input,1,'30',{now}).routeId,'road');
 assert.throws(()=>chargingComparisonRequest(snapshot(),rows,{...input,routeId:'different-road'},1,'30',{now}));
 assert.equal(chargingDiscoveryContext({...input,stationExpiresAt:iso(now)},{now}),null);
 assert.equal(chargingResponseCurrent({...response(),quoteExpiresAt:iso(120000)},rows,snapshot(),input,{now}),true);
 assert.equal(chargingResponseCurrent({...response(),quoteExpiresAt:iso(120001)},rows,snapshot(),input,{now}),false);
 assert.equal(chargingResponseCurrent({...response(),quoteExpiresAt:iso(120000)},rows,snapshot(),{...input,routeId:'different-road'},{now}),false);
 for(const insertion of ['',null,undefined])assert.throws(()=>chargingComparisonRequest(snapshot(),rows,input,insertion,'30',{now}));
});

class NodeStub {
 dataset={};attrs=new Map();value='';open=false;listeners=new Map();classList={add(){}};
 getAttribute(name){return this.attrs.get(name)??null;}hasAttribute(name){return this.attrs.has(name);}setAttribute(name,value){this.attrs.set(name,value);}
 querySelectorAll(){return [];}contains(){return false;}closest(){return this;}focus(){}getBoundingClientRect(){return {top:800};}setSelectionRange(){}replaceChildren(){}
 addEventListener(name,handler){this.listeners.set(name,handler);}removeEventListener(name){this.listeners.delete(name);}emit(name,target){this.listeners.get(name)?.({target,preventDefault(){}});}
}
class InputStub extends NodeStub{}class SelectStub extends NodeStub{}class ButtonStub extends NodeStub{}class FormStub extends NodeStub{}
class ContainerStub extends NodeStub {
 closestSelector='';closest(selector){this.closestSelector=selector;return this;}
 id='test-charging';html='';nodes=new Map();focuses=[];scrolls=[];scrollTop=100;
 set innerHTML(value){this.html=value;this.nodes.clear();for(const tag of value.match(/<(?:input|select|details|div|h4|button)\b[^>]*>/g)??[]){const key=/\b(data-charging-(?:limit|insertion|panel|detour-compare|result-heading))\b/.exec(tag)?.[1];if(!key)continue;const node=tag.startsWith('<input')?new InputStub():tag.startsWith('<select')?new SelectStub():tag.startsWith('<button')?new ButtonStub():new NodeStub(),id=/data-charging-result-heading="([^"]+)"/.exec(tag)?.[1];node.value=tag.startsWith('<select')?(/<option value="([^"]*)"[^>]* selected/.exec(value)?.[1]??'0'):/value="([^"]*)"/.exec(tag)?.[1]??'';node.open=/\sopen(?:\s|>)/.test(tag);node.focus=options=>this.focuses.push({key,id,options});this.nodes.set(id?`[${key}="${id}"]`:`[${key}]`,node);}}
 get innerHTML(){return this.html;}querySelector(selector){return this.nodes.get(selector)??null;}getBoundingClientRect(){return {top:50};}scrollTo(options){this.scrolls.push(options);}
}
function uiHarness(context){
 context.mock.timers.enable({apis:['Date','setTimeout'],now});const names=['fetch','navigator','Element','HTMLElement','HTMLInputElement','HTMLSelectElement','HTMLButtonElement','HTMLFormElement','document','window'],saved=new Map(names.map(name=>[name,Object.getOwnPropertyDescriptor(globalThis,name)])),events=new EventTarget(),container=new ContainerStub();
 const globals={fetch:async()=>({ok:true,json:async()=>response()}),navigator:{onLine:true},Element:NodeStub,HTMLElement:NodeStub,HTMLInputElement:InputStub,HTMLSelectElement:SelectStub,HTMLButtonElement:ButtonStub,HTMLFormElement:FormStub,document:{activeElement:null},window:events};for(const [name,value]of Object.entries(globals))Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});events.matchMedia=()=>({matches:false});
 const controller=createChargingComparison({container,getLanguage:()=> 'en',getSnapshot:snapshot,getStations:discovery,onAddStop:()=>true});context.after(()=>{controller.destroy();for(const [name,value]of saved)if(value)Object.defineProperty(globalThis,name,value);else delete globalThis[name];});return {container,controller,events};
}
for(const reduced of [false,true])test(`explicit station selection brings insertion into the trip sheet with ${reduced?'reduced':'normal'} motion`,context=>{
 const {container,controller,events}=uiHarness(context);events.matchMedia=()=>({matches:reduced});assert.equal(controller.selectStation(station(),{requireInsertion:true}),true);assert.deepEqual(container.focuses,[{key:'data-charging-insertion',id:undefined,options:{preventScroll:true}}]);assert.deepEqual(container.scrolls,[{top:798,behavior:reduced?'auto':'smooth'}]);controller.refresh();assert.equal(container.scrolls.length,1);assert.equal(container.focuses.length,1);
});
test('successful explicit charging comparison brings the eligible Add result into view without refresh stealing focus',async context=>{
 const {container,controller}=uiHarness(context);controller.selectStation(station());container.focuses=[];container.scrolls=[];const form=new FormStub();form.setAttribute('data-charging-compare-form','');container.emit('submit',form);for(let i=0;i<12;i++)await Promise.resolve();assert.match(container.html,/data-charging-add=/);assert.deepEqual(container.focuses,[{key:'data-charging-result-heading',id:station().id,options:{preventScroll:true}}]);assert.equal(container.scrolls.length,1);controller.refresh();assert.equal(container.scrolls.length,1);
});

test('desktop charging handoff scrolls the actual sidebar rather than unbounded trip-sheet content',context=>{
 const {container,controller,events}=uiHarness(context);events.innerWidth=1440;controller.selectStation(station(),{requireInsertion:true});assert.equal(container.closestSelector,'.journey-sidebar');assert.equal(container.scrolls.length,1);
});
