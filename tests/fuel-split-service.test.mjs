import test from 'node:test';
import assert from 'node:assert/strict';
import {createEnergyTripService} from '../server/energy-trip.mjs';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createApp} from '../server/app.mjs';
import {ROUTE_SOURCE} from '../server/geography.mjs';
import {FUEL_SOURCE} from '../server/fuel.mjs';
const clock=Date.now(),iso=ms=>new Date(clock+ms).toISOString(),clone=value=>structuredClone(value);
function fixture(){const origin={label:'TEST ONLY Origin',coordinates:[2,48]},destination={label:'TEST ONLY Destination',coordinates:[3,48]},waypoints=[{label:'TEST ONLY First station',coordinates:[2.2,48]},{label:'TEST ONLY Second station',coordinates:[2.6,48]}],request={origin,destination,waypoints},legs=[50000,100000,150000].map(distanceMeters=>({distanceMeters,durationSeconds:1000})),route={id:'road',distanceMeters:300000,durationSeconds:3000,legs,geometry:{type:'LineString',coordinates:[origin,...waypoints,destination].map(p=>p.coordinates)}};const entry={request,routes:[route],result:{status:'ready',...clone(request),routes:[clone(route)],dataMode:'provider-reference',providerMode:'reference',source:ROUTE_SOURCE,fetchedAt:iso(0)},expiresAt:clock+900000},fuelPrices=waypoints.map((_,i)=>({stopId:'stop-'+i,offerId:'buy',fuelToken:'f'.repeat(32),stationId:'station-'+i,fuel:'E10',compatible:true,extraCostCents:i?0:null}));const raw={quoteToken:'r'.repeat(32),routeIds:['road'],vehicle:{kind:'petrol',capacityMilliUnits:55000,initialMilliUnits:12000,reserveMilliUnits:5000,consumptionMilliUnitsPer100Km:8000},stops:waypoints.map((point,i)=>({id:'stop-'+i,point,elapsedSeconds:0,costs:[{id:'other-stop',cents:0}],energyRequired:true,energyOffers:[{id:'buy',purchaseMilliUnits:1,fromMilliUnits:null,durationSeconds:300,costCents:null,unknownComponents:[]}]})),terminal:{minimumMilliUnits:5000,comparisonMode:'equal-inventory',inventoryPriceMilliEurosPerUnit:null},ranking:{valueOfTimeCentsPerHour:0,maxExtraSeconds:null},fuelPrices};let time=clock,calls=0;const options={now:()=>time,getRouteEntry:()=>entry,resolveFuelPrice:selection=>{calls++;return {status:'ready',stationId:selection.stationId,fuel:'E10',priceMilliEurosPerLitre:selection.stationId==='station-0'?1999:2199,observedAt:iso(-1000),fetchedAt:iso(0),quoteExpiresAt:iso(30000),source:{url:FUEL_SOURCE}};}};return {raw,entry,options,setClock:v=>{time=v;},calls:()=>calls,api:()=>createEnergyTripService(options)};}
function multiFixture(count=3){
 const f=fixture(),template=f.raw.stops[0],price=f.raw.fuelPrices[0];
 f.raw.stops=Array.from({length:count},(_,i)=>({...clone(template),id:'stop-'+i,point:{label:'TEST ONLY Station '+(i+1),coordinates:[2+(i+1)/(count+1),48]}}));
 f.raw.fuelPrices=f.raw.stops.map((stop,i)=>({...clone(price),stopId:stop.id,stationId:'station-'+i,extraCostCents:i?0:null}));
 f.raw.vehicle={kind:'petrol',capacityMilliUnits:40,initialMilliUnits:20,reserveMilliUnits:5,consumptionMilliUnitsPer100Km:1000};
 f.raw.terminal.minimumMilliUnits=5;
 rebuildRoad(f);
 return f;
}
function rebuildRoad(f,distanceMeters=1000){
 const waypoints=f.raw.stops.map(stop=>clone(stop.point)),request={...f.entry.request,waypoints};
 const legs=Array.from({length:waypoints.length+1},()=>({distanceMeters,durationSeconds:1000}));
 const route={...f.entry.routes[0],distanceMeters:distanceMeters*legs.length,durationSeconds:1000*legs.length,legs,geometry:{type:'LineString',coordinates:[request.origin,...waypoints,request.destination].map(point=>point.coordinates)}};
 f.entry.request=request;f.entry.routes=[route];f.entry.result={...f.entry.result,...clone(request),routes:[clone(route)]};
}
test('private prices generate exact two quantities and actual quantity repricing keeps unknown fees and original deadline',()=>{const f=fixture(),before=clone(f.raw);assert.equal(typeof f.api().fuelPurchasePlan,'function');const result=f.api().fuelPurchasePlan(f.raw);assert.equal(result.status,'ready');assert.equal(result.quoteToken,f.raw.quoteToken);assert.equal(result.routeId,'road');assert.deepEqual(result.vehicle,f.raw.vehicle);assert.equal(result.quoteExpiresAt,iso(30000));assert.equal(result.purchases.length,2);assert.equal(result.purchases.reduce((s,p)=>s+p.purchaseMilliUnits,0),17000);assert.equal(result.totalPumpCostCents,result.purchases.reduce((s,p)=>s+p.pumpCostCents,0));assert.equal(result.fuelPrices[0].purchaseMilliUnits,result.purchases[0].purchaseMilliUnits);assert.ok(result.fuelPrices[0].unknownComponents.includes('extra-cost'));assert.equal(result.terminalMilliUnits,5000);assert.equal(result.payableQuote,false);assert.equal(result.fullProductReady,false);assert.deepEqual(f.raw,before);assert.doesNotMatch(JSON.stringify(result),/coordinates|geometry|fuelToken/);assert.equal(f.calls(),4);});
test('unsupported quantity seeds routes grades duplicate sources or offers fail before local resolvers',()=>{for(const edit of [r=>r.routeIds.push('other'),r=>r.vehicle.kind='ev',r=>r.terminal.comparisonMode='explicit-inventory-value',r=>r.stops[0].energyOffers[0].purchaseMilliUnits=2,r=>r.stops[0].energyRequired=false,r=>r.stops[0].energyOffers[0].costCents=1,r=>r.stops[0].energyOffers.push(clone(r.stops[0].energyOffers[0])),r=>r.fuelPrices.pop(),r=>r.fuelPrices[1].stationId=r.fuelPrices[0].stationId,r=>r.fuelPrices[0].priceMilliEurosPerLitre=1]){const f=fixture();edit(f.raw);assert.throws(()=>f.api().fuelPurchasePlan(f.raw),e=>e.code==='INVALID_PROVIDER_REQUEST');assert.equal(f.calls(),0);}});
test('unknown changed or expired evidence fails unavailable without partial purchase publication',()=>{for(const mode of ['unknown','changed','expiry']){const f=fixture(),resolve=f.options.resolveFuelPrice;let count=0;f.options.resolveFuelPrice=selection=>{count++;const result=resolve(selection);if(mode==='unknown')return {status:'unknown'};if(mode==='changed'&&count>2)result.priceMilliEurosPerLitre++;if(mode==='expiry'&&count===3)f.setClock(clock+30000);return result;};const result=f.api().fuelPurchasePlan(f.raw);assert.equal(result.status,'unavailable');assert.equal(result.purchases,undefined);}});
test('infeasible two-positive-fill routes fail unavailable and repricing never renews source life',()=>{const f=fixture();f.raw.vehicle.initialMilliUnits=50000;assert.equal(f.api().fuelPurchasePlan(f.raw).status,'unavailable');const renewed=fixture(),resolve=renewed.options.resolveFuelPrice;let count=0;renewed.options.resolveFuelPrice=selection=>{const result=resolve(selection);if(++count>2)result.quoteExpiresAt=iso(60000);return result;};assert.equal(renewed.api().fuelPurchasePlan(renewed.raw).quoteExpiresAt,iso(30000));});
test('HTTP route uses normal origin method JSON size and API rate guards; exact math alias exposes no other shared files',async()=>{const f=fixture(),liveServices=createLiveTripServices({env:{},now:()=>clock});const api=f.api();liveServices.fuelPurchasePlan=raw=>api.fuelPurchasePlan(raw);const server=createApp({env:{},now:()=>clock,liveServices,apiLimit:20});await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve()));const base='http://127.0.0.1:'+server.address().port,post=(path,body,headers={})=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});try{assert.equal((await post('/api/fuel-purchase-plan',f.raw)).status,200);assert.equal((await fetch(base+'/api/fuel-purchase-plan')).status,405);assert.equal((await post('/api/fuel-purchase-plan?price=1',f.raw)).status,400);assert.equal((await post('/api/fuel-purchase-plan',f.raw,{'content-type':'text/plain'})).status,415);assert.equal((await post('/api/fuel-purchase-plan',f.raw,{origin:'https://foreign.example'})).status,403);assert.equal((await post('/api/fuel-purchase-plan',{padding:'x'.repeat(16384)})).status,413);const math=await fetch(base+'/shared/fuel-split.mjs');assert.equal(math.status,200);assert.match(await math.text(),/export function optimizeTwoFuelPurchases/);for(const name of ['/shared/planner.mjs','/shared/energy-itinerary.mjs','/shared/fuel-split.mjs/../planner.mjs'])assert.ok([403,404].includes((await fetch(base+name)).status));}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}});

test('actual-quantity fee bound and changed private route fail closed without renewed quotes',()=>{
 const fees=fixture();fees.raw.fuelPrices[0].extraCostCents=1000000000;assert.equal(fees.api().fuelPurchasePlan(fees.raw).status,'unavailable');
 const changing=fixture(),get=changing.options.getRouteEntry;let reads=0;changing.options.getRouteEntry=()=>{const entry=clone(get());if(++reads===2){entry.routes[0].legs[2].distanceMeters++;entry.routes[0].distanceMeters++;entry.result.routes=clone(entry.routes);}return entry;};const changed=changing.api().fuelPurchasePlan(changing.raw);assert.equal(changed.status,'unavailable');assert.equal(changed.reason,'road-evidence-changed');
 const renewed=fixture(),resolve=renewed.options.resolveFuelPrice;let count=0;renewed.options.resolveFuelPrice=selection=>{const value=resolve(selection);if(++count>2)value.quoteExpiresAt=iso(60000);return value;};const result=renewed.api().fuelPurchasePlan(renewed.raw);assert.equal(result.quoteExpiresAt,iso(30000));assert.ok(result.fuelPrices.every(row=>row.quoteExpiresAt===iso(30000)));
});
test('malformed profile costs and hidden authority fail before a source lookup',()=>{
 for(const edit of [raw=>raw.vehicle.capacityMilliUnits=0,raw=>raw.stops[0].costs.push({id:'bad',cents:-1}),raw=>raw.terminal.minimumMilliUnits=Infinity,raw=>Object.defineProperty(raw.vehicle,'secret',{value:1})]){const f=fixture();let lookups=0;f.options.getRouteEntry=()=>{lookups++;return f.entry;};edit(f.raw);assert.throws(()=>f.api().fuelPurchasePlan(f.raw),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(lookups,0);assert.equal(f.calls(),0);}
});
test('new quantity endpoint shares the global bounded API rate limit',async()=>{const server=createApp({env:{},apiLimit:1});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port+'/api/fuel-purchase-plan';try{assert.equal((await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,400);const blocked=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:'{}'});assert.equal(blocked.status,429);assert.equal(blocked.headers.get('retry-after'),'60');}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}});

test('three through eight selected stations reprice every positive quantity and retain fixed terminal inventory',()=>{
 for(const count of [3,4,8]){
  const f=multiFixture(count),before=clone(f.raw),result=f.api().fuelPurchasePlan(f.raw);
  assert.equal(result.status,'ready');assert.equal(result.pricingScope,'selected-stops-reported-pump-estimate');
  assert.equal(result.purchases.length,count);assert.equal(f.calls(),count*2);
  assert.equal(result.purchases.reduce((sum,row)=>sum+row.purchaseMilliUnits,0),(count+1)*10+5-20);
  assert.ok(result.purchases.every(row=>row.purchaseMilliUnits>0));
  assert.deepEqual(result.purchases.map(row=>row.stopId),f.raw.stops.map(stop=>stop.id));
  assert.equal(result.terminalMilliUnits,5);assert.equal(result.search.complete,true);assert.equal(result.search.algorithm,'integer-residue-dp');
  assert.ok(result.search.evaluatedStates<=1000000);
  for(const [index,row]of result.fuelPrices.entries()){assert.equal(row.purchaseMilliUnits,result.purchases[index].purchaseMilliUnits);assert.equal(row.pumpCostCents,result.purchases[index].pumpCostCents);assert.equal(row.quoteExpiresAt,iso(30000));}
  assert.deepEqual(result.fuelPrices[0].unknownComponents,['extra-cost']);assert.deepEqual(f.raw,before);
  assert.doesNotMatch(JSON.stringify(result),/coordinates|geometry|fuelToken/);
 }
});
test('ordered fuel purchases preserve intervening stays and match unordered private price selections by identity',()=>{
 const f=multiFixture(),stay={id:'night',point:{label:'TEST ONLY Overnight address',coordinates:[2.4,48]},elapsedSeconds:28800,costs:[{id:'stay',cents:7500}],energyRequired:false,energyOffers:[]};
 f.raw.stops.splice(1,0,stay);f.raw.fuelPrices.reverse();rebuildRoad(f);
 const before=clone(f.raw),result=f.api().fuelPurchasePlan(f.raw);
 assert.equal(result.status,'ready');assert.deepEqual(result.purchases.map(row=>row.stopId),['stop-0','stop-1','stop-2']);
 assert.equal(result.purchases.reduce((sum,row)=>sum+row.purchaseMilliUnits,0),35);assert.deepEqual(f.raw,before);
});
test('multi-station source changes and mid-repricing expiry never publish partial purchases',()=>{
 for(const mode of ['unknown','changed','expiry']){
  const f=multiFixture(),resolve=f.options.resolveFuelPrice;let reads=0;
  f.options.resolveFuelPrice=selection=>{const result=resolve(selection);reads++;if(mode==='unknown'&&reads===2)return {status:'unknown'};if(mode==='changed'&&reads===5)result.priceMilliEurosPerLitre++;if(mode==='expiry'&&reads===5)f.setClock(clock+30000);return result;};
  const result=f.api().fuelPurchasePlan(f.raw);assert.equal(result.status,'unavailable');assert.equal(result.purchases,undefined);
 }
});
test('multi-station exhaustive state bound is an explicit unavailable result without quantity repricing',()=>{
 const f=multiFixture();f.raw.vehicle={kind:'petrol',capacityMilliUnits:1000000000,initialMilliUnits:300000000,reserveMilliUnits:1000000,consumptionMilliUnitsPer100Km:2000000};f.raw.terminal.minimumMilliUnits=1000000;rebuildRoad(f,10000000);
 const result=f.api().fuelPurchasePlan(f.raw);assert.equal(result.status,'unavailable');assert.equal(result.reason,'search-limit');assert.equal(result.purchases,undefined);assert.equal(f.calls(),3);
});
test('extra offers duplicate stations and excess waypoint counts fail before private evidence lookup',()=>{
 for(const edit of [raw=>raw.stops[0].energyOffers.push({...clone(raw.stops[0].energyOffers[0]),id:'other'}),raw=>raw.fuelPrices[2].stationId=raw.fuelPrices[0].stationId,raw=>raw.fuelPrices.pop(),raw=>raw.stops[2].energyRequired=false,raw=>{raw.stops.splice(1);raw.fuelPrices.splice(1);}]){
  const f=multiFixture();edit(f.raw);assert.throws(()=>f.api().fuelPurchasePlan(f.raw),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(f.calls(),0);
 }
 const f=multiFixture(9);assert.throws(()=>f.api().fuelPurchasePlan(f.raw),error=>error.code==='INVALID_PROVIDER_REQUEST');assert.equal(f.calls(),0);
});
test('multi-station quantity repricing clamps each source lifetime and rejects a changed road',()=>{
 const f=multiFixture(),resolve=f.options.resolveFuelPrice;let reads=0;
 f.options.resolveFuelPrice=selection=>{const result=resolve(selection);result.quoteExpiresAt=iso(++reads<=3?20000+reads*1000:60000);return result;};
 const result=f.api().fuelPurchasePlan(f.raw);assert.equal(result.status,'ready');assert.equal(result.quoteExpiresAt,iso(21000));assert.deepEqual(result.fuelPrices.map(row=>row.quoteExpiresAt),[iso(21000),iso(22000),iso(23000)]);
 const changing=multiFixture(),get=changing.options.getRouteEntry;let roads=0;
 changing.options.getRouteEntry=()=>{const entry=clone(get());if(++roads===2){entry.routes[0].legs[3].distanceMeters++;entry.routes[0].distanceMeters++;entry.result.routes=clone(entry.routes);}return entry;};
 const unavailable=changing.api().fuelPurchasePlan(changing.raw);assert.equal(unavailable.status,'unavailable');assert.equal(unavailable.reason,'road-evidence-changed');assert.equal(unavailable.purchases,undefined);
});
test('HTTP multi-station purchase plan exposes only its exact shared arithmetic alias',async()=>{
 const f=multiFixture(),liveServices=createLiveTripServices({env:{},now:()=>clock}),api=f.api();liveServices.fuelPurchasePlan=raw=>api.fuelPurchasePlan(raw);
 const server=createApp({env:{},now:()=>clock,liveServices});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+server.address().port;
 try{
  const response=await fetch(base+'/api/fuel-purchase-plan',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(f.raw)});assert.equal(response.status,200);const result=await response.json();assert.equal(result.status,'ready');assert.equal(result.purchases.length,3);
  for(const method of ['GET','HEAD']){const math=await fetch(base+'/shared/fuel-purchases.mjs',{method});assert.equal(math.status,200);assert.match(math.headers.get('content-type'),/javascript/);if(method==='GET')assert.match(await math.text(),/export function optimizeFuelPurchases/);}
  for(const name of ['/shared/energy-itinerary.mjs','/shared/planner.mjs','/shared/fuel-purchases.mjs/../energy-itinerary.mjs','/shared/%66uel-purchases.mjs'])assert.ok([403,404].includes((await fetch(base+name)).status));
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
