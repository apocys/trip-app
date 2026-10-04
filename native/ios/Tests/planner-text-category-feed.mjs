/** TEST ONLY: exact owned simulator system category changes, passive planner checkpoints. */
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const [device,output]=process.argv.slice(2);
if(!/^[A-F0-9-]{36}$/i.test(device??'')||!output)throw new Error('Supply explicit owned simulator UUID and output');
const inventory=JSON.parse(execFileSync('xcrun',['simctl','list','devices','-j'],{encoding:'utf8'}));
const owned=Object.values(inventory.devices).flat().find(d=>d.udid===device);
if(owned?.name!=='Miloroute Planner Text QA'||owned.state!=='Booted')throw new Error('Refuse unowned simulator');
async function wait(predicate){const deadline=Date.now()+240000;while(Date.now()<deadline){try{const records=JSON.parse(readFileSync(output+'/telemetry.json','utf8'));if(predicate(records.at(-1)))return records.at(-1);}catch{}await new Promise(r=>setTimeout(r,500));}throw new Error('Actual planner checkpoint timed out');}
const baseline=await wait(r=>r?.ready&&r.active==='location-origin'&&r.percentage===100&&r.value?.includes('Tour Eiffel'));
await wait(()=>{try{return JSON.parse(readFileSync(output+'/native-checkpoint.json')).phase==='baseline';}catch{return false;}});
execFileSync('xcrun',['simctl','ui',device,'content_size','accessibility-extra-extra-extra-large']);
const enlarged=await wait(r=>r?.ready&&r.active==='location-origin'&&r.percentage>300);
await wait(()=>{try{return JSON.parse(readFileSync(output+'/native-checkpoint.json')).phase==='enlarged';}catch{return false;}});
execFileSync('xcrun',['simctl','ui',device,'content_size','large']);
const restored=await wait(r=>r?.ready&&r.active==='location-origin'&&r.percentage===100);
await wait(()=>{try{return JSON.parse(readFileSync(output+'/native-checkpoint.json')).phase==='restored-road';}catch{return false;}});
execFileSync('xcrun',['simctl','ui',device,'content_size','accessibility-extra-extra-extra-large']);
const mapEnlarged=await wait(r=>r?.ready&&r.percentage>300&&r.viewport.visualHeight>700);
await wait(()=>{try{return JSON.parse(readFileSync(output+'/native-checkpoint.json')).phase==='map-complete';}catch{return false;}});
execFileSync('xcrun',['simctl','ui',device,'content_size','large']);
writeFileSync(output+'/system-category-feed.json',JSON.stringify({testOnly:true,device,baseline,enlarged,restored,mapEnlarged},null,2));
