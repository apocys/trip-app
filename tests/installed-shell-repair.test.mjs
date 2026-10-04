import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
const source=await readFile('public/sw.js','utf8');
const origin='https://trip.test',endpoint='/__miloroute/repair';
const digest=async text=>Buffer.from(await webcrypto.subtle.digest('SHA-256',new TextEncoder().encode(text))).toString('hex');
async function fixture({missing='/app.js',fault=null,timeout=null}={}){
 const bodies={'/index.html':'<!doctype html>A','/app.js':'export const release="A";'};
 const manifest=JSON.stringify({schemaVersion:1,assets:Object.fromEntries(await Promise.all(Object.entries(bodies).map(async([url,body])=>[url,await digest(body)])))});
 const release=await digest(manifest),name='test-active-'+release,stores=new Map(),handlers={},requests=[],removed=[],writes=[];let currentFault=fault,claimed=0;
 stores.set(name,new Map(Object.entries(bodies).map(([url,body])=>[url,new Response(body,{headers:{'Content-Type':url.endsWith('.js')?'text/javascript':'text/html'}})])));
 if(missing==='whole')stores.delete(name);else if(missing)stores.get(name).delete(missing);
 stores.set('unrelated-sentinel',new Map([['/keep',new Response('sentinel')]]));
 const caches={keys:async()=>[...stores.keys()],delete:async key=>{removed.push(key);if(currentFault==='cleanup-stall')return new Promise(()=>{});return stores.delete(key);},open:async key=>{
  if(currentFault==='stage-open-late'&&key.startsWith('miloroute-repair-'))await new Promise(resolve=>setTimeout(resolve,60));
  if(!stores.has(key))stores.set(key,new Map());const entries=stores.get(key);
  return {match:async input=>entries.get(typeof input==='string'?new URL(input,origin).pathname:new URL(input.url).pathname)?.clone(),put:async(input,response)=>{
   const url=typeof input==='string'?new URL(input,origin).pathname:new URL(input.url).pathname;
   if(currentFault==='merge'&&key===name&&url==='/app.js')throw Error('TEST ONLY cache write failed');
   if(currentFault==='merge-stall'&&key===name&&url==='/app.js')return new Promise(()=>{});
   writes.push([key,url]);entries.set(url,response.clone());}};
 }};
 const self={location:{origin},clients:{get:async id=>id==='valid'?{url:origin+'/?revision=A'}:id==='foreign'?{url:'https://foreign.test/'}:null,claim:()=>claimed++},addEventListener:(event,handler)=>handlers[event]=handler};
 class WebRequest extends Request{constructor(input,options){super(new URL(input,origin),options);}}
 const fetch=async request=>{
  const url=new URL(request.url).pathname;requests.push({url,cache:request.cache,redirect:request.redirect});
  if(currentFault==='offline')throw Error('TEST ONLY offline');
  if(currentFault==='fetch-stall')return new Promise(()=>{});
  if(currentFault==='stream-stall'&&url==='/app.js')return new Response(new ReadableStream({start(){}}),{headers:{'Content-Type':'text/javascript'}});
  if(currentFault==='stream-size'&&url==='/app.js')return new Response(new ReadableStream({start(controller){controller.enqueue(new Uint8Array(2*1024*1024+1));controller.close();}}),{headers:{'Content-Type':'text/javascript'}});
  if(url==='/shell-manifest.json')return new Response(manifest+(currentFault==='manifest'?' ':''),{headers:{'Content-Type':currentFault==='manifest-mime'?'text/html':'application/json',...(currentFault==='manifest-size'?{'Content-Length':'999999999'}:{})}});
  const mime=url.endsWith('.js')?'text/javascript':'text/html';
  const response=new Response(bodies[url]+(currentFault==='hash'&&url==='/app.js'?'bad':''),{status:currentFault==='missing'&&url==='/app.js'?404:200,headers:{'Content-Type':currentFault==='mime'&&url==='/app.js'?'text/html':mime,...(currentFault==='size'?{'Content-Length':'999999999'}:{})}});
  if(currentFault==='redirect'&&url==='/app.js')Object.defineProperty(response,'redirected',{value:true});return response;
 };
 vm.runInNewContext(source.replace('REPAIR_TIMEOUT = 45000','REPAIR_TIMEOUT = '+(timeout??45000)).replace('TOTAL_LIMIT = 16 * 1024 * 1024','TOTAL_LIMIT = '+(currentFault==='aggregate-size'?30:16*1024*1024)).replace(/const CACHE = '[^']+';/,`const CACHE = '${name}';`).replace(/const RELEASE = '[^']+';/,`const RELEASE = '${release}';`).replace(/const SHELL = \[.*?\];/,"const SHELL = ['/index.html','/app.js'];"),{self,caches,fetch,URL,URLSearchParams,ReadableStream,Headers,Response,Request:WebRequest,TextDecoder,TextEncoder,Uint8Array,AbortController,setTimeout,clearTimeout,crypto:webcrypto});
 return {stores,name,requests,removed,writes,get claimed(){return claimed;},setFault(value){currentFault=value;},async request(path='/',{method='GET',lang='en',clientId='valid',requestOrigin=origin,mode='navigate',contentType='application/x-www-form-urlencoded',body}={}){
  let response,promise;const request=new WebRequest(path,{method,headers:method==='POST'?{'Origin':requestOrigin,'Content-Type':contentType}: {},...(method==='POST'?{body:body??'lang='+lang}:{})});Object.defineProperty(request,'mode',{value:mode});
  handlers.fetch({request,clientId,respondWith:value=>response=value,waitUntil:value=>promise=value});if(promise)await promise;return response?await response:null;
 }};
}
test('missing installed startup module offers embedded recovery without fetching or touching unrelated caches',async()=>{
 const f=await fixture();const response=await f.request();assert.equal(response.status,503);const html=await response.text();assert.match(html,/data-shell-repair/);assert.doesNotMatch(html,/<script|<link[^>]+stylesheet|<img[^>]+src=/);assert.equal(f.requests.length,0);assert.equal(f.claimed,0);assert.deepEqual(f.removed,[]);assert.match(response.headers.get('Content-Security-Policy'),/default-src 'none'/);
});
for(const missing of ['/index.html','whole'])test(`missing ${missing} gets standalone recovery`,async()=>{
 const f=await fixture({missing});assert.match(await(await f.request('/?lang=fr')).text(),/Réparer/);assert.equal(f.requests.length,0);
});
test('healthy navigation remains exact active document without repair traffic',async()=>{
 const f=await fixture({missing:null});assert.equal(await(await f.request('/?revision=B')).text(),'<!doctype html>A');assert.equal(f.requests.length,0);
});
test('deliberate repair stages verified bytes, preserves unrelated data and requires explicit reopen',async()=>{
 const f=await fixture();const response=await f.request(endpoint,{method:'POST',lang:'fr'});assert.equal(response.status,200);const html=await response.text();assert.match(html,/data-shell-reopen/);assert.match(html,/Rouvrir/);assert.doesNotMatch(html,/http-equiv=.refresh|<script/);assert.equal(await(await f.request('/')).text(),'<!doctype html>A');assert.ok(f.requests.every(row=>row.cache==='no-store'&&row.redirect==='error'));assert.equal(f.requests.length,3);assert.equal(f.claimed,0);assert.equal(await f.stores.get('unrelated-sentinel').get('/keep').text(),'sentinel');assert.ok(f.removed.every(key=>key.startsWith('miloroute-repair-')));assert.equal([...f.stores.keys()].some(key=>key.startsWith('miloroute-repair-')),false);
});
for(const fault of ['offline','manifest','manifest-mime','hash','mime','missing','redirect','size'])test(`repair rejects ${fault}, keeps existing bytes, and succeeds on deliberate retry`,async()=>{
 const f=await fixture({fault});assert.equal((await f.request(endpoint,{method:'POST'})).status,503);assert.equal(f.stores.get(f.name).has('/app.js'),false);assert.equal(await f.stores.get(f.name).get('/index.html').text(),'<!doctype html>A');assert.equal([...f.stores.keys()].some(key=>key.startsWith('miloroute-repair-')),false);f.setFault(null);assert.equal((await f.request(endpoint,{method:'POST'})).status,200);
});
test('partial merge failure never claims success or deletes active entries; retry completes same-release bytes',async()=>{
 const f=await fixture({fault:'merge'});assert.equal((await f.request(endpoint,{method:'POST'})).status,503);assert.equal(await f.stores.get(f.name).get('/index.html').text(),'<!doctype html>A');assert.equal(f.removed.includes(f.name),false);f.setFault(null);assert.equal((await f.request(endpoint,{method:'POST'})).status,200);
});
for(const options of [{clientId:''},{clientId:'foreign'},{requestOrigin:'https://foreign.test'},{contentType:'text/plain'},{body:'lang=en&url=https%3A%2F%2Fforeign.test'},{body:'lang=xx'},{body:'lang=en&lang=fr'},{body:'x'.repeat(200)},{mode:'same-origin'}])test(`repair refuses unauthorized or malformed form ${JSON.stringify(options)}`,async()=>{
 const f=await fixture();const response=await f.request(endpoint,{method:'POST',...options});assert.equal(response.status,403);assert.equal(f.requests.length,0);
});

test('concurrent deliberate forms coalesce into one verified repair, with each language preserved',async()=>{
 const f=await fixture();const responses=await Promise.all([f.request(endpoint,{method:'POST',lang:'en'}),f.request(endpoint,{method:'POST',lang:'fr'})]);assert.ok(responses.every(response=>response.status===200));assert.match(await responses[0].text(),/lang="en"/);assert.match(await responses[1].text(),/lang="fr"/);assert.equal(f.requests.length,3);
});
for(const fault of ['fetch-stall','stream-stall'])test(`total deadline bounds ${fault} without false completion`,async()=>{
 const f=await fixture({fault,timeout:25});const start=Date.now();const response=await f.request(endpoint,{method:'POST'});assert.equal(response.status,503);assert.ok(Date.now()-start<1000);assert.equal(f.stores.get(f.name).has('/app.js'),false);
});
test('stream without Content-Length remains byte-bounded before active merge',async()=>{
 const f=await fixture({fault:'stream-size'});assert.equal((await f.request(endpoint,{method:'POST'})).status,503);assert.equal(f.stores.get(f.name).has('/app.js'),false);
});
test('a stalled staging cleanup cannot hold the repair response forever',async()=>{
 const f=await fixture({fault:'cleanup-stall'});const start=Date.now();assert.equal((await f.request(endpoint,{method:'POST'})).status,200);assert.ok(Date.now()-start<2000);assert.equal(await f.stores.get(f.name).get('/app.js').text(),'export const release="A";');assert.equal(f.removed.includes(f.name),false);
});

for(const fault of ['manifest-size','aggregate-size'])test(`repair bounds ${fault} before active writes`,async()=>{
 const f=await fixture({fault});assert.equal((await f.request(endpoint,{method:'POST'})).status,503);assert.equal(f.writes.filter(([name])=>name===f.name).length,0);if(fault==='manifest-size')assert.equal(f.requests.length,1);
});
test('late non-abortable staging open is cleaned without completing a timed-out repair',async()=>{
 const f=await fixture({fault:'stage-open-late',timeout:20});assert.equal((await f.request(endpoint,{method:'POST'})).status,503);await new Promise(resolve=>setTimeout(resolve,100));assert.equal([...f.stores.keys()].some(key=>key.startsWith('miloroute-repair-')),false);assert.equal(f.stores.get(f.name).has('/app.js'),false);
});
test('a stalled active-cache write returns bounded failure without deleting existing files',async()=>{
 const f=await fixture({fault:'merge-stall',timeout:20});assert.equal((await f.request(endpoint,{method:'POST'})).status,503);assert.equal(await f.stores.get(f.name).get('/index.html').text(),'<!doctype html>A');assert.equal(f.removed.includes(f.name),false);
});
test('new deployment manifest gives unavailable-version copy without ineffective reload or close-tab advice',async()=>{
 const f=await fixture({fault:'manifest'});const response=await f.request(endpoint,{method:'POST'});assert.equal(response.status,503);const html=await response.text();assert.match(html,/This version’s files are unavailable/);assert.doesNotMatch(html,/close.*tabs|reload|data-shell-reopen/i);assert.equal(f.requests.length,1);
});
