/** TEST ONLY HTTPS UI for the genuine iOS bridge; never supplies a location result. */
import https from 'node:https';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export function locationFixturePage(runId) {
 if(!/^[a-f0-9-]{36}$/.test(runId))throw new TypeError('Invalid fixture run');
 return `<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEST ONLY iOS GPS</title>
<style>body{font:16px system-ui;padding:16px;background:#f7f5eb;color:#183e32}button{display:block;min-height:48px;width:100%;padding:10px;margin:8px 0;font:inherit;background:#236349;color:white;border:0;border-radius:12px}button:disabled{opacity:.5}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}</style>
<h1>TEST ONLY native GPS</h1><p>Real iOS bridge and Core Location callbacks. Simulator sensor input is controlled outside this page; no physical GPS claim. No notifications or suppliers.</p>
<button id="qa-get" aria-label="qa-get">Get location</button><button id="qa-cancel" aria-label="qa-cancel">Cancel pending consent or acquisition</button><button id="qa-retry" aria-label="qa-retry">Retry location</button><button id="qa-background" aria-label="qa-background">Start location then background</button><button id="qa-state" aria-label="qa-state">Read GPS events</button>
<pre id="qa-status" role="status">QA GPS LOADING</pre><pre id="qa-events"></pre>
<script>
(() => {
 const runId=${JSON.stringify(runId)},events=[],status=document.getElementById('qa-status'),log=document.getElementById('qa-events');
 const controls=[...document.querySelectorAll('button')].filter(button=>button.id!=='qa-state');
 let requestNumber=0,pending=null;
 const api=window.MilorouteNative;
 function record(action,stage,request,result){const event={action,stage,requestNumber:request.requestNumber,startedAt:request.startedAt,observedAt:Date.now(),result};events.push(event);log.textContent=JSON.stringify(events);fetch('/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({runId,...event})}).catch(()=>{});return event;}
 function render(prefix,value){status.textContent=prefix+' '+JSON.stringify(value);}
 function start(action){
  if(pending)return;
  const request={requestNumber:++requestNumber,startedAt:Date.now(),action};pending=request;controls.forEach(button=>button.disabled=true);
  record(action,'start',request,{pending:true});render('QA GPS PENDING',request);
  let native;
  try{native=api.getLocation();}catch(error){native=Promise.reject(error);}
  Promise.resolve(native).then(position=>{
   if(!position||!['latitude','longitude','accuracy','timestamp'].every(key=>Number.isFinite(position[key]))||Math.abs(position.latitude)>90||Math.abs(position.longitude)>180||position.accuracy<0)throw new Error('Malformed native location result');
   const result={outcome:'ready',position};record(action,'settled',request,result);
   // Preserve every returned native timestamp; never synthesize or enrich the position.
   if(pending===request)render('QA GPS READY',{...request,observedAt:Date.now(),...result});
  },error=>{throw error;}).catch(error=>{
   const result={outcome:/cancelled/i.test(String(error.message))?'cancelled':'error',error:String(error.message)};record(action,'settled',request,result);
   if(pending===request)render(result.outcome==='cancelled'?'QA GPS CANCELLED':'QA GPS ERROR',{...request,observedAt:Date.now(),...result});
  }).finally(()=>{if(pending===request){pending=null;controls.forEach(button=>button.disabled=false);}});
  if(action==='qa-cancel')setTimeout(()=>{
   // Native cancellation is intentionally gesture-free; this never fabricates rejection.
   Promise.resolve(api.cancelLocation()).then(result=>record(action,'cancel-ack',request,result),error=>record(action,'cancel-ack',request,{error:String(error.message)}));
  },1500);
 }
 for(const action of ['qa-get','qa-cancel','qa-retry','qa-background'])document.getElementById(action).onclick=()=>start(action);
 document.getElementById('qa-state').onclick=()=>render('QA GPS STATE',{runId,checkedAt:Date.now(),platform:api?.platform,nativeAvailable:api?.supports?.includes('location')===true&&typeof api?.getLocation==='function'&&typeof api?.cancelLocation==='function',requestNumber,pending,events});
 document.addEventListener('visibilitychange',()=>{if(pending)record(pending.action,'visibility',pending,{state:document.visibilityState});});
 render(api?.platform==='ios'&&api?.supports?.includes('location')&&typeof api?.getLocation==='function'&&typeof api?.cancelLocation==='function'?'QA GPS IDLE':'QA GPS ERROR',{runId,checkedAt:Date.now(),platform:api?.platform,error:api?.platform==='ios'?undefined:'Native iOS bridge missing'});
})();
</script></html>`;
}

export function createLocationFixture({key,cert,runId=randomUUID()}) {
 const page=locationFixturePage(runId),events=[];
 const server=https.createServer({key,cert},(request,response)=>{
  const send=(code,value,type='application/json')=>{response.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});response.end(type==='application/json'?JSON.stringify(value):value);};
  if(request.method==='GET'&&request.url==='/')return send(200,page,'text/html; charset=utf-8');
  if(request.method==='GET'&&request.url==='/health')return send(200,{testOnly:true,runId});
  if(request.method==='GET'&&request.url==='/state')return send(200,{testOnly:true,runId,events});
  if(request.method!=='POST'||request.url!=='/report')return send(404,{error:'Not found'});
  if(request.headers.origin!=='https://127.0.0.1:4445'||request.headers['content-type']!=='application/json')return send(403,{error:'Fixture origin required'});
  let body='',tooLarge=false;
  request.on('data',chunk=>{body+=chunk;if(Buffer.byteLength(body)>8192){tooLarge=true;request.destroy();}});
  request.on('error',()=>{});
  request.on('end',()=>{
   if(tooLarge)return;
   try{
    const event=JSON.parse(body);
    if(event.runId!==runId||!['qa-get','qa-cancel','qa-retry','qa-background'].includes(event.action)||!['start','settled','cancel-ack','visibility'].includes(event.stage)||!Number.isInteger(event.requestNumber)||event.requestNumber<1||!Number.isFinite(event.startedAt)||!Number.isFinite(event.observedAt)||!event.result||typeof event.result!=='object'||Array.isArray(event.result)||events.length>=100)throw new Error('Invalid event');
    events.push({eventID:events.length+1,action:event.action,stage:event.stage,requestNumber:event.requestNumber,startedAt:event.startedAt,observedAt:event.observedAt,result:event.result,receivedAt:new Date().toISOString()});send(200,{recorded:true,eventID:events.length});
   }catch{send(400,{error:'Invalid fixture event'});}
  });
 });
 return {server,runId,events};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const {server,runId}=createLocationFixture({key:readFileSync(process.env.MILOROUTE_TEST_TLS_KEY),cert:readFileSync(process.env.MILOROUTE_TEST_TLS_CERT)});
 server.listen(4445,'127.0.0.1',()=>console.log(JSON.stringify({testOnly:true,origin:'https://127.0.0.1:4445',runId})));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});
}
