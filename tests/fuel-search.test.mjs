import test from 'node:test';
import assert from 'node:assert/strict';
import {fuelSearchPoints,fuelSearchUrl,fuelStationPoint,canAddFuelStop,FUEL_SOURCE_URL,FUEL_GRADES} from '../public/fuel-search.mjs';
const origin={label:'Tour Eiffel',coordinates:[2.2945,48.8584]},destination={label:'Bellecour',coordinates:[4.832,45.757]},point={label:'Pause',coordinates:[4.82,46.2]};
const station={address:'10 rue de la Gare',city:'Dijon',postalCode:'21000',coordinates:{lon:5.02,lat:47.32},sourceUrl:FUEL_SOURCE_URL,pricePerLitre:1.999};
test('fuel areas use selected points and ordered stops without retaining route quotes',()=>{
 const input={origin:{...origin,token:'secret'},destination,stops:[{id:'a',point,priceCents:9900},{id:'b',point:{label:'bad',coordinates:[999,10]}}]};
 const result=fuelSearchPoints(input);assert.deepEqual(result,[{id:'destination',point:destination},{id:'origin',point:origin},{id:'stop:a',point}]);
 result[0].point.coordinates[0]=0;assert.equal(destination.coordinates[0],4.832);assert.doesNotMatch(JSON.stringify(result),/secret|priceCents/);
 assert.deepEqual(fuelSearchPoints(),[]);
});
test('fuel requests use bounded point precision and every explicit grade',()=>{
 for(const grade of FUEL_GRADES){const url=new URL(fuelSearchUrl(origin,grade),'http://localhost');assert.equal(url.pathname,'/api/fuel');assert.equal(url.searchParams.get('lon'),'2.29450000');assert.equal(url.searchParams.get('lat'),'48.85840000');assert.equal(url.searchParams.get('radiusKm'),'10');assert.equal(url.searchParams.get('fuel'),grade);assert.equal(url.searchParams.has('city'),false);}
 assert.throws(()=>fuelSearchUrl(origin,'kerosene'));assert.throws(()=>fuelSearchUrl(null,'E10'));assert.throws(()=>fuelSearchUrl({coordinates:[181,1]},'E10'));
 assert.equal(fuelSearchUrl(null,'E10',{sample:true}),'/api/fuel?city=lyon&fuel=E10');
});
test('fuel stop points require the public source and valid reported geometry and address',()=>{
 assert.deepEqual(fuelStationPoint(station),{label:'10 rue de la Gare 21000 Dijon',coordinates:[5.02,47.32]});
 for(const invalid of [{...station,sourceUrl:'https://fake.example/'},{...station,coordinates:null},{...station,coordinates:{lon:0,lat:91}},{...station,address:'',city:'',postalCode:''}])assert.equal(fuelStationPoint(invalid),null);
 assert.doesNotMatch(fuelStationPoint({...station,address:'47.32, 5.02',city:'',postalCode:''}).label,/47\.32/);
});
test('fuel additions protect the stop cap and avoid exact duplicate station stops',()=>{
 assert.equal(canAddFuelStop(station,[]),true);const stop={point:fuelStationPoint(station)};assert.equal(canAddFuelStop(station,[stop]),false);assert.equal(canAddFuelStop(station,Array.from({length:8},()=>({point}))),false);assert.equal(canAddFuelStop({...station,coordinates:null},[]),false);
});
test('corridor requests require a current selected provider road and carry no caller geometry',async()=>{
 const {fuelCorridorRequest}=await import('../public/fuel-search.mjs');
 const now=Date.parse('2026-10-02T12:00:00Z'),snapshot={historical:false,selectedRouteId:'road-one',origin,destination,result:{status:'ready',dataMode:'provider-reference',providerMode:'configured',quoteToken:'r'.repeat(32),fetchedAt:new Date(now).toISOString(),quoteExpiresAt:new Date(now+900000).toISOString(),routes:[{id:'road-one',geometry:{type:'LineString',coordinates:[origin.coordinates,destination.coordinates]}}]}};
 assert.deepEqual(fuelCorridorRequest(snapshot,'Gazole',{now}),{quoteToken:'r'.repeat(32),routeId:'road-one',fuel:'Gazole'});
 for(const change of [s=>s.historical=true,s=>s.historical=undefined,s=>s.selectedRouteId='missing',s=>s.result.providerMode='demo',s=>s.result.dataMode='sample',s=>s.result.quoteToken='forged',s=>s.result.fetchedAt=new Date(now+1).toISOString(),s=>s.result.quoteExpiresAt=new Date(now).toISOString(),s=>s.result.fetchedAt=new Date(now-900000).toISOString()]){const invalid=structuredClone(snapshot);change(invalid);assert.equal(fuelCorridorRequest(invalid,'E10',{now}),null);}
 assert.equal(fuelCorridorRequest(snapshot,'Kerosene',{now}),null);
});
test('fuel cost scope preserves sparse corridor provenance instead of claiming complete coverage',async()=>{
 const {fuelPriceSearchScope}=await import('../public/fuel-search.mjs');
 assert.equal(fuelPriceSearchScope({searchMode:'coordinates'}),true);
 const corridor={searchMode:'corridor',scope:'sampled-road-areas',coverageComplete:false,status:'ready'};assert.equal(fuelPriceSearchScope(corridor),true);
 for(const change of [r=>r.coverageComplete=true,r=>delete r.coverageComplete,r=>r.scope='full-road',r=>r.status='partial',r=>r.status='stale-cache']){const invalid={...corridor};change(invalid);assert.equal(fuelPriceSearchScope(invalid),false);}
});
