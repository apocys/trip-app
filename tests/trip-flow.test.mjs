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
test('completed-trip wording follows declared progress and returns to review after Undo',()=>{
 const node=()=>({hidden:false,innerHTML:'',addEventListener(){},removeEventListener(){},querySelector(){return null;}}),container=node(),summary=node(),actions=node();
 const snapshot={origin:{label:'TEST start'},destination:{label:'TEST end'},selectedRouteId:'r',result:{routes:[{id:'r',durationSeconds:9000,distanceMeters:250000}]}};
 let complete=false,language='en';
 const ui=createTripFlow({container,summary,actions,root:{dataset:{}},getLanguage:()=>language,getSnapshot:()=>snapshot,getCompleted:()=>complete});
 ui.setStage('ready');assert.match(summary.innerHTML,/before departure/);
 complete=true;ui.render();assert.match(container.innerHTML,/>Completed<\/button>/);assert.match(summary.innerHTML,/Marked complete by you/);assert.doesNotMatch(summary.innerHTML,/before departure/);
 language='fr';ui.render();assert.match(container.innerHTML,/>Terminé<\/button>/);assert.match(summary.innerHTML,/Vous avez marqué ce trajet comme terminé/);assert.doesNotMatch(summary.innerHTML,/avant le départ/);
 complete=false;ui.render();assert.match(container.innerHTML,/>Départ<\/button>/);assert.match(summary.innerHTML,/avant le départ/);ui.destroy();
});
