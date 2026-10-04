/** TEST ONLY: system UI category changes in a caller-owned disposable simulator. */
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const [device,output]=process.argv.slice(2);
if(!/^[A-F0-9-]{36}$/i.test(device??'')||!output)throw new Error('Supply explicit owned simulator UUID and fixture output directory');
const devices=JSON.parse(execFileSync('xcrun',['simctl','list','devices','-j'],{encoding:'utf8'}));
const owned=Object.values(devices.devices).flat().find(item=>item.udid===device);
if(owned?.name!=='Miloroute Text Accessibility QA'||owned.state!=='Booted')throw new Error('Refuse changes to an unowned or unbooted simulator');
const events=[];
async function wait(check){const deadline=Date.now()+180000;while(Date.now()<deadline){try{const records=JSON.parse(readFileSync(output+'/telemetry.json','utf8'));if(check(records.at(-1)))return records.at(-1);}catch{}await new Promise(resolve=>setTimeout(resolve,500));}throw new Error('Fixture checkpoint timed out');}
const baseline=await wait(record=>record?.value==='Paris unsaved QA'&&record.percentage===100&&record.active==='departure');
// Let genuine XCTest retain its initial screenshot before the OS category changes.
await new Promise(resolve=>setTimeout(resolve,2000));
execFileSync('xcrun',['simctl','ui',device,'content_size','accessibility-extra-extra-extra-large']);
events.push({category:'accessibility-extra-extra-extra-large',time:Date.now()});
const enlarged=await wait(record=>record?.percentage>200);
await new Promise(resolve=>setTimeout(resolve,3000));
execFileSync('xcrun',['simctl','ui',device,'content_size','large']);
events.push({category:'large',time:Date.now()});
const restored=await wait(record=>record?.percentage===100);
writeFileSync(output+'/system-category-feed.json',JSON.stringify({testOnly:true,device,events,baseline,enlarged,restored},null,2));
console.log('System text categories changed and restored on owned simulator');
