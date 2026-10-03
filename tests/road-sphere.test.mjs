import test from 'node:test';
import assert from 'node:assert/strict';
import * as sphere from '../shared/road-sphere.mjs';
import * as areas from '../shared/road-areas.mjs';
import {RequestError} from '../shared/planner.mjs';
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,`${actual} differs from ${expected}`);
test('public spherical road geometry keeps exact segment lengths and nearest earlier-leg tie',()=>{
 assert.equal(typeof sphere.geometry,'function');assert.equal(typeof sphere.nearest,'function');
 const degree=sphere.R*Math.PI/180,road=sphere.geometry([[0,0],[1,0],[0,0]]);close(road.length,degree*2);close(road.segments[1].start,degree);
 const match=sphere.nearest([.5,1],road);close(match.distanceFromRouteMeters,degree);close(match.distanceAlongRouteMeters,degree*.5);
 assert.deepEqual(areas.geometry([[0,0],[1,0],[0,0]]),road);assert.equal(areas.nearest,sphere.nearest);
});
test('server road wrapper preserves RequestError messages, fields and code for unusable geometry',()=>{
 for(const [points,message]of [[[[0,0],[180,0]],'Recheck an unambiguous road geometry.'],[[[0,0],[0,0]],'Recheck a road with a usable geometry.'],[[[0,0],[0.000000001,0]],'Recheck a road with a usable geometry.']]){
  assert.throws(()=>areas.geometry(points),error=>error instanceof RequestError&&error.message===message&&error.code==='INVALID_PROVIDER_REQUEST'&&JSON.stringify(error.fields)==='[]');
 }
 assert.throws(()=>areas.geometry(null),TypeError);
});
test('spherical extraction preserves existing quarter/half/three-quarter road search anchors',()=>{
 const road=areas.geometry([[0,0],[1,0]]),samples=areas.anchors(road);assert.deepEqual(samples.map(row=>row.progress),[.25,.5,.75]);
 samples.forEach((row,index)=>{close(row.coordinates[0],(index+1)/4);close(row.coordinates[1],0);assert.equal(row.radiusKm,10);});
});
