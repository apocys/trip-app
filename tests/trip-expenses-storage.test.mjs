import test from 'node:test';
import assert from 'node:assert/strict';
import {roadSnapshotForStorage,readRoadDrafts,saveRoadDraft} from '../public/route-drafts.mjs';
const expenses=()=>({version:1,currency:'EUR',scope:'additional-trip-payments',mealsCents:1234,parkingCents:0,otherCents:null});
const snapshot=()=>({origin:{label:'Paris, public starting address',coordinates:[2,48]},destination:{label:'Lyon, public arrival address',coordinates:[4,45]},stops:[],selectedRouteId:'road',result:{dataMode:'provider-reference',routes:[{id:'road',distanceMeters:9000,durationSeconds:900,geometry:{type:'LineString',coordinates:[[2,48],[4,45]]}}]}});
const preferences=()=>({destination:'Nice',departureDate:'2026-10-08',party:{adults:2,children:0,rooms:1},vehicle:{kind:'petrol'},preferences:{maxDailyDrivingHours:6,maxContinuousDrivingMinutes:120,overnightBudgetCents:14000,foodPreferences:[],requiredAmenities:[],requireEvCharging:false}});
const storage=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};};
test('history retains exact declared trip expenses without provider totals or authority',()=>{
 const route={...snapshot(),expenses:expenses(),estimatedTripCashCents:99999,cashBreakdown:[{quoteToken:'private-ticket',cents:99999}]},before=structuredClone(route);
 const safe=roadSnapshotForStorage(route);assert.deepEqual(safe.expenses,expenses());assert.deepEqual(route,before);assert.doesNotMatch(JSON.stringify(safe),/private-ticket|cashBreakdown|estimatedTripCashCents/);safe.expenses.mealsCents=99;assert.deepEqual(route,before);
});
test('declared expense zero and unknown round-trip through actual device history',()=>{
 const route={...snapshot(),expenses:expenses()},store=storage();assert.equal(saveRoadDraft({name:'Public trip',snapshot:route,preferences:preferences()},store),true);assert.deepEqual(readRoadDrafts(store)[0].snapshot.expenses,expenses());
});
test('legacy history never acquires expense zeroes or accounting coverage',()=>{
 const route=snapshot(),store=storage();assert.equal(saveRoadDraft({name:'Legacy trip',snapshot:route,preferences:preferences()},store),true);assert.equal(Object.hasOwn(readRoadDrafts(store)[0].snapshot,'expenses'),false);
});
test('invalid optional expense record is omitted while the valid road survives',()=>{
 const invalid=[null,{}, {...expenses(),version:2},{...expenses(),currency:'USD'}, {...expenses(),scope:'complete-payable-bill'}];
 for(const value of [-1,1.5,'12',1000000001,Infinity])invalid.push({...expenses(),mealsCents:value});
 for(const value of invalid){const route={...snapshot(),expenses:value},store=storage();assert.equal(Object.hasOwn(roadSnapshotForStorage(route),'expenses'),false);assert.equal(saveRoadDraft({name:'Usable road',snapshot:route,preferences:preferences()},store),true);assert.equal(readRoadDrafts(store).length,1);assert.equal(Object.hasOwn(readRoadDrafts(store)[0].snapshot,'expenses'),false);}
});
test('compromised local expense JSON cannot revive private quotes or completeness flags',()=>{
 const store=storage();for(const extra of [{quoteToken:'private-ticket'},{complete:true},{estimatedTripCashCents:1234}]){const record={id:'trip',name:'Public trip',savedAt:'2026-10-02T00:00:00Z',preferences:preferences(),snapshot:{...snapshot(),expenses:{...expenses(),...extra}}};store.setItem('miloroute.road-drafts.v1',JSON.stringify([record]));const saved=readRoadDrafts(store);assert.equal(saved.length,1);assert.equal(Object.hasOwn(saved[0].snapshot,'expenses'),false);assert.doesNotMatch(JSON.stringify(saved),/private-ticket|estimatedTripCashCents|complete/);}
});
