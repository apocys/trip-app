/** TEST ONLY loopback HTTPS page for a debug emulator. No accounts or provider calls. */
import https from 'node:https';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {buildNavigationHandoffs,navigationShareText} from '../../../public/navigation.mjs';
import {deviceFixturePage} from './device-fixture.mjs';
import {organicFixturePage} from './organic-fixture.mjs';

export function shareFixturePage(session) {
  const handoff=buildNavigationHandoffs({origin:{label:'TEST ONLY Tour Eiffel',coordinates:[2.2945,48.8584]},destination:{label:'TEST ONLY Promenade des Anglais',coordinates:[7.2619,43.6944]},stops:[
    {label:'TEST ONLY Arc de Triomphe',coordinates:[2.295,48.8738]},
    {label:'TEST ONLY Musée du Louvre',coordinates:[2.3364,48.8606]},
    {label:'TEST ONLY Notre-Dame de Paris',coordinates:[2.3499,48.853]},
    {label:'TEST ONLY Château de Versailles',coordinates:[2.1204,48.8049]},
    {label:'TEST ONLY Hospices de Beaune',coordinates:[4.8386,47.0225]},
    {label:'TEST ONLY Place Bellecour',coordinates:[4.8322,45.7578]},
    {label:'TEST ONLY Place de la Comédie',coordinates:[3.8793,43.6082]},
    {label:'TEST ONLY Palais des Papes',coordinates:[4.8075,43.9508]}
  ]});
  const links=navigationShareText(handoff,'TEST ONLY Part');
  const text=(links+'\n\n'+('TEST ONLY synthetic trip. No reservation or real traveller.\n'.repeat(150))).slice(0,6000);
  if(handoff.google.length!==3||text.length!==6000)throw new Error('Invalid multipart share fixture');
  const setup=JSON.stringify({session,text,url:handoff.google[0].url}).replace(/</g,'\\u003c');
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TEST ONLY Android share return</title><style>body{margin:20px;background:#f5f5ec;color:#214537;font:16px system-ui}h1{font-size:22px}button{display:block;width:100%;min-height:52px;margin:14px 0;border:0;border-radius:14px;background:#355947;color:#fff;font:600 16px system-ui}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;background:white;padding:16px;border-radius:14px}</style><h1>TEST ONLY Android share return</h1><p>Public landmarks. Dismiss sharing without choosing a recipient.</p><button id="share" type="button">Share test trip</button><button id="haptic" type="button">Test native return</button><pre id="status" aria-live="polite">Waiting for native bridge.</pre><script>
const setup=${setup};
const positive={testOnly:true,scenario:'share-return',marker:'TEST ONLY',readyCount:0,share:{calls:0,result:null,error:null},haptic:{calls:0,result:null,error:null}};
let revision=0;
function post(){const data={testOnly:true,fixture:'android-share-v1',session:setup.session,revision:++revision,nativeReady:positive.readyCount>0,positive};const body=JSON.stringify(data);document.getElementById('status').textContent=JSON.stringify({ready:positive.readyCount,share:positive.share,haptic:positive.haptic},null,2);void fetch('/report',{method:'POST',headers:{'content-type':'application/json'},body}).catch(()=>{});}
function action(name,payload){const state=positive[name];state.calls++;state.result=null;state.error=null;let pending;try{pending=window.MilorouteNative[name](payload);}catch(error){state.error=String(error?.message??'Unavailable');post();return;}post();Promise.resolve(pending).then(result=>{state.result=result;post();},error=>{state.error=String(error?.message??'Unavailable').slice(0,200);post();});}
document.getElementById('share').onclick=()=>action('share',{title:'TEST ONLY multipart trip',text:setup.text,url:setup.url});
document.getElementById('haptic').onclick=()=>action('haptic');
window.addEventListener('miloroute-native-ready',()=>{positive.readyCount++;post();});post();
</script></html>`;
}

export async function createShareFixture({key,cert,scenario='share-return'}) {
  if(!['share-return','location-reminder','reminder-cancel','organic-absent','organic-return'].includes(scenario))throw new Error('Unknown TEST ONLY native fixture scenario');
  const organic=scenario.startsWith('organic-');
  const fixture=organic?'android-organic-v1':scenario==='share-return'?'android-share-v1':'android-capabilities-v1';
  const buildPage=organic?organicFixturePage:scenario==='share-return'?shareFixturePage:deviceFixturePage;
  let session=null,revision=0,report={testOnly:true,fixture,nativeReady:false};
  const json=(response,status,value)=>{response.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});response.end(JSON.stringify(value));};
  return https.createServer({key,cert},async(request,response)=>{
    const origin='https://127.0.0.1:4444';
    if(request.headers.origin&&request.headers.origin!==origin)return json(response,403,{testOnly:true,error:'origin'});
    if(request.url==='/'&&request.method==='GET'){
      session=randomUUID();revision=0;report={testOnly:true,fixture,nativeReady:false};
      response.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});response.end(buildPage(session,scenario));return;
    }
    if(request.url==='/test-only-missing'&&request.method==='GET'){
      response.writeHead(404,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});
      response.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>TEST ONLY missing page</title><h1>TEST ONLY HTTP 404</h1><p>No service or provider was called.</p></html>');return;
    }
    if(request.url==='/report'&&request.method==='GET')return json(response,200,report);
    if(request.url!=='/report'||request.method!=='POST')return json(response,404,{testOnly:true,error:'fixture-only'});
    try{
      let bytes=0;const chunks=[];
      for await(const chunk of request){bytes+=chunk.length;if(bytes>4096)return json(response,413,{testOnly:true,error:'size'});chunks.push(chunk);}
      const data=JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if(data?.testOnly!==true||data.fixture!==fixture||data.session!==session||!Number.isSafeInteger(data.revision)||data.revision<1||data.positive?.testOnly!==true||data.positive.scenario!==scenario)return json(response,400,{testOnly:true,error:'fixture-report'});
      if(data.revision>revision){revision=data.revision;report=data;}
      json(response,200,{testOnly:true,recorded:true});
    }catch{json(response,400,{testOnly:true,error:'fixture-report'});}
  });
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const args=process.argv.slice(2);
  if(![4,6].includes(args.length)||args[0]!=='--key'||args[2]!=='--cert'||args.length===6&&args[4]!=='--scenario')throw new Error('TEST ONLY: use --key /absolute/test-key.pem --cert /absolute/test-cert.pem [--scenario location-reminder|reminder-cancel|organic-absent|organic-return]');
  if(!args[1].startsWith('/')||!args[3].startsWith('/'))throw new Error('Fixture certificate paths must be absolute');
  const scenario=args[5]??'share-return';
  const server=await createShareFixture({key:await readFile(args[1]),cert:await readFile(args[3]),scenario});
  server.listen(4444,'127.0.0.1',()=>console.log('TEST ONLY '+scenario+' fixture: https://127.0.0.1:4444; no providers or passive actions.'));
  for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>{server.closeAllConnections();server.close(()=>process.exit(0));});
}
