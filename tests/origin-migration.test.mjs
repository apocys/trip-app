import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareOriginMigration,applyOriginMigration,MIGRATION_KEYS} from '../public/origin-migration.mjs';
const [roadKey,profileKey,favouriteKey,sampleKey]=MIGRATION_KEYS;
const memory=initial=>{const values=new Map(Object.entries(initial??{}));return {values,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};};
const profile=()=>({version:1,name:'TEST ONLY traveller',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'},preferences:{totalBudgetCents:null,maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false},providerToken:'must-strip'});
const road=()=>({id:'test-road',name:'TEST ONLY saved road',savedAt:'2026-11-03T12:00:00.000Z',preferences:{destination:'Nice',departureDate:'2026-11-10',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}},snapshot:{origin:{label:'TEST ONLY Paris',coordinates:[2.2945,48.8584]},destination:{label:'TEST ONLY Nice',coordinates:[7.2619,43.6944]},selectedRouteId:'route',result:{dataMode:'provider-reference',quoteToken:'private-ticket',routes:[{id:'route',distanceMeters:1000,durationSeconds:100,geometry:{type:'LineString',coordinates:[[2.2945,48.8584],[7.2619,43.6944]]},fuelCostCents:123,tolls:{status:'ready',costCents:999}}]}}});
const bag=value=>Object.fromEntries(MIGRATION_KEYS.map(key=>[key,value?.[key]??null]));
const prepare=(source,destination={})=>prepareOriginMigration(bag(source),bag(destination));
test('recovery reuses saved schemas and strips provider authority from historical roads',()=>{
 const source={[roadKey]:JSON.stringify([road()]),[profileKey]:JSON.stringify(profile()),[favouriteKey]:JSON.stringify({version:1,entries:[]})};
 const plan=prepare(source),target=memory();assert.equal(plan.valid,true);assert.equal(plan.entries.find(x=>x.key===roadKey).historical,true);
 const result=applyOriginMigration(plan,target);assert.equal(result.imported,3);const saved=JSON.parse(target.getItem(roadKey))[0];assert.equal(saved.snapshot.historical,true);assert.equal(saved.snapshot.result.quoteToken,undefined);assert.equal(saved.snapshot.result.routes[0].fuelCostCents,null);assert.equal(saved.snapshot.result.routes[0].tolls.costCents,null);assert.equal(JSON.parse(target.getItem(profileKey)).providerToken,undefined);assert.equal(source[roadKey].includes('private-ticket'),true);
});
test('existing destination values win and different source data is retained as a conflict',()=>{
 const original=JSON.stringify({...profile(),name:'Keep destination'}),target=memory({[profileKey]:original});
 const plan=prepare({[profileKey]:JSON.stringify(profile())},{[profileKey]:original});const result=applyOriginMigration(plan,target);assert.equal(result.conflicts,1);assert.equal(target.getItem(profileKey),original);assert.equal(result.imported,0);
});
test('malformed or excessive source blocks all writes rather than turning corrupt history into an empty list',()=>{
 for(const raw of ['{broken','[]'.repeat(2300000),'null',JSON.stringify([{}])]){
  const plan=prepare({[roadKey]:raw,[profileKey]:JSON.stringify(profile())});assert.equal(plan.valid,false);const target=memory();assert.throws(()=>applyOriginMigration(plan,target));assert.equal(target.values.size,0);
 }
 const plan=prepare({[profileKey]:JSON.stringify({...profile(),version:2})});assert.equal(plan.valid,false);
});
test('interruption can be retried without duplicates, truncation or overwriting imported records',()=>{
 const source={[roadKey]:JSON.stringify([road()]),[profileKey]:JSON.stringify(profile())},target=memory();const original=target.setItem;let calls=0;
 target.setItem=(key,value)=>{if(++calls===2)throw Error('TEST ONLY interrupted write');original(key,value);};assert.throws(()=>applyOriginMigration(prepare(source),target),/write/);assert.equal(JSON.parse(target.getItem(roadKey)).length,1);
 target.setItem=original;const result=applyOriginMigration(prepare(source,Object.fromEntries(target.values)),target);assert.equal(result.imported,1);assert.equal(result.alreadyPresent,1);assert.equal(JSON.parse(target.getItem(roadKey)).length,1);
 const again=applyOriginMigration(prepare(source,Object.fromEntries(target.values)),target);assert.equal(again.imported,0);assert.equal(again.alreadyPresent,2);
});
test('destination changes after backup preparation are refused immediately before writing',()=>{
 const plan=prepare({[profileKey]:JSON.stringify(profile())}),target=memory({[profileKey]:'do not overwrite'});assert.throws(()=>applyOriginMigration(plan,target),/changed/);assert.equal(target.getItem(profileKey),'do not overwrite');
});
test('legacy sample history is explicitly retained in backup only and no arbitrary key can be written',()=>{
 const plan=prepare({[sampleKey]:'user-customized legacy sample history'});assert.equal(plan.sampleHistoryRetained,true);assert.equal(applyOriginMigration(plan,memory()).retained,1);
 assert.throws(()=>prepareOriginMigration({...bag(),evil:'value'},bag()));
 const malicious={...prepare({[profileKey]:JSON.stringify(profile())}),entries:[{key:'evil',action:'write',value:'bad',expected:null}]};assert.throws(()=>applyOriginMigration(malicious,memory()));
});
