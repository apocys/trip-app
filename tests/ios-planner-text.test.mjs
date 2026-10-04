import test from 'node:test';import assert from 'node:assert/strict';import {spawnSync} from 'node:child_process';
import {verifyPlannerText} from '../native/ios/Tests/check-planner-text-runtime.mjs';
test('Planner category feed rejects non-owned identity before calling simulator tools',()=>{const result=spawnSync(process.execPath,['native/ios/Tests/planner-text-category-feed.mjs','booted','work/test-only'],{encoding:'utf8'});assert.notEqual(result.status,0);assert.match(result.stderr,/explicit owned simulator UUID/);});
test('Planner verifier rejects indirect native geometry or clipped field',()=>{
 const make=(percentage=100)=>({testOnly:true,worker:{waiting:false,updateReady:false,cacheKeys:['test-cache']},instance:'one',timeOrigin:1,percentage,value:'TEST ONLY Tour Eiffel',roadId:'test',selectedRoad:true,active:'location-origin',viewport:{scale:1,visualHeight:778},pins:['A','B'].map(name=>({name,dy:'4.2',circle:{left:0,right:28,top:0,bottom:28},label:{left:10,right:18,top:8,bottom:20},centerGap:{x:0,y:0}})),field:{left:10,right:200,top:10,bottom:54},fieldVisibility:{left:0,right:402,top:0,bottom:778,hits:[true,true,true,true,true]},glyph:{height:percentage===100?18:56}});
 const baseline=make(),enlarged=make(311),restored=make(),mapEnlarged=make(311),geometry=[{testOnly:true,field:{height:44,bottom:150},visibleBottom:508,keyboard:{height:233}}];
 const data={feed:{baseline,enlarged,restored,mapEnlarged},summary:{passedTests:1,failedTests:0},geometry,records:[enlarged],calls:{geocode:2,roads:1,reverse:0},sourceBefore:{app:'same','public/map.mjs':'matching'},sourceAfter:{app:'same','public/map.mjs':'matching'},mapFit:mapEnlarged,servedAssets:[{file:'public/map.mjs',sha256:'matching'}],workerCacheName:'test-cache'};assert.equal(verifyPlannerText(data).status,'pass');
 assert.throws(()=>verifyPlannerText({...data,geometry:[{...geometry[0],field:{height:44,bottom:600}}]}),/actual keypad/);
 assert.throws(()=>verifyPlannerText({...data,feed:{...data.feed,enlarged:{...enlarged,fieldVisibility:{...enlarged.fieldVisibility,hits:[true,true,false,true,true]}}}}),/unobstructed hit/);
 assert.throws(()=>verifyPlannerText({...data,sourceAfter:{app:'changed','public/map.mjs':'matching'}}),/Frozen source/);
 assert.throws(()=>verifyPlannerText({...data,mapFit:{...mapEnlarged,pins:mapEnlarged.pins.map(p=>({...p,centerGap:{x:0,y:9}}))}}),/remains centered/);
 assert.throws(()=>verifyPlannerText({...data,mapFit:{...mapEnlarged,pins:mapEnlarged.pins.map(p=>({...p,dy:'.35em'}))}}),/current Map code/);
 assert.throws(()=>verifyPlannerText({...data,mapFit:{...mapEnlarged,worker:{...mapEnlarged.worker,waiting:true}}}),/strictly equal/);
 assert.throws(()=>verifyPlannerText({...data,servedAssets:[]}),/actually served/);
});
