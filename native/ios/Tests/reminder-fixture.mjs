/** TEST ONLY: loopback HTTPS page for the app-owned iOS reminder UI test. */
import https from 'node:https';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export function reminderFixturePage(runId) {
  if (!/^[a-f0-9-]{36}$/.test(runId)) throw new TypeError('Invalid fixture run');
  return `<!DOCTYPE html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEST ONLY iOS reminders</title>
<style>body{font:16px system-ui;padding:16px;background:#f7f5eb;color:#183e32}button{display:block;min-height:48px;width:100%;padding:10px;margin:8px 0;font:inherit;background:#236349;color:white;border:0;border-radius:12px}button:disabled{opacity:.5}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}</style>
<h1>TEST ONLY reminders</h1><p>No trip, location, booking or provider data.</p>
<button id="qa-schedule-pending" aria-label="qa-schedule-pending">Schedule pending reminder</button><button id="qa-clear" aria-label="qa-clear">Clear reminder</button><button id="qa-schedule-delivery" aria-label="qa-schedule-delivery">Schedule delivery reminder</button><button id="qa-inspect" aria-label="qa-inspect">Inspect OS reminders</button><button id="qa-reload" aria-label="qa-reload">Reload fixture</button>
<pre id="qa-status" role="status">QA READY</pre><pre id="qa-observations"></pre>
<script>
(() => {
 const runId=${JSON.stringify(runId)}, observations=[];
 const status=document.getElementById('qa-status'), log=document.getElementById('qa-observations');
 const buttons=[...document.querySelectorAll('button')];
 let busy=false;
 const post=event=>fetch('/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({runId,...event})}).catch(()=>{});
 function record(action,result){const event={action,result};observations.push(event);log.textContent=JSON.stringify(observations);post(event);}
 function perform(action,request,success){
  if(busy)return;
  busy=true;buttons.forEach(button=>button.disabled=true);status.textContent='QA BUSY '+action;
  let result;
  try{result=request();}catch(error){result=Promise.reject(error);}
  Promise.resolve(result).then(value=>{record(action,value);status.textContent=success(value);},error=>{record(action,{error:String(error.message)});status.textContent='QA ERROR '+String(error.message);}).finally(()=>{busy=false;buttons.forEach(button=>button.disabled=false);});
 }
 const schedule=(kind,delaySeconds)=>perform('schedule-'+kind,()=>window.MilorouteNative.notify({title:'TEST ONLY '+kind+' '+runId,body:'Isolated iOS reminder acceptance',delaySeconds}),value=>value.scheduled===true&&value.id==='miloroute.trip-reminder'?'QA SCHEDULED '+kind:'QA ERROR invalid schedule result');
 document.getElementById('qa-schedule-pending').onclick=()=>schedule('pending',60);
 document.getElementById('qa-schedule-delivery').onclick=()=>schedule('delivery',15);
 document.getElementById('qa-clear').onclick=()=>perform('clear',()=>window.MilorouteNative.cancelReminder(),value=>value.cleared===true&&value.id==='miloroute.trip-reminder'?'QA CLEARED':'QA ERROR invalid clear result');
 document.getElementById('qa-inspect').onclick=()=>perform('inspect',()=>window.MilorouteReminderQA.inspect(),value=>'QA INSPECT '+JSON.stringify(value));
 document.getElementById('qa-reload').onclick=()=>location.reload();
})();
</script></html>`;
}

export function createReminderFixture({key,cert,runId=randomUUID()}) {
  const page=reminderFixturePage(runId), events=[];
  const server=https.createServer({key,cert},(request,response)=>{
    const send=(code,value,type='application/json')=>{response.writeHead(code,{'Content-Type':type,'Cache-Control':'no-store'});response.end(type==='application/json'?JSON.stringify(value):value);};
    if(request.method==='GET'&&request.url==='/')return send(200,page,'text/html; charset=utf-8');
    if(request.method==='GET'&&request.url==='/health')return send(200,{testOnly:true,runId});
    if(request.method==='GET'&&request.url==='/state')return send(200,{testOnly:true,runId,events});
    if(request.method!=='POST'||request.url!=='/report')return send(404,{error:'Not found'});
    if(request.headers.origin!=='https://127.0.0.1:4445'||request.headers['content-type']!=='application/json')return send(403,{error:'Fixture origin required'});
    let body='',tooLarge=false;
    request.on('data',chunk=>{body+=chunk;if(Buffer.byteLength(body)>8192){tooLarge=true;request.destroy();}});
    request.on('end',()=>{
      if(tooLarge)return;
      try{
        const event=JSON.parse(body);
        if(event.runId!==runId||!['schedule-pending','schedule-delivery','clear','inspect'].includes(event.action)||!event.result||typeof event.result!=='object'||events.length>=100)throw new Error('Invalid event');
        events.push({action:event.action,result:event.result,receivedAt:new Date().toISOString()});send(200,{recorded:true});
      }catch{send(400,{error:'Invalid fixture event'});}
    });
  });
  return {server,runId,events};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {server,runId}=createReminderFixture({key:readFileSync(process.env.MILOROUTE_TEST_TLS_KEY),cert:readFileSync(process.env.MILOROUTE_TEST_TLS_CERT)});
  server.listen(4445,'127.0.0.1',()=>console.log(JSON.stringify({testOnly:true,origin:'https://127.0.0.1:4445',runId})));
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});
}
