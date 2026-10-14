import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createGoogleVenueDetails} from '../public/google-venue-details-ui.mjs';
import {googleVenueDetailsMessages} from '../public/google-venue-details-i18n.mjs';
const CLOCK=Date.parse('2026-10-03T08:00:00Z'),clone=structuredClone;
const venue=()=>({namespace:'restaurant-osm',id:'node-123',name:'TEST ONLY Café Central',address:'12 Test street, Paris',coordinates:[2.35,48.85]});
const ready=()=>({status:'ready',frameUrl:'/google-venue.html?token='+'a'.repeat(48),venue:{kind:'restaurant',name:venue().name,address:venue().address},expiresAt:new Date(CLOCK+60000).toISOString()});
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
function dom(t){
 const restore=(name,value)=>{const before=Object.getOwnPropertyDescriptor(globalThis,name);Object.defineProperty(globalThis,name,{value,writable:true,configurable:true});t.after(()=>before?Object.defineProperty(globalThis,name,before):delete globalThis[name]);};
 class Node{
  constructor(tag='div'){this.tagName=tag;this.children=[];this.attrs=new Map();this.handlers=new Map();this.dataset={};this.style={};this.open=false;this.isConnected=true;this.classList={add:()=>{}};this._text='';this._html='';}
  setAttribute(name,value){this.attrs.set(name,String(value));}getAttribute(name){return this.attrs.get(name)??null;}hasAttribute(name){return this.attrs.has(name);}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}replaceChildren(...nodes){this.children.forEach(node=>node.isConnected=false);this.children=[];this.append(...nodes);}
  remove(){this.isConnected=false;if(this.parent)this.parent.children=this.parent.children.filter(node=>node!==this);}
  addEventListener(name,callback){if(!this.handlers.has(name))this.handlers.set(name,new Set());this.handlers.get(name).add(callback);}removeEventListener(name,callback){this.handlers.get(name)?.delete(callback);}fire(name,event={}){for(const callback of this.handlers.get(name)??[])callback({preventDefault(){},...event});}
  querySelectorAll(selector){const matches=node=>selector==='img[data-milo]'?node.tagName==='img'&&node.hasAttribute('data-milo'):selector.startsWith('[')?node.hasAttribute(selector.slice(1,-1)):node.tagName===selector;return this.children.flatMap(node=>[...(matches(node)?[node]:[]),...node.querySelectorAll(selector)]);}querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
  set textContent(value){this._text=value;this.replaceChildren();}get textContent(){return this._text;}
  set innerHTML(value){this._html=value;this.replaceChildren();if(value.includes('data-milo')){const image=new Node('img'),span=new Node('span');image.setAttribute('data-milo','');this.append(image,span);}}get innerHTML(){return this._html;}
  getBoundingClientRect(){return {width:52,height:52,top:0,left:0,bottom:52,right:52};}focus(){document.activeElement=this;}showModal(){this.open=true;}close(){this.open=false;this.fire('close');}
 }
 const document={hidden:true,activeElement:null,createElement:tag=>new Node(tag),addEventListener(){},removeEventListener(){},getElementById:()=>null};
 const events=new Node(),dialog=new Node('dialog');dialog.ownerDocument=document;
 restore('document',document);restore('window',{innerWidth:390,innerHeight:844,matchMedia:()=>({matches:true,addEventListener(){}})});restore('navigator',{onLine:true});restore('addEventListener',events.addEventListener.bind(events));restore('removeEventListener',events.removeEventListener.bind(events));
 t.mock.method(Date,'now',()=>CLOCK);
 return {dialog,document,Node,events,frames:()=>dialog.querySelectorAll('iframe'),status:()=>dialog.querySelector('[data-google-venue-status]').getAttribute('data-google-venue-state')};
}
test('only explicit valid venue opening prepares a local opaque frame and language rendering preserves it',async t=>{
 const f=dom(t),calls=[];let language='en';const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=>language,request:async(...args)=>{calls.push(args);return ready();}});t.after(()=>controller.destroy());
 assert.equal(calls.length,0);controller.render();assert.equal(calls.length,0);const source=venue(),before=clone(source);assert.equal(await controller.open(source),true);assert.deepEqual(source,before);assert.deepEqual(calls[0][0],source);assert.ok(calls[0][1].signal instanceof AbortSignal);
 const frame=f.frames()[0];assert.equal(frame.src,ready().frameUrl+'&language=en');assert.equal(frame.getAttribute('sandbox'),'allow-scripts allow-popups allow-popups-to-escape-sandbox');assert.equal(frame.getAttribute('referrerpolicy'),'strict-origin-when-cross-origin');assert.doesNotMatch(frame.getAttribute('sandbox'),/allow-same-origin/);assert.equal(f.status(),'ready');
 language='fr';controller.render();assert.equal(f.frames()[0],frame);assert.equal(frame.src,ready().frameUrl+'&language=en');assert.equal(calls.length,1);assert.equal(f.dialog.querySelector('h2').textContent,googleVenueDetailsMessages.fr.title);assert.match(f.dialog.querySelector('[data-google-venue-fallback]').href,/www.google.com\/maps\/search/);
});
test('remote, malformed, extra-query, noncanonical and expired ready responses cannot mount a frame',async t=>{
 const f=dom(t);for(const mutate of [r=>r.frameUrl='https://evil.example/frame',r=>r.frameUrl='//evil.example/frame',r=>r.frameUrl+='&redirect=evil',r=>r.frameUrl=ready().frameUrl.toUpperCase(),r=>r.expiresAt=new Date(CLOCK).toISOString(),r=>r.expiresAt=r.expiresAt.replace('.000Z','Z'),r=>r.venue.name='bad\nlabel',r=>r.extra='unexpected']){
  const result=ready();mutate(result);const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>result});assert.equal(await controller.open(venue()),false);assert.equal(f.frames().length,0);assert.equal(f.status(),'unavailable');controller.destroy();
 }
});
test('strict descriptor boundaries reject unsupported namespaces, extra data and imprecise locations without requests',async t=>{
 const f=dom(t);let calls=0;const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>{calls++;return ready();}});t.after(()=>controller.destroy());
 for(const mutate of [v=>v.namespace='google',v=>v.id='node/123',v=>v.id='https://example.com',v=>v.name='x'.repeat(201),v=>v.address='x'.repeat(501),v=>v.coordinates=[2.3],v=>{v.coordinates=[,48];v.coordinates.extra=true;},v=>v.coordinates=[181,48],v=>v.coordinates=[2.3,NaN],v=>v.rating=5,v=>v.name='bad\nlabel']){const value=venue();mutate(value);assert.equal(await controller.open(value),false);}assert.equal(calls,0);
});
test('closing, replacement, offline and destruction cancel pending work and block late iframe creation',async t=>{
 const f=dom(t);for(const cause of ['close','replace','offline','destroy']){
  const pending=deferred(),signals=[];let count=0;const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async(_venue,{signal})=>{signals.push(signal);return ++count===1?pending.promise:{status:'unmatched'};}}),promise=controller.open(venue());
  if(cause==='close')f.dialog.close();if(cause==='replace')await controller.open({...venue(),id:'node-999'});if(cause==='offline'){navigator.onLine=false;f.events.fire('offline');}if(cause==='destroy')controller.destroy();assert.equal(signals[0].aborted,true);pending.resolve(ready());assert.equal(await promise,false);assert.equal(f.frames().length,0);navigator.onLine=true;controller.destroy();
 }
});
test('four successfully created views impose only a local soft allowance while fallback remains available',async t=>{
 const f=dom(t);let calls=0;const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>{calls++;return ready();}});t.after(()=>controller.destroy());
 for(let i=0;i<4;i++){assert.equal(await controller.open({...venue(),id:'node-'+i}),true);f.dialog.close();}assert.equal(await controller.open(venue()),false);assert.equal(calls,4);assert.equal(f.status(),'limit');assert.ok(f.dialog.querySelector('[data-google-venue-fallback]').href);assert.equal(f.frames().length,0);
});
test('offline opening makes no request and all honest provider fallback statuses remain visible',async t=>{
 const f=dom(t);let calls=0;const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>{calls++;return ready();}});t.after(()=>controller.destroy());navigator.onLine=false;assert.equal(await controller.open(venue()),false);assert.equal(calls,0);assert.equal(f.status(),'offline');navigator.onLine=true;
 for(const status of ['disabled','unavailable','unmatched']){const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'fr',request:async()=>({status})});assert.equal(await view.open(venue()),false);assert.equal(f.status(),status);assert.ok(f.dialog.querySelector('[data-google-venue-fallback]').href);view.destroy();}
});
test('EN/FR message keys match exactly',()=>assert.deepEqual(Object.keys(googleVenueDetailsMessages.en).sort(),Object.keys(googleVenueDetailsMessages.fr).sort()));

test('request deadline aborts uncooperative work and ready expiry removes the transient view',async t=>{
 const f=dom(t);t.mock.timers.enable({apis:['setTimeout']});const pending=deferred();let signal;
 const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:(_venue,options)=>{signal=options.signal;return pending.promise;}});t.after(()=>view.destroy());const opening=view.open(venue());t.mock.timers.tick(15000);assert.equal(signal.aborted,true);assert.equal(f.status(),'unavailable');pending.resolve(ready());assert.equal(await opening,false);assert.equal(f.frames().length,0);view.destroy();
 const readyView=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>ready()});t.after(()=>readyView.destroy());assert.equal(await readyView.open(venue()),true);t.mock.timers.tick(60000);assert.equal(f.frames().length,0);assert.equal(f.status(),'expired');
});
test('all supported source namespaces and colon-bearing provider IDs remain valid without changing venue declarations',async t=>{
 const f=dom(t),view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>({status:'disabled'})});t.after(()=>view.destroy());for(const namespace of ['hotel-directory','hotel-liteapi','restaurant-osm','charging-irve']){assert.equal(await view.open({...venue(),namespace,id:'provider:point-123'}),false);assert.equal(f.status(),'disabled');}
});

async function frameFixture(t,{config:patch={},importLibrary=async()=>{}}={}){
 const f=dom(t),nodes=new Map(),timers=new Map();let timerId=0;
 const config=new f.Node('script');config.textContent=JSON.stringify({browserKey:'AIzaTEST_ONLY_BROWSER_KEY',placeId:'ChIJ_TEST_ONLY',venue:{kind:'restaurant',name:venue().name,address:venue().address},language:'en',...patch});nodes.set('google-venue-config',config);
 for(const [id,tag]of [['google-venue-frame-status','p'],['google-venue-widget','div'],['google-venue-frame-fallback','a']])nodes.set(id,new f.Node(tag));
 f.document.getElementById=id=>nodes.get(id)??null;f.document.head=new f.Node('head');f.document.body=new f.Node('body');f.document.documentElement=new f.Node('html');f.document.currentScript={nonce:'TEST_ONLY_nonce'};
 const create=f.document.createElement;f.document.createElement=tag=>{const node=create(tag);if(tag==='gmp-place-details')Object.defineProperty(node,'place',{get(){throw new Error('Provider place content must not be read');}});return node;};
 const window=new f.Node('window');window.google={maps:{importLibrary}};
 const context={document:f.document,window,URL,URLSearchParams,Error,JSON,Object,Array,setTimeout:(callback,ms)=>{const id=++timerId;timers.set(id,{callback,ms});return id;},clearTimeout:id=>timers.delete(id)};
 const script=await readFile(new URL('../public/google-venue-frame.js',import.meta.url),'utf8');vm.runInNewContext(script,context);
 return {...f,nodes,window,timers,timeout(){for(const row of [...timers.values()])row.callback();},scripts:()=>f.document.head.children,widgets:()=>nodes.get('google-venue-widget').children};
}
test('classic provider frame lazily loads only Google SDK and mounts one exact-ID widget with intact content/attribution',async t=>{
 let imports=0;const f=await frameFixture(t,{importLibrary:async name=>{assert.equal(name,'places');imports++;}});
 assert.equal(f.scripts().length,1);const loader=f.scripts()[0],url=new URL(loader.src);assert.equal(url.origin,'https://maps.googleapis.com');assert.equal(url.pathname,'/maps/api/js');assert.equal(url.searchParams.get('callback'),'milorouteGoogleVenueLoaded');assert.equal(url.searchParams.get('language'),'en');assert.equal(loader.nonce,'TEST_ONLY_nonce');assert.equal(f.widgets().length,0);assert.equal(f.document.body.children.length,0,'server shell must not be duplicated');
 await f.window.milorouteGoogleVenueLoaded();await f.window.milorouteGoogleVenueLoaded();assert.equal(imports,1);assert.equal(f.widgets().length,1);const widget=f.widgets()[0];assert.equal(widget.tagName,'gmp-place-details');assert.equal(widget.children[0].getAttribute('place'),'ChIJ_TEST_ONLY');assert.deepEqual(widget.children[1].children.map(node=>node.tagName),['gmp-place-address','gmp-place-rating','gmp-place-media','gmp-place-attribution','gmp-place-opening-hours','gmp-place-phone-number','gmp-place-website','gmp-place-reviews']);widget.fire('gmp-load');assert.equal(f.timers.size,0);assert.equal(f.nodes.get('google-venue-frame-status').textContent,'Details provided by Google');
});
test('provider key/auth/library/widget failure and timeout preserve fallback and cannot mount late content',async t=>{
 for(const reason of ['invalid','script','auth','library','widget','timeout','pagehide']){
  const pending=deferred(),f=await frameFixture(t,{config:reason==='invalid'?{browserKey:'bad'}:{language:'fr'},importLibrary:reason==='library'?async()=>{throw new Error('private SDK error');}:reason==='timeout'||reason==='pagehide'?()=>pending.promise:async()=>{}});
  if(reason==='invalid')assert.equal(f.scripts().length,0);if(reason==='script')f.scripts()[0].fire('error');if(reason==='auth')f.window.gm_authFailure();if(reason==='library')await f.window.milorouteGoogleVenueLoaded();if(reason==='widget'){await f.window.milorouteGoogleVenueLoaded();f.widgets()[0].fire('gmp-error');}
  if(reason==='timeout'||reason==='pagehide'){const loading=f.window.milorouteGoogleVenueLoaded();if(reason==='timeout')f.timeout();else f.window.fire('pagehide');pending.resolve();await loading;}
  assert.equal(f.widgets().length,0);assert.ok(f.nodes.get('google-venue-frame-fallback').href.startsWith('https://www.google.com/maps/search/'));if(reason!=='pagehide')assert.match(f.nodes.get('google-venue-frame-status').textContent,/unavailable|indisponibles/);
 }
});

test('a ready reply for a different source venue cannot show a misleading exact-match frame',async t=>{
 const f=dom(t);for(const mutate of [r=>r.venue.name='Different venue',r=>r.venue.address='Different address',r=>r.venue.kind='hotel']){const result=ready();mutate(result);const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>result});t.after(()=>view.destroy());assert.equal(await view.open(venue()),false);assert.equal(f.frames().length,0);assert.equal(f.status(),'unavailable');view.destroy();}
});

test('an old queued native close event cannot revoke a newly reopened venue view',async t=>{
 const f=dom(t),view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>ready()});t.after(()=>view.destroy());
 await view.open(venue());f.dialog.close();await view.open(venue());const frame=f.frames()[0];assert.equal(f.dialog.open,true);
 // HTMLDialogElement.close() queues its close event. It may arrive after a
 // fresh explicit open; the current open state is authoritative.
 f.dialog.fire('close');assert.equal(f.frames()[0],frame);assert.equal(f.status(),'ready');assert.equal(f.dialog.open,true);
});
test('ready authority cannot outlive the server two-minute frame preparation lifetime',async t=>{
 const f=dom(t);for(const offset of [120001,3600000,365*86400000]){
  const reply=ready();reply.expiresAt=new Date(CLOCK+offset).toISOString();const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>reply});t.after(()=>view.destroy());assert.equal(await view.open(venue()),false);assert.equal(f.frames().length,0);assert.equal(f.status(),'unavailable');view.destroy();
 }
 const reply=ready();reply.expiresAt=new Date(CLOCK+120000).toISOString();const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>reply});t.after(()=>view.destroy());assert.equal(await view.open(venue()),true);
});

test('nested details restores the current trigger only after its child dialog has closed',async t=>{
 const f=dom(t),old=new f.Node('button'),replacement=new f.Node('button'),calls=[];
 const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>ready()});t.after(()=>view.destroy());
 await view.open(venue(),old,{restoreFocus:()=>{calls.push(f.dialog.open);return replacement;}});old.isConnected=false;view.render();
 f.dialog.querySelector('[data-google-venue-close]').fire('click');assert.deepEqual(calls,[false]);assert.equal(f.document.activeElement,replacement);assert.equal(f.frames().length,0);
});
test('nested details focus resolution tolerates a removed parent or an unavailable target',async t=>{
 const f=dom(t),old=new f.Node('button'),view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>ready()});t.after(()=>view.destroy());
 for(const restoreFocus of [()=>null,()=>{throw new Error('parent gone');}]){await view.open(venue(),old,{restoreFocus});old.isConnected=false;f.dialog.querySelector('[data-google-venue-close]').fire('click');assert.equal(f.dialog.open,false);assert.equal(f.frames().length,0);}
});

test('rating view identifies source without inventing stars and distinguishes connection from exact match',async t=>{
 const f=dom(t);let response={status:'disabled'},language='en';
 const view=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=>language,request:async()=>response});t.after(()=>view.destroy());
 await view.open(venue());const state=f.dialog.querySelector('[data-google-venue-status]'),source=f.dialog.querySelector('[data-google-venue-source]');assert.equal(state.getAttribute('data-google-rating-state'),'not-connected');assert.equal(source.hidden,true);assert.match(state.textContent,/No rating has been loaded/);
 response={status:'unmatched'};await view.open(venue());assert.equal(state.getAttribute('data-google-rating-state'),'unmatched');assert.equal(source.hidden,true);assert.match(state.textContent,/not matched/);
 response=ready();await view.open(venue());assert.equal(state.getAttribute('data-google-rating-state'),'provider-view');assert.equal(source.hidden,false);assert.equal(source.textContent,googleVenueDetailsMessages.en.source);assert.match(state.textContent,/when available/);assert.doesNotMatch(state.textContent,/\d[.,]\d|★/);
 language='fr';view.render();assert.equal(source.textContent,googleVenueDetailsMessages.fr.source);assert.match(state.textContent,/si disponibles/);assert.equal(f.frames().length,1);
});


test('motorway exact view requires matching motorway response kind and remains isolated',async t=>{
 const f=dom(t),source={...venue(),namespace:'motorway-osm'},response={...ready(),venue:{...ready().venue,kind:'motorway'}};
 const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async()=>response});t.after(()=>controller.destroy());
 assert.equal(await controller.open(source),true);assert.equal(f.frames().length,1);
 response.venue.kind='restaurant';assert.equal(await controller.open(source),false);assert.equal(f.frames().length,0);
});


test('source validity blocks initial lookup, delayed response and mounted frame via passive sync',async t=>{
 const f=dom(t);let current=false,calls=0,signal;const pending=deferred();
 const controller=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async(_value,options)=>{calls++;signal=options.signal;return pending.promise;}});t.after(()=>controller.destroy());
 assert.equal(await controller.open(venue(),null,{isCurrent:()=>current}),false);assert.equal(calls,0);assert.equal(f.dialog.open,false);
 current=true;const lookup=controller.open(venue(),null,{isCurrent:()=>current});current=false;pending.resolve(ready());assert.equal(await lookup,false);assert.equal(f.frames().length,0);assert.equal(f.dialog.open,false);
 current=true;assert.equal(await controller.open(venue(),null,{isCurrent:()=>current}),true);current=false;controller.sync();assert.equal(f.frames().length,0);assert.equal(f.dialog.open,false);
 current=true;const held=deferred(),second=createGoogleVenueDetails({dialog:f.dialog,getLanguage:()=> 'en',request:async(_value,options)=>{signal=options.signal;return held.promise;}});t.after(()=>second.destroy());
 const work=second.open(venue(),null,{isCurrent:()=>current});current=false;second.sync();assert.equal(signal.aborted,true);held.resolve(ready());assert.equal(await work,false);assert.equal(f.frames().length,0);
});
