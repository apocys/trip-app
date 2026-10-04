/** TEST ONLY: verify genuine native runtime telemetry; never infer glyph growth from scale metadata. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const output=process.argv[2];if(!output)throw new Error('Supply owned fixture output directory');
const feed=JSON.parse(readFileSync(output+'/system-category-feed.json','utf8'));
const records=JSON.parse(readFileSync(output+'/telemetry.json','utf8'));
const summary=JSON.parse(readFileSync(output+'/xcresult-summary.json','utf8'));
assert.equal(summary.failedTests,0);assert.equal(summary.passedTests,1);
assert.equal(new Set(records.map(item=>item.instance)).size,1,'Same native document throughout');
const {baseline,enlarged,restored}=feed;
assert.equal(baseline.percentage,100);assert.ok(enlarged.percentage>300);assert.equal(restored.percentage,100);
for(const sample of [baseline,enlarged,restored]){
 assert.equal(sample.testOnly,true);assert.equal(sample.instance,baseline.instance);assert.equal(sample.loadCount,1);
 assert.equal(sample.value,'Paris unsaved QA');assert.equal(sample.active,'departure');
 assert.equal(sample.viewport.scale,1);assert.deepEqual(sample.viewport,baseline.viewport);
 assert.deepEqual({width:sample.icon.width,height:sample.icon.height},{width:48,height:48});
}
assert.ok(enlarged.glyph.width/baseline.glyph.width>2.8,'Actual glyph width must enlarge');
assert.ok(enlarged.glyph.height/baseline.glyph.height>2.8,'Actual glyph height must enlarge');
assert.deepEqual(restored.glyph,baseline.glyph,'Default font must return exactly');
for(const language of ['english','french'])assert.ok(enlarged[language].height>baseline[language].height*2,'Both languages reflow');
const report={testOnly:true,productionAccepted:false,scope:'Ordinary iOS WKWebView with isolated local fixture DOM; native system category propagation, real glyph growth and focused unsaved input continuity. Real planner layout, physical iPhone and production remain separate.',device:feed.device,systemCategories:feed.events,nativePercentage:enlarged.percentage,glyphRatio:{width:enlarged.glyph.width/baseline.glyph.width,height:enlarged.glyph.height/baseline.glyph.height},baseline,enlarged,restored,passedUITests:summary.passedTests,failedUITests:summary.failedTests};
writeFileSync(output+'/runtime-verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,nativePercentage:enlarged.percentage,glyphRatio:report.glyphRatio}));
