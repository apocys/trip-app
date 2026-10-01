import test from 'node:test';
import assert from 'node:assert/strict';
import {retainEvEnergyResults,evEnergyOptions,evEnergySourceKey,selectEvEnergySource,evEnergySourceMatches,evEnergySourceExpiry,evEnergyDraftExpiry,evEnergySessionInventory,projectEvEnergySelection,EV_ENERGY_SOURCE} from '../public/ev-energy.mjs';
import {evEnergyMessages} from '../public/ev-energy-i18n.mjs';
import {energyRequestFromDraft,journeyRequestFromDraft} from '../public/energy-plan-ui.mjs';
const now=Date.now(),iso=(offset=0)=>new Date(now+offset).toISOString(),vehicle='12345678-1234-1234-1234-123456789012',tariff='87654321-4321-4321-4321-210987654321';
const stop=()=>({id:'s1',point:{label:'TEST ONLY Charging avenue 75000 Paris',coordinates:[2.3,48.8]},kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null});
const response=()=>({status:'ready',sourceUrl:EV_ENERGY_SOURCE,sessionToken:'e'.repeat(32),sessionExpiresAt:iso(600000),sessionPoint:stop().point,sessionVehicleLabel:'TEST ONLY Vehicle 60 kWh',stationId:'ocm:1',vehicleId:vehicle,socStart:20,socEnd:70,startTimeMinutes:540,observedAt:iso(),offers:[{tariffId:tariff,name:'TEST ONLY Direct payment',currency:'EUR',startTimeMinutes:540,pointEstimates:[{plug:'ccs',powerKw:150,energyKwh:30,durationMinutes:25,sessionCents:1800,sessionEstimateAvailable:true,isAveragePrice:false,noPriceReason:null}]}]});
const records=()=>retainEvEnergyResults([],response(),{now});
const source=()=>selectEvEnergySource(evEnergyOptions(records(),stop(),'ev',{now})[0],stop(),'ev',{now});
const snapshot=()=>({selectedRouteId:'road',result:{status:'ready',dataMode:'provider-reference',quoteToken:'r'.repeat(32),quoteExpiresAt:iso(900000),waypoints:[stop().point],routes:[{id:'road'}]}});
const draft=()=>({capacity:'60',initial:'20',reserve:'5',consumption:'18',minimum:'5',timeValue:'10',maxExtra:'',mode:'equal-inventory',inventoryPrice:'',stops:[{id:'s1',pause:'0',rest:'',cost:'0',required:false,offers:[{id:'manual-1',quantity:'30',from:'12',price:'99.99',duration:'25',sourceMode:'ev-session',evSource:source(),compatible:true,eligible:true,extraCost:''}]}]});
test('EV collector accepts only fresh whole priced sessions with opaque point-bound proof',()=>{
 assert.equal(records().length,1);
 for(const mutate of [r=>r.status='unknown',r=>r.sourceUrl='https://example.com',r=>r.sessionToken='bad',r=>r.sessionExpiresAt=iso(-1),r=>r.observedAt=iso(1),r=>r.observedAt=iso(-600001),r=>r.sessionPoint=null,r=>r.vehicleId='bad',r=>r.sessionVehicleLabel='',r=>r.sessionVehicleLabel=vehicle,r=>r.offers[0].tariffId='bad',r=>r.offers[0].currency='USD',r=>r.offers[0].startTimeMinutes=541,r=>r.offers[0].pointEstimates[0].sessionEstimateAvailable=false,r=>r.offers[0].pointEstimates[0].isAveragePrice=true,r=>r.offers[0].pointEstimates[0].sessionCents=null,r=>r.offers[0].pointEstimates[0].noPriceReason='unknown',r=>r.offers[0].pointEstimates[0].energyKwh=30.0001,r=>r.offers[0].pointEstimates[0].durationMinutes=25.5,r=>r.offers[0].pointEstimates[0].plug='future-plug']){const r=response();mutate(r);assert.deepEqual(retainEvEnergyResults([],r,{now}),[]);}
});
test('selection binds exact human point, stop kind and EV unit and freezes its original source',()=>{
 const selected=source();assert.equal(evEnergySourceMatches(selected,stop(),'ev',{now}),true);assert.throws(()=>{selected.point.coordinates[0]=0;},TypeError);
 for(const changed of [{...stop(),kind:'stay'},{...stop(),point:{...stop().point,label:'Changed label'}},{...stop(),point:{...stop().point,coordinates:[2.300000001,48.8]}}])assert.equal(evEnergySourceMatches(selected,changed,'ev',{now}),false);
 assert.deepEqual(evEnergyOptions(records(),stop(),'petrol',{now}),[]);assert.deepEqual(evEnergyOptions(records(),stop(),'diesel',{now}),[]);assert.equal(evEnergySourceMatches(selected,stop(),'petrol',{now}),false);
});
test('original ten-minute expiry never extends on a cached callback or source refresh',()=>{
 const old=response();old.observedAt=iso(-590000);old.sessionExpiresAt=iso(500000);const stored=retainEvEnergyResults([],old,{now}),selected=selectEvEnergySource(evEnergyOptions(stored,stop(),'ev',{now})[0],stop(),'ev',{now});assert.equal(evEnergySourceExpiry(selected,{now}),now+10000);
 const fresh=response();fresh.offers[0].pointEstimates[0].sessionCents=900;const same=retainEvEnergyResults(stored,fresh,{now});assert.equal(same[0].sources[0].sessionCents,1800);fresh.sessionToken='n'.repeat(32);const next=retainEvEnergyResults(same,fresh,{now});assert.equal(next.length,2);assert.notEqual(evEnergySourceKey(next[1].sources[0]),evEnergySourceKey(selected));assert.equal(selected.sessionCents,1800);
 assert.equal(evEnergyDraftExpiry({stops:[{offers:[{sourceMode:'ev-session',evSource:selected}]}]},{now}),now+10000);assert.throws(()=>evEnergySourceExpiry(selected,{now:now+10000}),/ev-source/);assert.equal(evEnergyDraftExpiry(draft(),{now}),now+600000);assert.equal(evEnergyDraftExpiry({stops:[{offers:[{sourceMode:'manual'}]}]},{now}),null);
});
test('exact whole-session request sends selector proof rather than provider or retained manual money',()=>{
 const d=draft(),before=structuredClone(d),body=energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now});assert.deepEqual(body.evSessions,[{stopId:'s1',offerId:'manual-1',sessionToken:'e'.repeat(32),tariffId:tariff,plug:'ccs',powerKw:150,vehicleId:vehicle,compatible:true,eligible:true,extraCostCents:null}]);assert.deepEqual(body.stops[0].energyOffers[0],{id:'manual-1',purchaseMilliUnits:30000,fromMilliUnits:12000,durationSeconds:1500,costCents:null,unknownComponents:[]});assert.equal(body.evSessions[0].sessionCents,undefined);assert.equal(body.fuelPrices,undefined);assert.deepEqual(d,before);
 d.stops[0].offers[0].extraCost='0';assert.equal(energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now}).evSessions[0].extraCostCents,0);d.stops[0].offers[0].extraCost='2,50';assert.equal(energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now}).evSessions[0].extraCostCents,250);
});
test('capacity, exact starting Wh, whole-session quantity and duration cannot be coerced or prorated',()=>{
 const selected=source();assert.deepEqual(evEnergySessionInventory(selected,60000),{fromMilliUnits:12000,purchaseMilliUnits:30000});assert.equal(evEnergySessionInventory(selected,61000),null);assert.equal(evEnergySessionInventory({...selected,socStart:20.001},60001),null);
 for(const patch of [{quantity:'15'},{from:'12.001'},{duration:'24'},{duration:'25.5'},{compatible:false},{eligible:false},{eligible:'true'},{extraCost:'0.001'}]){const d=draft();Object.assign(d.stops[0].offers[0],patch);assert.throws(()=>energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now}));}
 for(const capacity of ['','61','59.999']){const d=draft();d.capacity=capacity;assert.throws(()=>energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now}));}
 assert.throws(()=>projectEvEnergySelection(stop(),{...draft().stops[0].offers[0],eligible:false},'ev',0,{now}),/ev-source/);
});
test('expired, relabeled, changed stop kinds and liquid conversions cannot fall back to retained manual price',()=>{
 const d=draft();assert.throws(()=>energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now:now+600000}),/ev-source/);
 for(const patch of [{kind:'stay'},{point:{...stop().point,label:'Changed label'}},{point:{label:stop().point.label,coordinates:[2.31,48.8]}}]){const changed={...stop(),...patch},snap=snapshot();snap.result.waypoints=[changed.point];assert.throws(()=>energyRequestFromDraft(snap,'ev',[changed],d,{now}),/ev-source/);}
 assert.throws(()=>energyRequestFromDraft(snapshot(),'petrol',[stop()],d,{now}),/ev-source/);d.stops[0].offers[0].sourceMode='manual';assert.equal(energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now}).stops[0].energyOffers[0].costCents,9999);
});
test('one request cannot merge session estimates from different provider vehicles',()=>{
 const d=draft(),other=structuredClone(d.stops[0].offers[0]);other.id='manual-2';other.evSource.vehicleId='11111111-1111-1111-1111-111111111111';d.stops[0].offers.push(other);assert.throws(()=>energyRequestFromDraft(snapshot(),'ev',[stop()],d,{now}),/ev-source/);
});
test('restored session assumptions preserve selector and original deadline through joint projection',()=>{
 const d=draft();Object.assign(d,{joint:true,priorContinuous:'0',priorDaily:'0',minimumBreak:'15',minimumOvernight:'480'});const context={departureDate:iso().slice(0,10),schedule:{version:1,timeZone:'Europe/Paris',departureTime:'09:00',stops:[{stopId:'s1',breakMinutes:15,nextDepartureLocal:null}]},party:{adults:2,children:0,rooms:1},preferences:{maxContinuousDrivingMinutes:120,maxDailyDrivingHours:6},stops:[stop()]};const restored=structuredClone(d),request=journeyRequestFromDraft(snapshot(),'ev',[stop()],restored,context);assert.equal(request.energy.evSessions[0].sessionToken,'e'.repeat(32));assert.equal(evEnergyDraftExpiry(restored,{now}),now+600000);assert.deepEqual(restored,d);
});
test('ambiguous duplicate tariffs and connector variants are excluded instead of silently selecting one',()=>{
 const tariffs=response();tariffs.offers.push(structuredClone(tariffs.offers[0]));assert.deepEqual(retainEvEnergyResults([],tariffs,{now}),[]);const points=response();points.offers[0].pointEstimates.push(structuredClone(points.offers[0].pointEstimates[0]));assert.deepEqual(retainEvEnergyResults([],points,{now}),[]);
});
test('collector limits tickets and point offers without retaining unsupported half-minute sessions',()=>{
 let stored=[];for(let i=0;i<25;i++){const r=response();r.sessionToken=String(i).padStart(32,'t');stored=retainEvEnergyResults(stored,r,{now});}assert.equal(stored.length,24);assert.equal(stored.some(row=>row.sessionToken==='0'.padStart(32,'t')),false);assert.deepEqual(retainEvEnergyResults(stored,null,{now:now+600000}),[]);
 const r=response();r.offers=Array.from({length:40},(_,i)=>({...r.offers[0],tariffId:`${String(i).padStart(8,'0')}-4321-4321-4321-210987654321`,pointEstimates:Array.from({length:40},(_,j)=>({...r.offers[0].pointEstimates[0],powerKw:j+1}))}));assert.equal(retainEvEnergyResults([],r,{now})[0].sources.length,40);
 assert.deepEqual(Object.keys(evEnergyMessages.en).sort(),Object.keys(evEnergyMessages.fr).sort());assert.match(evEnergyMessages.en.scope,/arrival tariff/);assert.match(evEnergyMessages.fr.scope,/aucun montant payable/i);
});
