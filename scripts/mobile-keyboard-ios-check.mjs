/** TEST ONLY: instrumented frozen public mirror for genuine simulator Safari input. */
import http from 'node:http';
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync} from 'node:fs';
import {resolve,join,relative} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createApp} from '../server/app.mjs';

const args=process.argv.slice(2),option=(name,fallback)=>args.includes(name)?args[args.indexOf(name)+1]:fallback;
const phase=option('--phase','baseline'),directory=resolve(option('--output','work/mobile-keyboard-ios'));
const source=resolve(option('--public-dir','public')),mirror=join(directory,phase+'-instrumented');
mkdirSync(directory,{recursive:true});cpSync(source,mirror,{recursive:true});
cpSync(resolve('shared'),join(directory,'shared'),{recursive:true});
const hashes={};function hash(dir){for(const entry of readdirSync(dir,{withFileTypes:true})){const p=join(dir,entry.name);if(entry.isDirectory())hash(p);else hashes[relative(source,p)]=createHash('sha256').update(readFileSync(p)).digest('hex');}}hash(source);
const probe=`// TEST ONLY: observes DOM and visual viewport; no focus/layout/permission changes.
const instance=crypto.randomUUID(),events=[];
function sample(reason){const v=visualViewport,a=document.activeElement,rect=e=>{const r=e.getBoundingClientRect();return{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom,right:r.right};};const fields=[...document.querySelectorAll('input,select,button,summary')].filter(e=>e.getClientRects().length).map(e=>({id:e.id,label:e.getAttribute('aria-label')||e.textContent?.trim().slice(0,80),type:e.type,inputmode:e.getAttribute('inputmode'),font:getComputedStyle(e).fontSize,rect:rect(e)}));const event={testOnly:true,instance,reason,time:Date.now(),orientation:screen.orientation?.type,inner:{width:innerWidth,height:innerHeight},viewport:v?{width:v.width,height:v.height,scale:v.scale,offsetTop:v.offsetTop,offsetLeft:v.offsetLeft}:null,active:{id:a?.id,value:a?.value??null,font:a?getComputedStyle(a).fontSize:null,rect:a?rect(a):null},values:{origin:document.querySelector('#location-origin')?.value,budget:document.querySelector('#trip-budget')?.value},fields};events.push(event);fetch('/__qa/telemetry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(event),keepalive:true}).catch(()=>{});}
addEventListener('load',()=>sample('load'));addEventListener('focusin',()=>setTimeout(()=>sample('focusin'),400));addEventListener('focusout',()=>setTimeout(()=>sample('focusout'),400));addEventListener('input',()=>sample('input'));addEventListener('orientationchange',()=>setTimeout(()=>sample('orientationchange'),700));visualViewport?.addEventListener('resize',()=>setTimeout(()=>sample('visualViewport-resize'),400));setInterval(()=>sample('observation'),1500);
`;
writeFileSync(join(mirror,'mobile-keyboard-qa.mjs'),probe);
const index=join(mirror,'index.html');writeFileSync(index,readFileSync(index,'utf8').replace('</body>','<script type="module" src="/mobile-keyboard-qa.mjs"></script></body>'));
const records=[],requests=[],runId=randomUUID();
const noData=async()=>({status:'unavailable',stations:[],sourceUrl:'',disclosure:'TEST ONLY keyboard fixture; providers disabled.'});
const app=createApp({publicDir:mirror,env:{},fuelProvider:{query:noData},chargingProvider:{query:noData},placesProvider:async()=>[],geographyProvider:{geocode:async()=>({status:'no-results',candidates:[]}),reverse:async()=>({status:'no-results',candidates:[]}),route:async()=>({status:'unavailable',routes:[]}),capabilities:()=>({geocoding:'test-only',routing:'test-only'})}});
const server=http.createServer(async(req,res)=>{
 requests.push({method:req.method,url:req.url,time:Date.now()});
 if(req.url==='/__qa/telemetry'&&req.method==='POST'){
  const origin=`http://${req.headers.host}`;
  if(req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403);res.end();return;}
  let body='';for await(const chunk of req){body+=chunk;if(body.length>150000){res.writeHead(413);res.end();return;}}
  records.push(JSON.parse(body));writeFileSync(join(directory,phase+'-telemetry.json'),JSON.stringify(records,null,2));res.writeHead(204);res.end();return;
 }
 if(req.url==='/__qa/health'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({testOnly:true,runId,phase}));return;}
 app.emit('request',req,res);
});
server.listen(0,'127.0.0.1',()=>{const address=/** @type {import('node:net').AddressInfo} */(server.address());const origin=`http://127.0.0.1:${address.port}`;const manifest={testOnly:true,runId,phase,origin,source,mirror,sourceHashes:hashes,instrumentationSha256:createHash('sha256').update(probe).digest('hex'),scope:'Genuine simulator Safari keyboard/rotation; same-origin passive QA telemetry. No physical or native WKWebView acceptance.'};writeFileSync(join(directory,phase+'-manifest.json'),JSON.stringify(manifest,null,2));console.log(JSON.stringify({testOnly:true,origin,phase}));});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{writeFileSync(join(directory,phase+'-requests.json'),JSON.stringify(requests,null,2));server.closeAllConnections();server.close(()=>process.exit(0));});
