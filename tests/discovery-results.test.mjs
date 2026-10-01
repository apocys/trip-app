import test from 'node:test';
import assert from 'node:assert/strict';
import {fuelDiscoveryMarkers,chargingDiscoveryMarkers} from '../public/discovery-results.mjs';
import {FUEL_SOURCE_URL} from '../public/fuel-search.mjs';
import {CHARGING_DIRECTORY_SOURCE} from '../public/charging-search.mjs';
const now=Date.parse('2026-10-01T12:00:00Z');
const fuel={address:'25 Rue de Paris',city:'Paris',coordinates:{lon:2.35,lat:48.85},fuel:'E10',pricePerLitre:1.789,observedAt:'2026-10-01T11:00:00Z',freshness:'reported-within-24h',stockStatus:'unconfirmed',sourceUrl:FUEL_SOURCE_URL};
test('fuel map markers preserve card order and require source-backed points without adopting sample geography',()=>{
  const list=[{...fuel,fuel:'Gazole'},{...fuel,coordinates:null},fuel,{...fuel,sourceUrl:'https://unverified.example/'}];
  assert.deepEqual(fuelDiscoveryMarkers(list,{grade:'E10',now}),[{id:'fuel:1',kind:'fuel',label:'25 Rue de Paris Paris',coordinates:[2.35,48.85],badge:'1.789 €'}]);
  assert.deepEqual(fuelDiscoveryMarkers(list,{grade:'E10',sample:true,now}),[]);
  assert.deepEqual(fuelDiscoveryMarkers([{...fuel,address:'48.85, 2.35',city:'48.86, 2.36'}],{grade:'E10',now}),[]);
  assert.equal(fuelDiscoveryMarkers(Array(100).fill(fuel),{grade:'E10',now}).length,20);
});
test('price pins omit old, future, shortage, malformed and cached prices and age without a new query',()=>{
  for(const override of [{observedAt:null},{observedAt:'invalid'},{observedAt:'2026-10-01T13:00:00Z'},{observedAt:'2026-09-29T11:00:00Z'},{freshness:'older-than-24h'},{stockStatus:'reported-shortage'},{pricePerLitre:NaN},{pricePerLitre:100},{pricePerLitre:'1.789'}])assert.equal(fuelDiscoveryMarkers([{...fuel,...override}],{grade:'E10',now})[0].badge,'');
  assert.equal(fuelDiscoveryMarkers([fuel],{grade:'E10',status:'stale-cache',now})[0].badge,'');
  assert.equal(fuelDiscoveryMarkers([fuel],{grade:'E10',now:now+86400000})[0].badge,'');
  assert.equal(fuelDiscoveryMarkers([fuel],{grade:'E10',language:'fr',now})[0].badge,'1,789 €');
});
const charger={name:'Recharge Paris',address:'25 Rue de Paris',city:'Paris',coordinates:[2.35,48.85],sourceUrl:CHARGING_DIRECTORY_SOURCE,points:[{id:'ccs',connectors:['ccs'],powerKw:22},{id:'ac',connectors:['type2'],powerKw:150}]};
test('charging power pins use the same connector points as cards and never combine unrelated power',()=>{
  assert.deepEqual(chargingDiscoveryMarkers([charger],{connector:'ccs',minPowerKw:150}),[]);
  assert.equal(chargingDiscoveryMarkers([charger],{connector:'ccs',minPowerKw:0})[0].badge,'22 kW');
  assert.equal(chargingDiscoveryMarkers([{...charger,points:[{id:'ccs',connectors:['ccs'],powerKw:null}]}],{connector:'ccs',minPowerKw:0})[0].badge,'');
  assert.deepEqual(chargingDiscoveryMarkers([{...charger,sourceUrl:'https://unverified.example/'}]),[]);
  assert.deepEqual(chargingDiscoveryMarkers([{...charger,coordinates:[181,48]}]),[]);
  assert.equal(chargingDiscoveryMarkers(Array(20).fill(charger)).length,12);
});
