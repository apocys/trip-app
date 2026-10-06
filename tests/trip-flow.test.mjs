import test from 'node:test';
import assert from 'node:assert/strict';
import {tripFlowStage,createTripFlow} from '../public/trip-flow.mjs';
test('review and choices cannot imply a route or supplier acceptance',()=>{for(const value of ['ready','choose','bogus',null])assert.equal(tripFlowStage(value,false),'trip');assert.equal(tripFlowStage('ready',true),'ready');assert.equal(tripFlowStage('bogus',true),'trip');});
test('stage changes retain exact input, ready review and invalidation returns to setup',()=>{
 const node=()=>({hidden:false,innerHTML:'',addEventListener(){},removeEventListener(){},querySelector(){return null;}}),root={dataset:{}},container=node(),summary=node(),actions=node(),changes=[];
 let snapshot={origin:{label:'TEST start'},destination:{label:'TEST end'},selectedRouteId:'r',result:{routes:[{id:'r',durationSeconds:9000,distanceMeters:250000}]}};
 const before=structuredClone(snapshot),ui=createTripFlow({container,summary,actions,root,getLanguage:()=> 'en',getSnapshot:()=>snapshot,onStage:stage=>changes.push(stage)});
 ui.sync();assert.equal(ui.getStage(),'choose');assert.match(summary.innerHTML,/250 km/);ui.setStage('ready');assert.equal(root.dataset.tripStage,'ready');assert.deepEqual(snapshot,before);assert.deepEqual(changes,['ready']);ui.setStage('trip');ui.sync();assert.equal(ui.getStage(),'trip');snapshot=null;ui.sync();assert.equal(ui.getStage(),'trip');assert.equal(summary.hidden,true);assert.match(container.innerHTML,/disabled/);ui.destroy();
});
