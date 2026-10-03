import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTravellerProfile,readTravellerProfile,saveTravellerProfile,clearTravellerProfile} from '../public/traveller-profiles.mjs';
import {energyRequestFromDraft} from '../public/energy-plan-ui.mjs';
import {defaultMealPreferences} from '../public/meal-agenda.mjs';

const key='miloroute.traveller-profile.v1';
const profile=()=>({name:'  Family  ',party:{adults:2,children:1,rooms:1},vehicle:{kind:'petrol',energy:{capacity:'055,500',reserve:'005.000',consumption:'6,500',minimum:'5.5',timeValue:'10,50',maxExtra:'00030'}},preferences:{totalBudgetCents:null,maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:['vegetarian'],requiredAmenities:['parking','petFriendly'],requireEvCharging:false}});
function memory(value){const values=new Map(value===undefined?[]:[[key,value]]);return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};}

test('profile normalizes current form input into a detached versioned allowlist',()=>{
 const input=profile(),normalized=normalizeTravellerProfile(input);
 assert.equal(normalized.version,1);assert.equal(normalized.name,'Family');
 assert.deepEqual(normalized.vehicle.energy,{capacity:'55.5',reserve:'5',consumption:'6.5',minimum:'5.5',timeValue:'10.5',maxExtra:'30'});
 input.party.adults=6;input.preferences.requiredAmenities.push('stepFreeAccess');assert.equal(normalized.party.adults,2);assert.equal(normalized.preferences.requiredAmenities.length,2);
 assert.deepEqual(normalizeTravellerProfile(normalized),normalized);
});
test('only persistent preferences survive; trip positions, offers and secrets do not',()=>{
 const input=profile();Object.assign(input,{coordinates:[2,48],route:{provider:'private'},departureDate:'2026-10-04',credentials:{token:'secret'},membership:'private'});
 Object.assign(input.party,{addresses:['private']});Object.assign(input.vehicle,{initial:80,memberships:['secret'],providerData:{id:'private'}});
 Object.assign(input.vehicle.energy,{initial:'40',inventoryPrice:'2',offers:[{token:'secret'}],stops:[{coordinates:[2,48]}]});
 Object.assign(input.preferences,{departureTime:'09:00',currentUIstep:3,selectedStays:[{providerData:'secret'}]});
 const expected=normalizeTravellerProfile(profile());assert.deepEqual(normalizeTravellerProfile(input),expected);
 const storage=memory();assert.equal(saveTravellerProfile(input,storage),true);assert.deepEqual(JSON.parse(storage.values.get(key)),expected);assert.equal(storage.values.size,1);
});
test('energy can be absent or incomplete without inventing vehicle assumptions',()=>{
 const input=profile();delete input.vehicle.energy;assert.deepEqual(normalizeTravellerProfile(input).vehicle,{kind:'petrol'});
 input.vehicle.energy={reserve:'3'};assert.deepEqual(normalizeTravellerProfile(input).vehicle.energy,{capacity:'',reserve:'3',consumption:'',minimum:'',timeValue:'',maxExtra:''});
 input.vehicle.energy={capacity:' ',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:''};assert.equal(normalizeTravellerProfile(input).vehicle.energy.capacity,'');
 for(const kind of ['petrol','diesel','ev']){input.vehicle.kind=kind;assert.equal(normalizeTravellerProfile(input).vehicle.kind,kind);}
});
test('vehicle quantities retain exact canonical decimal precision and valid boundaries',()=>{
 const input=profile();input.vehicle.energy={capacity:'1000000',reserve:'1000000',consumption:'0.001',minimum:'1000000',timeValue:'100000',maxExtra:'525600'};
 assert.deepEqual(normalizeTravellerProfile(input).vehicle.energy,input.vehicle.energy);
 for(const [field,values] of Object.entries({capacity:['0','1000000.001','1.0001','1e3','-1','.1'],reserve:['1000000.001','-1'],consumption:['0','2000.001','1.0001'],minimum:['1000000.001','-1'],timeValue:['100000.01','0.001','1e3'],maxExtra:['525601','1.0','-1','1e2']}))for(const value of values){const invalid=structuredClone(input);invalid.vehicle.energy[field]=value;assert.throws(()=>normalizeTravellerProfile(invalid),TypeError,`${field}:${value}`);}
 input.vehicle.energy.capacity='5';input.vehicle.energy.reserve='5.001';assert.throws(()=>normalizeTravellerProfile(input),TypeError);
 input.vehicle.energy.reserve='5';input.vehicle.energy.minimum='5.001';assert.throws(()=>normalizeTravellerProfile(input),TypeError);
 input.vehicle.energy.minimum='0';input.vehicle.energy.timeValue='0';input.vehicle.energy.maxExtra='0';assert.equal(normalizeTravellerProfile(input).vehicle.energy.minimum,'0');
 for(const value of [null,5,{},[],true]){input.vehicle.energy.capacity=value;assert.throws(()=>normalizeTravellerProfile(input),TypeError);}
});
test('saved baseline maxima are accepted by the actual planner and one scaled unit over never overwrites',()=>{
 const input=profile();input.vehicle.energy={capacity:'1000000',reserve:'1000000',consumption:'2000',minimum:'1000000',timeValue:'100000',maxExtra:'525600'};
 const storage=memory();assert.equal(saveTravellerProfile(input,storage),true);const saved=readTravellerProfile(storage);
 const snapshot={historical:false,result:{dataMode:'provider-reference',quoteToken:'test-road-ticket',routes:[{id:'test-road'}],waypoints:[]}};
 const request=energyRequestFromDraft(snapshot,saved.vehicle.kind,[],{...saved.vehicle.energy,initial:'1000000',mode:'equal-inventory',stops:[]});
 assert.equal(request.vehicle.capacityMilliUnits,1000000000);assert.equal(request.vehicle.consumptionMilliUnitsPer100Km,2000000);assert.equal(request.ranking.valueOfTimeCentsPerHour,10000000);
 const original=storage.values.get(key);
 for(const [field,value]of [['consumption','2000.001'],['timeValue','100000.01']]){const invalid=structuredClone(input);invalid.vehicle.energy[field]=value;assert.throws(()=>normalizeTravellerProfile(invalid),TypeError);assert.equal(saveTravellerProfile(invalid,storage),false);assert.equal(storage.values.get(key),original);}
});
test('party and preferences accept form boundaries and reject unsupported ranges',()=>{
 const input=profile();Object.assign(input.party,{adults:6,children:4,rooms:3});Object.assign(input.preferences,{totalBudgetCents:10000000,maxDailyDrivingHours:9,maxContinuousDrivingMinutes:150,overnightBudgetCents:100000,foodPreferences:['glutenFree'],requiredAmenities:['parking','petFriendly','stepFreeAccess'],requireEvCharging:true});assert.doesNotThrow(()=>normalizeTravellerProfile(input));
 for(const [group,field,values]of [['party','adults',[0,7,1.5,'2']],['party','children',[-1,5,1.5]],['party','rooms',[0,4]],['preferences','totalBudgetCents',[-1,10000001,1.5,'100']],['preferences','maxDailyDrivingHours',[3.5,9.5,6.25,'6']],['preferences','maxContinuousDrivingMinutes',[89,119,151,'120']],['preferences','overnightBudgetCents',[3999,100001,14200,'14000']],['preferences','requireEvCharging',[1,'true',null]]])for(const value of values){const invalid=structuredClone(input);invalid[group][field]=value;assert.throws(()=>normalizeTravellerProfile(invalid),TypeError,`${field}:${value}`);}
 Object.assign(input.party,{adults:1,children:0,rooms:1});Object.assign(input.preferences,{totalBudgetCents:0,maxDailyDrivingHours:4,maxContinuousDrivingMinutes:90,overnightBudgetCents:4000});assert.doesNotThrow(()=>normalizeTravellerProfile(input));
 for(const food of ['vegetarian','vegan','halal','glutenFree']){input.preferences.foodPreferences=[food];assert.doesNotThrow(()=>normalizeTravellerProfile(input));}
 for(const field of ['foodPreferences','requiredAmenities'])for(const value of [null,'parking',['unsupported'],field==='foodPreferences'?['vegan','halal']:['parking','parking']]){const invalid=structuredClone(input);invalid.preferences[field]=value;assert.throws(()=>normalizeTravellerProfile(invalid),TypeError);}
 for(const field of ['foodPreferences','requiredAmenities']){const invalid=structuredClone(input);invalid.preferences[field]=Array(1);assert.throws(()=>normalizeTravellerProfile(invalid),TypeError);}
});
test('invalid names, missing structures and future versions fail explicitly',()=>{
 for(const name of ['', '   ','x'.repeat(51),'bad\u0000name','bad\nname',5]){const input=profile();input.name=name;assert.throws(()=>normalizeTravellerProfile(input),TypeError);}
 const input=profile();input.name='é'.repeat(50);assert.doesNotThrow(()=>normalizeTravellerProfile(input));
 for(const value of [null,[],true,{}, {...profile(),version:2},{...profile(),vehicle:{kind:'hydrogen'}},{...profile(),vehicle:{kind:'ev',energy:null}}])assert.throws(()=>normalizeTravellerProfile(value),TypeError);
 for(const field of ['party','vehicle','preferences']){const invalid=profile();delete invalid[field];assert.throws(()=>normalizeTravellerProfile(invalid),TypeError);}
});
test('stored profiles roundtrip and corrupt, oversized or unknown versions are ignored',()=>{
 const storage=memory();assert.equal(readTravellerProfile(storage),null);assert.equal(saveTravellerProfile(profile(),storage),true);assert.deepEqual(readTravellerProfile(storage),normalizeTravellerProfile(profile()));
 for(const raw of ['', '{broken', 'null', '[]', JSON.stringify(profile()), JSON.stringify({...profile(),version:2}), JSON.stringify({...profile(),version:1,party:{adults:0}}),' '.repeat(65537)]){storage.values.set(key,raw);assert.equal(readTravellerProfile(storage),null);}
 storage.values.set(key,JSON.stringify({...profile(),version:1,secret:'do not persist'}));assert.equal(readTravellerProfile(storage).secret,undefined);
});
test('invalid saves never overwrite existing profile and deletion only touches owned key',()=>{
 const storage=memory();saveTravellerProfile(profile(),storage);const original=storage.values.get(key);assert.equal(saveTravellerProfile({...profile(),name:''},storage),false);assert.equal(storage.values.get(key),original);
 storage.values.set('other-data','retain');assert.equal(clearTravellerProfile(storage),true);assert.equal(readTravellerProfile(storage),null);assert.equal(storage.values.get('other-data'),'retain');assert.equal(clearTravellerProfile(storage),true);
});
test('storage denial, quota exhaustion and unavailable storage fail safely',()=>{
 for(const storage of [null,{}, {getItem(){throw new Error('denied');},setItem(){throw new Error('quota');},removeItem(){throw new Error('denied');}}]){assert.equal(readTravellerProfile(storage),null);assert.equal(saveTravellerProfile(profile(),storage),false);assert.equal(clearTravellerProfile(storage),false);}
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw new Error('denied getter');}});
 try{assert.equal(readTravellerProfile(),null);assert.equal(saveTravellerProfile(profile()),false);assert.equal(clearTravellerProfile(),false);}finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else delete globalThis.localStorage;}
});
test('optional reusable defaults roundtrip without dating meals or expanding the legacy shape',()=>{
 const legacy=normalizeTravellerProfile(profile());assert.deepEqual(Object.keys(legacy),['version','name','party','vehicle','preferences']);assert.equal(Object.hasOwn(legacy.vehicle,'fuelGrade'),false);assert.equal(Object.hasOwn(legacy.vehicle,'charging'),false);
 const input=profile();input.vehicle.fuelGrade='SP98';input.mealPreferences=defaultMealPreferences();input.driverRest={minimumBreakMinutes:null,minimumOvernightRestMinutes:1440};
 const normalized=normalizeTravellerProfile(input);assert.equal(normalized.vehicle.fuelGrade,'SP98');assert.deepEqual(normalized.mealPreferences,input.mealPreferences);assert.deepEqual(normalized.driverRest,input.driverRest);
 input.mealPreferences.lunch.start='11:00';input.driverRest.minimumBreakMinutes=15;assert.equal(normalized.mealPreferences.lunch.start,'12:00');assert.equal(normalized.driverRest.minimumBreakMinutes,null);
 const storage=memory();assert.equal(saveTravellerProfile(normalized,storage),true);assert.deepEqual(readTravellerProfile(storage),normalized);
});
test('fuel grades bind supported vehicle kind and incompatible or unsupported grades cannot overwrite a profile',()=>{
 const storage=memory();saveTravellerProfile(profile(),storage);const before=storage.values.get(key);
 for(const [kind,grades]of [['petrol',['E10','E85','SP95','SP98']],['diesel',['Gazole']]])for(const grade of grades){const input=profile();input.vehicle.kind=kind;input.vehicle.fuelGrade=grade;assert.equal(normalizeTravellerProfile(input).vehicle.fuelGrade,grade);}
 for(const [kind,grade]of [['ev','E10'],['diesel','E10'],['petrol','Gazole'],['petrol','GPLc'],['diesel','GPLc'],['petrol','e10'],['petrol',null]]){const input=profile();input.vehicle.kind=kind;input.vehicle.fuelGrade=grade;assert.throws(()=>normalizeTravellerProfile(input),TypeError);assert.equal(saveTravellerProfile(input,storage),false);assert.equal(storage.values.get(key),before);}
});
test('EV directory filter defaults retain exact supported enums while rejecting non-EV or malformed filters',()=>{
 for(const connector of ['any','ccs','type2','chademo','domestic','other'])for(const minPowerKw of [0,22,50,150,350]){const input=profile();input.vehicle.kind='ev';input.vehicle.charging={connector,minPowerKw};assert.deepEqual(normalizeTravellerProfile(input).vehicle.charging,input.vehicle.charging);}
 for(const charging of [null,[],{}, {connector:'nacs',minPowerKw:50},{connector:'ccs',minPowerKw:100},{connector:'ccs',minPowerKw:'50'}]){const input=profile();input.vehicle.kind='ev';input.vehicle.charging=charging;assert.throws(()=>normalizeTravellerProfile(input),TypeError);}
 const petrol=profile();petrol.vehicle.charging={connector:'ccs',minPowerKw:50};assert.throws(()=>normalizeTravellerProfile(petrol),TypeError);
});
test('rest defaults preserve explicit unknown and enforce consumer minute boundaries with a privacy projection',()=>{
 for(const minimumBreakMinutes of [null,1,1440])for(const minimumOvernightRestMinutes of [null,1,1440]){const input=profile();input.driverRest={minimumBreakMinutes,minimumOvernightRestMinutes};assert.deepEqual(normalizeTravellerProfile(input).driverRest,input.driverRest);}
 for(const field of ['minimumBreakMinutes','minimumOvernightRestMinutes'])for(const value of [undefined,0,1441,-1,0.5,'15',Infinity]){const input=profile();input.driverRest={minimumBreakMinutes:15,minimumOvernightRestMinutes:480};input.driverRest[field]=value;assert.throws(()=>normalizeTravellerProfile(input),TypeError);}
 const input=profile();input.vehicle.kind='ev';input.vehicle.charging={connector:'ccs',minPowerKw:50,vehicleId:'private',memberships:['secret'],quoteToken:'private',sourceOffers:[],socStart:20};input.driverRest={minimumBreakMinutes:15,minimumOvernightRestMinutes:null,priorContinuous:60,initialDailyDrivingSeconds:100,point:{coordinates:[2,48]}};input.mealPreferences=defaultMealPreferences();input.meals={version:1,meals:[{localDate:'2026-10-03',stopId:'private'}]};
 const result=normalizeTravellerProfile(input);assert.deepEqual(result.vehicle.charging,{connector:'ccs',minPowerKw:50});assert.deepEqual(result.driverRest,{minimumBreakMinutes:15,minimumOvernightRestMinutes:null});assert.equal(Object.hasOwn(result,'meals'),false);assert.doesNotMatch(JSON.stringify(result),/quoteToken|sourceOffers|vehicleId|memberships|socStart|priorContinuous|initialDaily|coordinates|localDate|stopId/);
 for(const mutate of [m=>m.minimumMinutes=14,m=>m.minimumMinutes=181,m=>m.lunch.end=m.lunch.start,m=>m.dinner.start='25:00',m=>m.lunch.mode='automatic']){const bad=profile();bad.mealPreferences=defaultMealPreferences();mutate(bad.mealPreferences);assert.throws(()=>normalizeTravellerProfile(bad),TypeError);}
});
