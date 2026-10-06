import test from 'node:test';
import assert from 'node:assert/strict';
import {PERSONAL_STOPS_STORAGE_KEY,PERSONAL_STOPS_LIMIT,personalStopPlace,personalStopKey,normalizePersonalStops,readPersonalStops,savePersonalStops,clearPersonalStops,personalStopEntry,comparePersonalStops} from '../public/personal-stops.mjs';

const place=(id=1)=>({id:`osm-node-${id}`,name:`TEST ONLY area ${id}`,kind:'services',coordinates:[2+id/1000,48],sourceUrl:`https://www.openstreetmap.org/node/${id}`});
const entry=(value=place(),preference='favourite',rating=null)=>({place:value,preference,rating,updatedAt:'2026-10-06T09:00:00.000Z'});
const storage=()=>{const items=new Map();return {getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key),items};};
test('personal storage projects only exact identity and user declarations, never provider claims',()=>{
 const target=storage(),input={...place(),rating:4.9,reviewCount:300,mealPriceCents:1200,entranceVerified:true};
 assert.equal(savePersonalStops([entry(input,'favourite',5)],target),true);
 assert.deepEqual(readPersonalStops(target),[{...entry(),rating:5}]);
 assert.doesNotMatch(target.items.get(PERSONAL_STOPS_STORAGE_KEY),/reviewCount|mealPriceCents|entranceVerified/);
});
test('area, restaurant, carriageway source ID, position and name drift do not share preferences',()=>{
 const original=place(),values=[entry(original)];assert.equal(personalStopEntry(values,original)?.preference,'favourite');
 for(const changed of [{...original,kind:'restaurant'},{...original,coordinates:[2.001,48.00001]},{...original,name:'TEST ONLY renamed area'},place(2)])assert.equal(personalStopEntry(values,changed),null);
 assert.notEqual(personalStopKey(original),personalStopKey({...original,kind:'restaurant'}));
});
test('invalid identity, source links and out-of-range positions fail closed',()=>{
 const original=place();for(const value of [{...original,sourceUrl:'javascript:alert(1)'},{...original,sourceUrl:'https://www.openstreetmap.org/node/1?x=1'},{...original,id:'osm-node-2'},{...original,sourceUrl:'https://www.openstreetmap.org/node/01'},{...original,name:'control\nlabel'},{...original,coordinates:[181,48]},{...original,coordinates:[2,Infinity]},{...original,kind:'hotel'}])assert.throws(()=>personalStopPlace(value),/personal-stops/);
});
test('malformed, duplicated, oversized or unsupported records are discarded atomically',()=>{
 for(const change of [value=>{value.version=2;},value=>{value.entries[0].rating=6;},value=>{value.entries[0].rating=1.5;},value=>{value.entries[0].preference='visited';},value=>{value.entries[0].updatedAt='2026-02-30T09:00:00.000Z';},value=>{value.entries.push(value.entries[0]);},value=>{value.entries[0].preference='neutral';}]){
  const value={version:1,entries:[entry()]};change(value);assert.throws(()=>normalizePersonalStops(value),/personal-stops/);const target=storage();target.items.set(PERSONAL_STOPS_STORAGE_KEY,JSON.stringify(value));assert.deepEqual(readPersonalStops(target),[]);
 }
 const target=storage();target.items.set(PERSONAL_STOPS_STORAGE_KEY,'x'.repeat(96001));assert.deepEqual(readPersonalStops(target),[]);
 assert.equal(savePersonalStops(Array.from({length:PERSONAL_STOPS_LIMIT+1},(_,i)=>entry(place(i+1))),target),false);
});
test('an unrated neutral record is removed by UI rather than stored as a preference',()=>{
 assert.throws(()=>normalizePersonalStops({version:1,entries:[entry(place(),'neutral',null)]}),/personal-stops/);
 assert.equal(savePersonalStops([entry(place(),'neutral',1)],storage()),true);
});
test('soft ordering never edits candidates, excludes avoided options or claims current suitability',()=>{
 const a=place(1),b=place(2),c=place(3),values=[entry(a,'avoid',5),entry(c,'favourite',1)],candidates=[a,b,c],copy=structuredClone(candidates);
 assert.deepEqual([...candidates].sort((left,right)=>comparePersonalStops(values,left,right)).map(item=>item.id),[c.id,b.id,a.id]);assert.deepEqual(candidates,copy);assert.equal(candidates.length,3);
 assert.equal(comparePersonalStops(values,{...c,coordinates:[2,47]},b),0);
});
test('a personal low rating downranks and a high rating raises only a matching place',()=>{
 const a=place(1),b=place(2);assert.ok(comparePersonalStops([entry(a,'neutral',1)],a,b)>0);assert.ok(comparePersonalStops([entry(a,'neutral',5)],a,b)<0);assert.equal(comparePersonalStops([],a,b),0);
});
test('denied storage reads/writes/deletes and denied localStorage getter never crash',()=>{
 const denied={getItem(){throw Error('denied');},setItem(){throw Error('denied');},removeItem(){throw Error('denied');}};assert.deepEqual(readPersonalStops(denied),[]);assert.equal(savePersonalStops([entry()],denied),false);assert.equal(clearPersonalStops(denied),false);
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('denied');}});try{assert.deepEqual(readPersonalStops(),[]);assert.equal(savePersonalStops([entry()]),false);assert.equal(clearPersonalStops(),false);}finally{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});
test('all preferences can be deleted from local storage',()=>{const target=storage();savePersonalStops([entry()],target);assert.equal(clearPersonalStops(target),true);assert.equal(target.items.has(PERSONAL_STOPS_STORAGE_KEY),false);assert.deepEqual(readPersonalStops(target),[]);});
