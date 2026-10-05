import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile('public/sw.js','utf8');
function fixture({missing=false}={}){
 const handlers={},calls=[],deleted=[];let claimed=0;
 const current=new Map([['/index.html',new Response('A document')],['/app.js',new Response('A module')]]);
 if(missing)current.delete('/app.js');
 const cache={match:async request=>current.get(typeof request==='string'?new URL(request,'https://trip.test').pathname:new URL(request.url).pathname)?.clone()};
 const caches={open:async name=>{calls.push(['open',name]);return cache;},match:async()=>new Response('B foreign-cache module'),keys:async()=>['unrelated-sentinel','miloroute-shell-v1',source.match(/const CACHE = '([^']+)'/)[1]],delete:async name=>{deleted.push(name);return true;}};
 const self={location:{origin:'https://trip.test'},clients:{claim:()=>{claimed++;},matchAll:async()=>[]},addEventListener:(name,handler)=>handlers[name]=handler};
 vm.runInNewContext(source.replace(/const SHELL = \[.*?\];/,"const SHELL = ['/index.html','/app.js'];"),{self,caches,fetch:async()=>{calls.push(['network']);return new Response('B network document/module');},URL,Response,Request,crypto:globalThis.crypto});
 return {calls,deleted,get claimed(){return claimed;},async fetch(path,mode='same-origin'){
  let result;handlers.fetch({request:{method:'GET',url:'https://trip.test'+path,mode,headers:new Headers()},respondWith:value=>result=value});return result?await result:null;
 },async activate(){let promise;handlers.activate({waitUntil:value=>promise=value});await promise;}};
}
test('controlled app navigations keep the active document even when a newer deployment is online',async()=>{
 const f=fixture();for(const path of ['/','/?revision=B','/index.html?revision=B'])assert.equal(await(await f.fetch(path,'navigate')).text(),'A document');assert.equal(f.calls.some(([kind])=>kind==='network'),false);
});
test('module queries use only the active named shell cache',async()=>{
 const f=fixture();assert.equal(await(await f.fetch('/app.js?revision=B')).text(),'A module');assert.equal(f.calls.some(([kind])=>kind==='open'),true);
});
test('missing active modules reject candidate and network fallbacks',async()=>{
 const f=fixture({missing:true});assert.equal((await f.fetch('/app.js')).status,503);assert.equal(f.calls.some(([kind])=>kind==='network'),false);
});
test('activation preserves unrelated caches and never claims an already loaded document',async()=>{
 const f=fixture();await f.activate();assert.deepEqual(f.deleted,['miloroute-shell-v1']);assert.equal(f.claimed,0);
});
test('other documents, API, data and external-frame requests remain outside the shell',async()=>{
 const f=fixture();for(const path of ['/api/route','/data/places.json','/google-venue.html','/TEST-ONLY-away.html'])assert.equal(await f.fetch(path,'navigate'),null);
});

function installer({fault=null,existing=false,beforeAssetFetch=null,beforePut=null}={}){
 const body={'/index.html':'<!doctype html>A','/app.js':'export const release="A";'},hash=bytes=>globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(bytes)).then(bytes=>Buffer.from(bytes).toString('hex'));
 return (async()=>{
  const manifest=JSON.stringify({schemaVersion:1,assets:Object.fromEntries(await Promise.all(Object.entries(body).map(async([url,text])=>[url,await hash(text)])))}),release=await hash(manifest),handlers={},stored=new Map(),removed=[],requests=[];
  const cache={put:async(url,value)=>{await beforePut?.(url);stored.set(url,await value.text());}};
  const caches={keys:async()=>existing?['test-candidate']:[],open:async()=>cache,delete:async name=>{removed.push(name);stored.clear();return true;}};
  const self={location:{origin:'https://trip.test'},addEventListener:(name,handler)=>handlers[name]=handler};
  const fetch=async request=>{
   requests.push({path:new URL(request.url).pathname,cache:request.cache});const url=new URL(request.url).pathname;
   if(url==='/shell-manifest.json')return new Response(manifest+(fault==='manifest'?' ':''));
   await beforeAssetFetch?.(url);
   if(url==='/app.js'&&fault==='network')throw Error('TEST ONLY disconnect');
   const mime=url.endsWith('.js')?'text/javascript':'text/html';
   const response=new Response(body[url]+(url==='/app.js'&&fault==='bytes'?'changed':''),{status:url==='/app.js'&&fault==='missing'?404:200,headers:{'Content-Type':url==='/app.js'&&fault==='mime'?'text/html':mime}});
   if(url==='/app.js'&&fault==='redirect')Object.defineProperty(response,'redirected',{value:true});return response;
  };
  class WebRequest extends Request{constructor(url,options){super(new URL(url,'https://trip.test'),options);}}
  vm.runInNewContext(source.replace(/const CACHE = '[^']+';/,"const CACHE = 'test-candidate';").replace(/const RELEASE = '[^']+';/,`const RELEASE = '${release}';`).replace(/const SHELL = \[.*?\];/,"const SHELL = ['/index.html','/app.js'];"),{self,caches,fetch,URL,Response,Request:WebRequest,TextDecoder,Uint8Array,crypto:globalThis.crypto});
  return {stored,removed,requests,async run(){let promise;handlers.install({waitUntil:value=>promise=value});await promise;}};
 })();
}
test('installer accepts only a whole hash-bound document/module candidate and bypasses HTTP cache',async()=>{
 const f=await installer();await f.run();assert.deepEqual([...f.stored.keys()].sort(),['/app.js','/index.html']);assert.ok(f.requests.every(row=>row.cache==='no-store'));assert.deepEqual(f.removed,[]);
});
for(const fault of ['manifest','bytes','mime','missing','network','redirect'])test(`installer rejects ${fault} without leaving a candidate cache`,async()=>{
 const f=await installer({fault});await assert.rejects(f.run());if(fault==='manifest'){assert.deepEqual(f.removed,[]);assert.equal(f.requests.length,1);}else assert.deepEqual(f.removed,['test-candidate']);
});
for(const heldPhase of ['fetch','put'])test(`failed installer drains a pending sibling ${heldPhase} before rejecting and deleting its candidate`,async()=>{
 let release,markStarted,finished=false;
 const held=new Promise(resolve=>release=resolve),started=new Promise(resolve=>markStarted=resolve);
 const hold=async url=>{if(url==='/index.html'){markStarted();await held;}};
 const f=await installer({fault:'network',beforeAssetFetch:async url=>{if(heldPhase==='fetch')await hold(url);if(url==='/app.js')await started;},beforePut:heldPhase==='put'?hold:null});
 const result=f.run().then(()=>{finished=true;return null;},error=>{finished=true;return error;});
 try{
  await started;await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(f.removed,[],'The failed candidate must survive until every sibling operation has drained');
  assert.equal(finished,false,'Installation must remain pending while a sibling can still write');
 }finally{release();await result;}
 assert.match(String(await result),/TEST ONLY disconnect/);
 assert.deepEqual(f.removed,['test-candidate']);assert.deepEqual([...f.stored],[],'Cleanup after the last write must leave no failed candidate entries');
});
test('failed same-release reinstall never removes the existing active cache',async()=>{
 const f=await installer({fault:'network',existing:true});await assert.rejects(f.run());assert.deepEqual(f.removed,[]);
});

import {verifyLiteralDependencies,refreshShell,verifyShell} from '../scripts/shell-release-lib.mjs';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
test('literal executable imports and document links cannot silently escape the listed shell',()=>{
 const paths=['/app.js','/helper.mjs','/styles.css'];
 verifyLiteralDependencies('/app.js',"import {x} from './helper.mjs'; await import('./helper.mjs'); /* typeof import('./types.mjs') */",paths);
 verifyLiteralDependencies('/index.html','<script src="/app.js"></script><link rel="stylesheet" href="/styles.css">',paths);
 for(const text of ["import {x} from './missing.mjs';","import main, * as helpers from './missing.mjs';","await import('./missing.mjs');","export {x} from './missing.mjs';","import 'https://example.test/module.mjs';"])assert.throws(()=>verifyLiteralDependencies('/app.js',text,paths),/Unlisted/);
 assert.throws(()=>verifyLiteralDependencies('/index.html','<script src="/missing.js"></script>',paths),/Unlisted/);
});
test('refresh binds cache identity to asset bytes and verification rejects a stale deployment manifest',async()=>{
 const root=await mkdtemp(path.join(tmpdir(),'shell-manifest-test-'));
 try{
  await mkdir(path.join(root,'public'));await writeFile(path.join(root,'public/sw.js'),"const CACHE = 'miloroute-shell-v133';\nconst RELEASE = 'pending';\nconst SHELL = ['/index.html','/app.js'];");
  await writeFile(path.join(root,'public/index.html'),'<script src="/app.js"></script>');await writeFile(path.join(root,'public/app.js'),'export const version=1;');
  const first=await refreshShell(root);assert.equal(await verifyShell(root),first);
  await writeFile(path.join(root,'public/app.js'),'export const version=2;');await assert.rejects(verifyShell(root),/shell changed/);
  const second=await refreshShell(root);assert.notEqual(first,second);assert.equal(await verifyShell(root),second);assert.match(await readFile(path.join(root,'public/sw.js'),'utf8'),new RegExp('v133-'+second));
 }finally{await rm(root,{recursive:true,force:true});}
});
