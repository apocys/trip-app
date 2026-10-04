/** TEST ONLY: actual createApp planner and passive DOM receipts; no injected trip, values, focus or sensor state. */
import https from 'node:https';
import {randomUUID,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createApp} from '../../../server/app.mjs';
import {navigationPhoneProvider} from '../../../scripts/fixtures/navigation-phone.mjs';
const output=process.env.MILOROUTE_PLANNER_TEXT_OUTPUT;
if(!output)throw new Error('Set owned output directory');
mkdirSync(output,{recursive:true});
const records=[],assetRequests=[],runId=randomUUID(),{geographyProvider,calls}=navigationPhoneProvider();
writeFileSync(output+'/telemetry.json','[]');
const app=createApp({env:{},apiLimit:1000,geographyProvider,fuelProvider:{query:async()=>({status:'unavailable',stations:[]})},chargingProvider:{query:async()=>({status:'unavailable',stations:[]})},placesProvider:async()=>[]});
const observer=`const runId=${JSON.stringify(runId)},instance=crypto.randomUUID();let largestSeen=false,workerEvidence=null;async function workerState(){try{const registration=await navigator.serviceWorker.getRegistration();workerEvidence={controller:navigator.serviceWorker.controller?.scriptURL??null,active:registration?.active?.scriptURL??null,waiting:Boolean(registration?.waiting),cacheKeys:await caches.keys(),updateReady:Boolean(document.querySelector('#app-update-ready')&&!document.querySelector('#app-update-ready').hidden)};}catch(error){workerEvidence={error:String(error)};}}setInterval(workerState,500);workerState();
const badge=document.createElement('div');badge.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#fff3d9;color:#593c18;font:10px system-ui;-webkit-text-size-adjust:100%;text-size-adjust:100%;text-align:center;pointer-events:none';document.body.append(badge);
function box(node){if(!node)return null;const r=node.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height};}
function fieldVisibility(node){if(!node)return null;const rect=node.getBoundingClientRect();let left=0,top=0,right=innerWidth,bottom=innerHeight;for(let parent=node.parentElement;parent&&parent!==document.body;parent=parent.parentElement){const css=getComputedStyle(parent);if(css.display!=='contents'&&/auto|scroll|hidden|clip/.test(css.overflowX+' '+css.overflowY)){const r=parent.getBoundingClientRect();left=Math.max(left,r.left+parent.clientLeft);right=Math.min(right,r.left+parent.clientLeft+parent.clientWidth);top=Math.max(top,r.top+parent.clientTop);bottom=Math.min(bottom,r.top+parent.clientTop+parent.clientHeight);}}const hits=[[rect.left+10,rect.top+10],[rect.right-10,rect.top+10],[rect.left+10,rect.bottom-10],[rect.right-10,rect.bottom-10],[rect.left+rect.width/2,rect.top+rect.height/2]].map(([x,y])=>node.contains(document.elementFromPoint(x,y)));return {left,top,right,bottom,hits};}
function pinRecord(n){const circle=n.querySelector('circle'),text=n.querySelector('text'),circleBounds=box(circle),labelBounds=box(text);return {name:n.getAttribute('data-marker'),dy:text?.getAttribute('dy'),textAdjustment:text?getComputedStyle(text).getPropertyValue('-webkit-text-size-adjust'):null,...box(n),circle:circleBounds,label:labelBounds,centerGap:circleBounds&&labelBounds?{x:(labelBounds.left+labelBounds.right-circleBounds.left-circleBounds.right)/2,y:(labelBounds.top+labelBounds.bottom-circleBounds.top-circleBounds.bottom)/2}:null};}
function observe(){const field=document.querySelector('#location-origin'),action=document.querySelector('#navigate-route'),percentage=parseFloat(document.documentElement.style.getPropertyValue('-webkit-text-size-adjust')),ready=Boolean(action);if(percentage>200)largestSeen=true;
const label=document.querySelector('.plan-submit #submit-label');const range=document.createRange();if(label)range.selectNodeContents(label);const glyph=label?box({getBoundingClientRect:()=>range.getBoundingClientRect()}):null;
const record={testOnly:true,runId,instance,time:Date.now(),timeOrigin:performance.timeOrigin,worker:workerEvidence,percentage,ready,active:document.activeElement?.id,value:field?.value,field:box(field),fieldVisibility:fieldVisibility(field),glyph,viewport:{width:innerWidth,height:innerHeight,scale:visualViewport.scale,visualHeight:visualViewport.height,visualTop:visualViewport.offsetTop},map:box(document.querySelector('.route-map__viewport')),roadId:document.querySelector('#road-options [data-road-id][aria-pressed=true]')?.dataset.roadId,selectedRoad:Boolean(document.querySelector('.route-map__route--selected')?.getAttribute('d')),roadCount:document.querySelectorAll('.route-map__lines path').length,pins:[...document.querySelectorAll('[data-marker]')].map(pinRecord),action:box(action)};
const status='TEST ONLY · synthetic road · '+(ready&&percentage>200&&record.viewport.visualHeight>700?'planner map enlarged ready':ready&&record.active==='location-origin'?(percentage>200?'planner enlarged ready':largestSeen?'planner restored ready':'planner baseline ready'):'planner text acceptance');if(badge.textContent!==status)badge.textContent=status;
fetch('/__qa/telemetry',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(record)}).catch(()=>{});}
setInterval(observe,300);observe();`;
const server=https.createServer({key:readFileSync(process.env.MILOROUTE_TEST_TLS_KEY),cert:readFileSync(process.env.MILOROUTE_TEST_TLS_CERT)},async(req,res)=>{
 if(req.url?.startsWith('/__qa/native-checkpoint?')){const phase=new URL(req.url,'https://127.0.0.1:4460').searchParams.get('phase');writeFileSync(output+'/native-checkpoint.json',JSON.stringify({testOnly:true,phase,time:Date.now()}));res.end('ok');return;}
 if(req.url==='/__qa/observer.mjs'){res.setHeader('content-type','text/javascript');res.end(observer);return;}
 if(req.url==='/__qa/telemetry'&&req.method==='POST'){
  if(req.headers.origin!=='https://127.0.0.1:4460'){res.writeHead(403);res.end();return;}
  let body='';for await(const part of req){body+=part;if(body.length>50000){res.writeHead(413);res.end();return;}}
  const record=JSON.parse(body);if(record.runId!==runId){res.writeHead(403);res.end();return;}
  records.push(record);writeFileSync(output+'/telemetry.json',JSON.stringify(records,null,2));writeFileSync(output+'/provider-calls.json',JSON.stringify(calls,null,2));res.writeHead(204);res.end();return;
 }
 if(req.url==='/'){res.setHeader('content-type','text/html');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'");res.end(readFileSync('public/index.html','utf8').replace('</body>','<script type="module" src="/__qa/observer.mjs"></script></body>'));return;}
 const pathname=req.url?.split('?')[0];if(/^\/[A-Za-z0-9.-]+\.(mjs|js|css|html)$/.test(pathname??'')){try{const file='public'+pathname;assetRequests.push({file,time:Date.now(),sha256:createHash('sha256').update(readFileSync(file)).digest('hex')});writeFileSync(output+'/served-assets.json',JSON.stringify(assetRequests,null,2));}catch{}}
 app.emit('request',req,res);
});
server.listen(4460,'127.0.0.1',()=>console.log('TEST ONLY actual planner https://127.0.0.1:4460'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});
