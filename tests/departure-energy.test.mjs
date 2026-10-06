import test from 'node:test';
import assert from 'node:assert/strict';
import {departureEnergyForKind,departureEnergySummary,projectDepartureEnergy} from '../public/departure-energy.mjs';
import {departureEnergyMessages} from '../public/departure-energy-i18n.mjs';
const input=(overrides={})=>({kind:'diesel',mode:'units',level:'30',capacity:'60',reserve:'6',consumption:'6',...overrides});

test('departure level starts unknown and cannot become a silent full tank',()=>{
 const empty=departureEnergyForKind('diesel');assert.equal(empty.mode,'unknown');assert.equal(empty.level,'');
 assert.equal(departureEnergySummary(empty).rangeKm,null);assert.equal(projectDepartureEnergy(empty).initial,'');
 const profile=departureEnergyForKind('ev',{capacity:'72',consumption:'18',reserve:'7'});assert.equal(profile.mode,'unknown');assert.equal(projectDepartureEnergy(profile).initial,'');
});
test('fuel range is approximate usable inventory before explicit reserve, never a station proof',()=>{
 const value=departureEnergySummary(input());assert.equal(value.status,'estimated');assert.equal(value.initialMilliUnits,30000);assert.equal(value.rangeKm,400);
 assert.deepEqual(projectDepartureEnergy(input()),{capacity:'60',initial:'30',reserve:'6',consumption:'6'});
 assert.equal(departureEnergySummary(input({level:'6'})).rangeKm,0);
 assert.equal(departureEnergySummary(input({level:'5'})).status,'below-reserve');
 assert.equal(departureEnergySummary(input({level:'5'})).rangeKm,0);
});
test('fractions require declared tank capacity and preserve exact familiar gauge values',()=>{
 for(const [level,expected] of [['quarter','15'],['half','30'],['three-quarters','45'],['full','60']])assert.equal(projectDepartureEnergy(input({mode:'fraction',level})).initial,expected);
 const missing=input({mode:'fraction',level:'half',capacity:''});assert.equal(departureEnergySummary(missing).rangeKm,null);assert.equal(projectDepartureEnergy(missing).initial,'');
 assert.throws(()=>projectDepartureEnergy(input({mode:'fraction',level:'0.5'})),error=>error.fields.includes('level'));
});
test('EV SOC converts declared usable capacity conservatively and retains exact existing kWh',()=>{
 const value=input({kind:'ev',mode:'percent',level:'75',capacity:'72.5',reserve:'7',consumption:'18'});
 assert.equal(projectDepartureEnergy(value).initial,'54.375');assert.equal(departureEnergySummary(value).rangeKm,263);
 assert.equal(projectDepartureEnergy({...value,level:'0.01',capacity:'1.001',reserve:'0'}).initial,'0');
 const draft={capacity:'72',initial:'44.001',reserve:'7',consumption:'18'};
 assert.deepEqual(projectDepartureEnergy(departureEnergyForKind('ev',draft)),draft);
 assert.equal(departureEnergySummary({...value,capacity:''}).rangeKm,null);
});
test('unknown, incomplete or invalid assumptions do not provide a range',()=>{
 for(const key of ['level','capacity','reserve','consumption']){
  const value=input({[key]:''});assert.equal(departureEnergySummary(value).rangeKm,null,key);
 }
 assert.equal(departureEnergySummary(input({mode:'unknown',level:'60'})).initialMilliUnits,null);
 for(const value of [input({capacity:'0'}),input({consumption:'0'}),input({reserve:'61'}),input({level:'61'}),input({level:'-1'}),input({level:'1e2'}),input({level:'1.0001'}),input({level:30}),input({kind:'ev',mode:'percent',level:'100.01'}),input({kind:'ev',mode:'fraction',level:'half'}),input({mode:'percent',level:'50'})]){
  assert.equal(departureEnergySummary(value).rangeKm,null);assert.throws(()=>projectDepartureEnergy(value));
 }
 assert.equal(departureEnergySummary(input({reserve:'0',level:'0'})).rangeKm,0);
});
test('comma decimals and fractional inventory remain source-compatible milliunits without altering caller data',()=>{
 const value=input({capacity:'55,5',level:'20,125',reserve:'5,25',consumption:'6,5'}),before=structuredClone(value);
 assert.deepEqual(projectDepartureEnergy(value),{capacity:'55.5',initial:'20.125',reserve:'5.25',consumption:'6.5'});
 assert.equal(departureEnergySummary(value).rangeKm,228);assert.deepEqual(value,before);
 assert.equal(projectDepartureEnergy(input({mode:'fraction',level:'quarter',capacity:'55.001'})).initial,'13.75');
});
test('fuel to EV switch uses new units, no implicit reused departure amount, and EN/FR remain paired',()=>{
 const diesel=departureEnergyForKind('diesel',{initial:'30',capacity:'60'}),ev=departureEnergyForKind('ev');
 assert.equal(diesel.mode,'units');assert.equal(ev.mode,'unknown');assert.equal(ev.level,'');assert.equal(ev.capacity,'');
 assert.throws(()=>departureEnergyForKind('hybrid'),/departure-kind/);
 assert.deepEqual(Object.keys(departureEnergyMessages.en).sort(),Object.keys(departureEnergyMessages.fr).sort());
});
