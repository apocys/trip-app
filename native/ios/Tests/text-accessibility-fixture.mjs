/** TEST ONLY: isolated ordinary WKWebView Dynamic Type acceptance. No providers or sensors. */
import https from 'node:https';
import {randomUUID} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const output=process.env.MILOROUTE_TEXT_QA_OUTPUT;
if(!output)throw new Error('Set owned output directory');
mkdirSync(output,{recursive:true});const records=[],runId=randomUUID();
writeFileSync(output+'/telemetry.json','[]');
const page=`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px system-ui;padding:12px;background:#f7f5eb}input{font:16px system-ui;padding:10px;width:90%}button{font:13px system-ui;min-height:44px;padding:12px;border-radius:18px;border:0;background:#236349;color:white;display:block;margin:12px 0;white-space:normal}#icon{width:48px;height:48px;background:#c8decf;border-radius:50%}#qaStatus{font:12px system-ui}</style><label for="departure">Unsaved departure</label><input id="departure" aria-label="Unsaved departure"><button id="english">Navigate to next stop</button><button id="french">Naviguer vers la prochaine étape</button><span id="glyph">Navigation</span><div id="icon"></div><p id="qaStatus">Preparing text check</p><script>
const runId=${JSON.stringify(runId)},instance=crypto.randomUUID(),loadCount=1;let enlargedSeen=false;
function bounds(e){const r=e.getBoundingClientRect();return {width:r.width,height:r.height,x:r.x,y:r.y};}
function observe(reason){
const percentage=parseFloat(document.documentElement.style.getPropertyValue('-webkit-text-size-adjust'));
if(percentage>200)enlargedSeen=true;
const range=document.createRange();range.selectNodeContents(document.querySelector('#glyph'));
const r=range.getBoundingClientRect(),field=document.querySelector('#departure');
const record={testOnly:true,runId,instance,loadCount,reason,time:Date.now(),percentage,glyph:{width:r.width,height:r.height},english:bounds(document.querySelector('#english')),french:bounds(document.querySelector('#french')),icon:bounds(document.querySelector('#icon')),active:document.activeElement.id,value:field.value,viewport:{width:innerWidth,height:innerHeight,scale:visualViewport.scale}};
if(field.value==='Paris unsaved QA')document.querySelector('#qaStatus').textContent=percentage>200?'Text enlarged ready':enlargedSeen?'Text restored ready':'Text baseline ready';
fetch('/__qa/telemetry',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(record)}).catch(()=>{});
}
new MutationObserver(()=>observe('native-root-style')).observe(document.documentElement,{attributes:true,attributeFilter:['style']});
addEventListener('input',()=>observe('input'));setInterval(()=>observe('observation'),500);observe('load');
</script></html>`;
const server=https.createServer({key:readFileSync(process.env.MILOROUTE_TEST_TLS_KEY),cert:readFileSync(process.env.MILOROUTE_TEST_TLS_CERT)},async(req,res)=>{
 if(req.url==='/__qa/telemetry'&&req.method==='POST'){
  if(req.headers.origin!=='https://127.0.0.1:4459'){res.writeHead(403);res.end();return;}
  let body='';for await(const part of req){body+=part;if(body.length>50000){res.writeHead(413);res.end();return;}}
  const record=JSON.parse(body);if(record.runId!==runId){res.writeHead(403);res.end();return;}
  records.push(record);writeFileSync(output+'/telemetry.json',JSON.stringify(records,null,2));res.writeHead(204);res.end();return;
 }
 if(req.url==='/__qa/state'){res.setHeader('content-type','application/json');res.end(JSON.stringify(records.at(-1)??{}));return;}
 res.setHeader('content-type','text/html');res.end(page);
});
server.listen(4459,'127.0.0.1',()=>console.log('TEST ONLY Dynamic Type fixture https://127.0.0.1:4459'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});
