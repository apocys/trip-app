/** Read-only acceptance for default ordinary simulator builds, including Xcode debug dylibs. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';

const paths=process.argv.slice(2);
assert.ok(paths.length,'Supply ordinary Miloroute.app build paths');
function files(directory){
  return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    const file=path.join(directory,entry.name);
    return entry.isDirectory()?files(file):entry.isFile()?[file]:[];
  });
}
const markers=['MilorouteReminderQA','qaInspectReminder','ReminderQAObserver','authorizationPhases','https://127.0.0.1:4445','TEST ONLY pending','LocationUITests','QA GPS READY','PlannerLocationUITests','MiloroutePlannerLocationQA','--miloroute-planner-location-qa','TextAccessibilityUITests','Miloroute Text Accessibility QA','Unsaved departure','text-default-focused','/__qa/telemetry'];
const artifacts=paths.map(directory=>{
  const info=JSON.parse(execFileSync('plutil',['-convert','json','-o','-',path.join(directory,'Info.plist')],{encoding:'utf8'}));
  assert.equal(info.CFBundleIdentifier,'com.apocys.miloroute');
  assert.equal(info.MilorouteAppOrigin,'','Default ordinary origin must stay unconfigured');
  assert.deepEqual(info.WKAppBoundDomains,['']);
  const codeImages=files(directory).filter(file=>execFileSync('file',['-b',file],{encoding:'utf8'}).includes('Mach-O')).map(file=>{
    const strings=execFileSync('strings',['-a',file],{encoding:'utf8',maxBuffer:20_000_000});
    for(const marker of markers)assert.ok(!strings.includes(marker),`QA marker ${marker} in ${path.relative(directory,file)}`);
    return {file:path.relative(directory,file),sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),architectures:execFileSync('xcrun',['lipo','-archs',file],{encoding:'utf8'}).trim(),qaMarkersAbsent:true};
  });
  assert.ok(codeImages.some(image=>image.file===info.CFBundleExecutable),'Main executable missing');
  return {directory,bundleIdentifier:info.CFBundleIdentifier,origin:info.MilorouteAppOrigin,boundDomains:info.WKAppBoundDomains,codeImages};
});
console.log(JSON.stringify({scope:'Default ordinary simulator artifacts; all Mach-O images inspected, including debug dylibs',artifacts},null,2));
