/** TEST ONLY: measured real WKWebView/XCTest planner acceptance, never real supplier or physical-device proof. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export function verifyPlannerText({feed,summary,geometry,records,calls,sourceBefore,sourceAfter,mapFit,servedAssets,workerCacheName}){
 assert.equal(summary.failedTests,0);assert.equal(summary.passedTests,1);
 const {baseline,enlarged,restored,mapEnlarged}=feed;
 assert.equal(baseline.percentage,100);assert.ok(enlarged.percentage>300);assert.equal(restored.percentage,100);assert.ok(mapEnlarged.percentage>300);
 assert.ok(servedAssets.some(a=>a.file==='public/map.mjs'&&a.sha256===sourceBefore['public/map.mjs']),'Executed Map asset was actually served with matching source');
 for(const sample of [baseline,enlarged,restored,mapEnlarged,mapFit]){
  assert.equal(sample.testOnly,true);assert.equal(sample.instance,baseline.instance);assert.equal(sample.timeOrigin,baseline.timeOrigin);
  assert.equal(sample.worker?.waiting,false);assert.equal(sample.worker?.updateReady,false);assert.deepEqual(sample.worker?.cacheKeys,[workerCacheName]);
  assert.equal(sample.value,baseline.value);assert.equal(sample.roadId,baseline.roadId);assert.equal(sample.selectedRoad,true);assert.equal(sample.viewport.scale,1);
  assert.deepEqual(sample.pins.map(p=>p.name).sort(),['A','B']);
  for(const pin of sample.pins){assert.equal(pin.dy,'4.2','Observed SVG baseline proves current Map code, not stale cache');assert.ok(pin.circle&&pin.label&&pin.centerGap,'Actual native SVG label/circle geometry');assert.ok(Math.abs(pin.centerGap.x)<=2&&Math.abs(pin.centerGap.y)<=2,'Pin label remains centered inside fixed circle');assert.ok(pin.label.left>=pin.circle.left&&pin.label.right<=pin.circle.right&&pin.label.top>=pin.circle.top&&pin.label.bottom<=pin.circle.bottom,'Pin label wholly inside circle');}

 }
 for(const sample of [baseline,enlarged,restored]){
  assert.equal(sample.active,'location-origin');const r=sample.field,v=sample.fieldVisibility;
  assert.ok(r.left>=v.left-1&&r.right<=v.right+1&&r.top>=v.top-1&&r.bottom<=v.bottom+1,'Full focused DOM field clears scroll clipping');assert.ok(v.hits.every(Boolean),'Focused DOM field has all five unobstructed hit points');
 }
 for(const sample of geometry){assert.equal(sample.testOnly,true);assert.ok(sample.field.height>=44);assert.ok(sample.field.bottom<=sample.visibleBottom,'Native field clears actual keypad/accessory');assert.ok(sample.keyboard.height>100);}
 assert.ok(enlarged.glyph.height/baseline.glyph.height>2.8,'Actual glyph growth, not scale metadata');assert.deepEqual(restored.glyph,baseline.glyph);
 assert.ok(calls.geocode>=2);assert.equal(calls.roads,1);assert.equal(calls.reverse,0);
 assert.ok(records.some(r=>r.instance===baseline.instance&&r.percentage>300&&r.viewport.visualHeight>700));
 assert.deepEqual(sourceAfter,sourceBefore,'Frozen source during native acceptance');
 return {status:'pass',testOnly:true,productionAccepted:false,scope:'Actual public planner in ordinary iOS simulator WKWebView, native exact landmark selection/Plan, selected-road page/value/focus continuity and full field above actual keyboard/accessory at default/largest/default; second actual largest category with keyboard dismissed, genuine touch scroll/Fit and chooser Apple Maps selection/close. Synthetic road, no tiles/suppliers/GPS or receiving-app launch.',nativePercentage:enlarged.percentage,glyphRatio:enlarged.glyph.height/baseline.glyph.height,feed,geometry,mapFit,calls,servedAssets,workerCacheName,sourceHashes:sourceBefore,verifiedSourceHashes:sourceAfter,passedUITests:summary.passedTests,failedUITests:summary.failedTests};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [output,beforeFile,afterFile]=process.argv.slice(2);if(!output||!beforeFile||!afterFile)throw new Error('Supply output and before/after source receipts');
 const read=file=>JSON.parse(readFileSync(file,'utf8')),manifest=read(output+'/attachments/manifest.json')[0].attachments;
 const named=(name)=>manifest.find(a=>a.suggestedHumanReadableName.startsWith(name+'_'));
 const geometry=['default','largest','restored'].map(name=>read(output+'/attachments/'+named('ios-planner-text-'+name+'-focused-geometry').exportedFileName));
 const fit=named('ios-planner-text-largest-map-fit'),records=read(output+'/telemetry.json'),mapFit=records.filter(r=>r.time<=fit.timestamp*1000&&r.percentage>300).at(-1);
 const report=verifyPlannerText({feed:read(output+'/system-category-feed.json'),summary:read(output+'/xcresult-summary.json'),geometry,records,calls:read(output+'/provider-calls.json'),sourceBefore:read(beforeFile),sourceAfter:read(afterFile),mapFit,servedAssets:read(output+'/served-assets.json'),workerCacheName:readFileSync('public/sw.js','utf8').match(/const CACHE\s*=\s*'([^']+)'/)[1]});
 writeFileSync(output+'/runtime-verification.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,glyphRatio:report.glyphRatio,passedUITests:report.passedUITests}));
}
