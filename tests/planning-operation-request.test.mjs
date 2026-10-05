import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {beginPlanningOperation,planningOperationEnergyBinding} from '../public/planning-operation-request.mjs';
import {plannerResponseError} from '../public/planner-response.mjs';
const opaque='O'.repeat(32),body=()=>({root:{quoteToken:'R'.repeat(32),routeId:'chosen'},binding:{settings:{party:{adults:2,children:0,rooms:1}},schedule:{departureTime:'10:00'},energyDraft:{stops:[]},mealsPolicy:{lunch:'suggest'},guestNationality:'FR',childAges:[],nightDepartures:[],options:{stays:true,energy:true,meals:true}}});
async function serverHarness(context,handler){
 const calls=[],server=createServer(async(req,res)=>{let bytes='';for await(const chunk of req)bytes+=chunk;const row={path:req.url,headers:req.headers,body:bytes?JSON.parse(bytes):null};calls.push(row);await handler(row,req,res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
 context.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));});
 return {calls,fetchImpl:(path,options)=>fetch(origin+path,options)};
}
const reply=(res,status,value)=>{res.writeHead(status,{'content-type':'application/json'});res.end(JSON.stringify(value));};
const started=(res,remainingMs=90000)=>reply(res,200,{token:opaque,remainingMs,expiresAt:new Date(Date.now()+remainingMs).toISOString(),limits:{roads:15,restaurants:24}});
test('one opaque header binds every initial source, generated road, energy and comparison POST without leaking into payload or result',async context=>{
 const h=await serverHarness(context,(row,_req,res)=>row.path==='/api/planning-operations'?started(res):reply(res,200,{status:'ready',phase:row.path})),input=body(),before=structuredClone(input),op=await beginPlanningOperation(input,{fetchImpl:h.fetchImpl});context.after(()=>op.dispose());
 const paths=['/api/hotels/search','/api/fuel-corridor','/api/charging-corridor','/api/meal-corridor/search','/api/meal-corridor/batch','/api/meal-corridor/admit','/api/route','/api/fuel-purchase-plan','/api/ev/arrival-preview','/api/ev/session-estimates','/api/itinerary-comparison'];
 for(const path of paths){const payload={phase:path,root:input.root};const result=await op.request(path,payload);assert.equal(result.phase,path);assert.doesNotMatch(JSON.stringify(result),new RegExp(opaque));}
 assert.equal(h.calls.length,paths.length+1);assert.equal(h.calls[0].headers['x-miloroute-planning-operation'],undefined);const {attemptId,...startup}=h.calls[0].body;assert.match(attemptId,/^[A-Za-z0-9_-]{32}$/);assert.deepEqual(startup,input);
 for(const row of h.calls.slice(1)){assert.equal(row.headers['x-miloroute-planning-operation'],opaque);assert.doesNotMatch(JSON.stringify(row.body),new RegExp(opaque));assert.equal(row.headers['content-type'],'application/json');}
 assert.deepEqual(input,before);assert.doesNotMatch(JSON.stringify(op),new RegExp(opaque));assert.equal(Object.hasOwn(op,'token'),false);
});
test('an unsupported or external URL never receives the private operation token',async context=>{
 const h=await serverHarness(context,(_row,_req,res)=>started(res)),op=await beginPlanningOperation(body(),{fetchImpl:h.fetchImpl});context.after(()=>op.dispose());
 for(const path of ['https://example.test/api/route','//example.test/api/route','/api/google/venue-token','/api/route?token=private'])await assert.rejects(op.request(path,{}),error=>error.code==='PLANNING_OPERATION');assert.equal(h.calls.length,1);
});
test('operation startup errors fail closed before any source request and typed error codes do not invent cooldowns',async context=>{
 for(const [status,code,message] of [[504,'PLANNING_DEADLINE','planning-deadline'],[429,'PLANNING_ALLOWANCE','planning-allowance'],[410,'PLANNING_OPERATION','planning-operation'],[400,'PLANNING_OPERATION','planning-operation']]){
  const h=await serverHarness(context,(_row,_req,res)=>reply(res,status,{error:{code,message:'PRIVATE SUPPLIER TEXT'}}));await assert.rejects(beginPlanningOperation(body(),{fetchImpl:h.fetchImpl}),error=>error.code===code&&error.message===message&&error.retryAfterSeconds===null);assert.equal(h.calls.length,1);
  const error=plannerResponseError({status,headers:{get:()=> '60'}},{error:{code}},'source');assert.equal(error.code,code);assert.equal(error.message,message);assert.equal(error.retryAfterSeconds,null);
 }
});
test('malformed operation authority or road geometry in startup body cannot start discovery',async context=>{
 const invalid=[{token:'short',remainingMs:1000,expiresAt:new Date().toISOString(),limits:{}},{token:opaque,remainingMs:0,expiresAt:new Date().toISOString(),limits:{}},{token:opaque,remainingMs:90001,expiresAt:new Date(Date.now()+90001).toISOString(),limits:{}},{token:opaque,remainingMs:1000,expiresAt:'invalid',limits:{}},{token:opaque,remainingMs:1000,expiresAt:new Date(Date.now()+1000).toISOString(),limits:null}];
 for(const result of invalid){const h=await serverHarness(context,(_row,_req,res)=>reply(res,200,result));await assert.rejects(beginPlanningOperation(body(),{fetchImpl:h.fetchImpl}),error=>error.code==='PLANNING_OPERATION');assert.equal(h.calls.length,1);}
 let calls=0;const payload=body();payload.binding.snapshot={result:{routes:[{geometry:{type:'LineString',coordinates:[[1,2],[3,4]]}}]}};await assert.rejects(beginPlanningOperation(payload,{fetchImpl:async()=>{calls++;throw Error('unexpected');}}),error=>error.code==='PLANNING_OPERATION');assert.equal(calls,0);
});
test('one monotonic deadline survives wall-clock changes and later responses cannot extend it',async context=>{
 let clock=100;const h=await serverHarness(context,(row,_req,res)=>row.path==='/api/planning-operations'?started(res,5000):reply(res,200,{status:'ready',remainingMs:90000})),op=await beginPlanningOperation(body(),{fetchImpl:h.fetchImpl,monotonic:()=>clock});context.after(()=>op.dispose());
 clock=3000;await op.request('/api/route',{});clock=5100;await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_DEADLINE');assert.equal(h.calls.length,2);assert.equal(op.signal.aborted,true);
});
test('abort during body reading stops the operation and no later source work can dispatch',async context=>{
 let reading;const held=new Promise(resolve=>{reading=resolve;}),h=await serverHarness(context,(row,_req,res)=>{if(row.path==='/api/planning-operations')return started(res);res.writeHead(200,{'content-type':'application/json'});res.write('{"status":');reading();}),abort=new AbortController(),op=await beginPlanningOperation(body(),{fetchImpl:h.fetchImpl,signal:abort.signal});context.after(()=>op.dispose());
 const pending=op.request('/api/hotels/search',{});await held;abort.abort();await assert.rejects(pending,error=>error.message==='cancelled');await assert.rejects(op.request('/api/route',{}),error=>error.message==='cancelled');assert.equal(h.calls.length,2);assert.equal(op.signal.aborted,true);
});
function fakeTimers(){let id=0;const timers=new Map();return {timers,setTimer:(callback,delay)=>{timers.set(++id,{callback,delay});return id;},clearTimer:key=>timers.delete(key)};}
test('the HTTP cap includes a stalled response body and terminates the whole operation without automatic retry',async context=>{
 let reading;const held=new Promise(resolve=>{reading=resolve;}),timer=fakeTimers(),h=await serverHarness(context,(row,_req,res)=>{if(row.path==='/api/planning-operations')return started(res);res.writeHead(200,{'content-type':'application/json'});res.write('{"status":');reading();}),op=await beginPlanningOperation(body(),{fetchImpl:h.fetchImpl,monotonic:()=>0,...timer});context.after(()=>op.dispose());
 const pending=op.request('/api/meal-corridor/search',{});await held;assert.equal(timer.timers.size,2);const http=[...timer.timers.values()].find(row=>row.delay===28000);assert.ok(http);http.callback();
 await assert.rejects(pending,error=>error.code==='PLANNING_DEADLINE');await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_DEADLINE');assert.equal(h.calls.length,2);await op.dispose();assert.equal(timer.timers.size,0);
});
test('the operation cap interrupts an ignored abort while keeping disposal and future calls bounded',async()=>{
 let calls=0,retirements=0,dispatched;const pendingDispatch=new Promise(resolve=>{dispatched=resolve;}),timer=fakeTimers(),fetchImpl=async(path)=>{if(path==='/api/planning-operations/retire'){retirements++;return new Response(null,{status:204});}calls++;if(path==='/api/planning-operations')return new Response(JSON.stringify({token:opaque,remainingMs:90000,expiresAt:new Date(Date.now()+90000).toISOString(),limits:{}}),{status:200});dispatched();return new Promise(()=>{});},op=await beginPlanningOperation(body(),{fetchImpl,monotonic:()=>0,...timer});
 const pending=op.request('/api/route',{});await pendingDispatch;const operation=[...timer.timers.values()].find(row=>row.delay===90000);assert.ok(operation);operation.callback();
 await assert.rejects(pending,error=>error.code==='PLANNING_DEADLINE');assert.equal(calls,2);await op.dispose();assert.equal(retirements,1);await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_DEADLINE');assert.equal(calls,2);assert.equal(timer.timers.size,0);
});
test('disposing a successfully completed operation removes its authority and prevents reuse',async context=>{
 const h=await serverHarness(context,(row,_req,res)=>row.path==='/api/planning-operations'?started(res):reply(res,200,{status:'ready'})),op=await beginPlanningOperation(body(),{fetchImpl:h.fetchImpl});await op.request('/api/route',{});await op.dispose();await op.dispose();await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_OPERATION');assert.equal(h.calls.filter(row=>row.path!=='/api/planning-operations/retire').length,2);assert.equal(h.calls.filter(row=>row.path==='/api/planning-operations/retire').length,1);
});

test('operation identity projects declared energy only and excludes nested supplier offers and clocks',()=>{
 const source={capacity:'60',initial:'20',reserve:'5',mode:'equal-inventory',joint:true,destinationWindow:{required:false,earliest:'',latest:'',allowWait:false,open:false},stops:[{id:'stop',pause:'5',rest:'15',cost:'',required:true,pointIdentity:'TEST ONLY point',pointVersion:2,stopKind:'break',window:{required:false},offers:[{evSource:{ticket:'PRIVATE SUPPLIER TICKET'},clock:{instant:'PRIVATE CLOCK'}}]}],providerTicket:'PRIVATE EXTRA'},before=structuredClone(source),binding=planningOperationEnergyBinding(source);
 assert.equal(binding.capacity,'60');assert.equal(binding.stops[0].pause,'5');assert.equal(binding.stops[0].pointVersion,2);assert.doesNotMatch(JSON.stringify(binding),/PRIVATE|offers|clock|providerTicket/);binding.stops[0].window.required=true;assert.deepEqual(source,before);
});

test('dispose synchronously revokes source authority and sends one bounded authentic retirement even after user cancellation',async context=>{
 let retiring,release;const received=new Promise(resolve=>{retiring=resolve;}),held=new Promise(resolve=>{release=resolve;}),h=await serverHarness(context,async(row,_req,res)=>{if(row.path==='/api/planning-operations')return started(res);if(row.path==='/api/planning-operations/retire'){retiring();await held;res.writeHead(204);return res.end();}return reply(res,200,{status:'ready'});}),transports=[],parent=new AbortController();
 const op=await beginPlanningOperation(body(),{signal:parent.signal,fetchImpl:(path,options)=>{transports.push({path,options});return h.fetchImpl(path,options);}});await op.request('/api/route',{});parent.abort();
 const cleanup=op.dispose();assert.ok(cleanup instanceof Promise);assert.equal(op.dispose(),cleanup,'disposal returns the same cleanup promise');assert.equal(op.signal.aborted,true);await assert.rejects(op.request('/api/route',{}),error=>error.message==='cancelled');
 try{await received;assert.equal(h.calls.filter(row=>row.path!=='/api/planning-operations/retire').length,2);const retirement=h.calls.find(row=>row.path==='/api/planning-operations/retire');assert.deepEqual(retirement.body,{});assert.equal(retirement.headers['x-miloroute-planning-operation'],opaque);assert.doesNotMatch(JSON.stringify(retirement.body),new RegExp(opaque));const transport=transports.find(row=>row.path==='/api/planning-operations/retire');assert.equal(transport.options.keepalive,true);assert.notEqual(transport.options.signal,op.signal);assert.equal(transport.options.signal.aborted,false);assert.equal(transport.options.method,'POST');assert.equal(transport.options.body,'{}');}finally{release();await cleanup;}
 assert.equal(h.calls.filter(row=>row.path==='/api/planning-operations/retire').length,1);assert.doesNotMatch(JSON.stringify(op),new RegExp(opaque));await op.dispose();assert.equal(h.calls.length,3);
});
for(const mode of ['fetch','body'])test(`retirement ${mode} ignoring abort cannot hang disposal or dispatch another source`,async()=>{
 const transports=[];let bodyCancelled=0;const timer=fakeTimers(),fetchImpl=async(path,options)=>{transports.push({path,options});if(path==='/api/planning-operations')return new Response(JSON.stringify({token:opaque,remainingMs:90000,expiresAt:new Date(Date.now()+90000).toISOString(),limits:{}}));if(mode==='fetch')return new Promise(()=>{});return {body:{cancel(){bodyCancelled++;return new Promise(()=>{});}}};},op=await beginPlanningOperation(body(),{fetchImpl,monotonic:()=>0,cleanupMs:20,...timer});
 const start=performance.now(),cleanup=op.dispose();assert.ok(cleanup instanceof Promise);assert.equal(op.dispose(),cleanup);await cleanup;assert.ok(performance.now()-start<1000,'cleanup is bounded despite ignored abort');assert.equal(op.signal.aborted,true);assert.equal(timer.timers.size,0,'retirement timer does not enter injected operation accounting');assert.equal(transports.length,2);assert.equal(transports[1].path,'/api/planning-operations/retire');assert.equal(transports[1].options.signal.aborted,true);assert.equal(bodyCancelled,mode==='body'?1:0);await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_OPERATION');assert.equal(transports.length,2);
});
test('retirement errors settle once without exposing supplier text or retrying sources',async context=>{
 const h=await serverHarness(context,(row,_req,res)=>row.path==='/api/planning-operations'?started(res):reply(res,503,{error:{message:'PRIVATE CLEANUP FAILURE'}})),op=await beginPlanningOperation(body(),{fetchImpl:h.fetchImpl});await assert.doesNotReject(op.dispose());await op.dispose();assert.equal(h.calls.length,2);assert.equal(h.calls[1].path,'/api/planning-operations/retire');await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_OPERATION');assert.equal(h.calls.length,2);
});
test('retirement cleanup duration is capped before startup without accepting invalid configuration',async()=>{
 for(const cleanupMs of [0,-1,2001,Infinity,NaN]){let calls=0;await assert.rejects(beginPlanningOperation(body(),{cleanupMs,fetchImpl:async()=>{calls++;return new Response('{}');}}),error=>error.code==='PLANNING_OPERATION');assert.equal(calls,0);}
});
test('a lost startup response never invents retirement authority',async context=>{
 let reading;const seen=new Promise(resolve=>{reading=resolve;}),h=await serverHarness(context,(_row,_req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.write('{"token":');reading();}),parent=new AbortController(),pending=beginPlanningOperation(body(),{signal:parent.signal,fetchImpl:h.fetchImpl});await seen;parent.abort();await assert.rejects(pending,error=>error.message==='cancelled');assert.equal(h.calls.length,1);assert.equal(h.calls[0].path,'/api/planning-operations');
});

test('distinct deliberate starts have cryptographic transport-only attempt identities while previous retirement is pending',async context=>{
 let release,retiring;const held=new Promise(resolve=>{release=resolve;}),received=new Promise(resolve=>{retiring=resolve;}),h=await serverHarness(context,async(row,_req,res)=>{if(row.path==='/api/planning-operations')return started(res);if(row.path==='/api/planning-operations/retire'){retiring();await held;res.writeHead(204);return res.end();}return reply(res,200,{status:'ready'});}),input=body(),before=structuredClone(input),first=await beginPlanningOperation(input,{fetchImpl:h.fetchImpl}),cleanup=first.dispose();
 let second;
 try{
  await received;second=await beginPlanningOperation(input,{fetchImpl:h.fetchImpl});const starts=h.calls.filter(row=>row.path==='/api/planning-operations');assert.equal(starts.length,2,'only the two explicit starts dispatch');
  const attempts=starts.map(row=>row.body.attemptId);for(const attempt of attempts){assert.match(attempt,/^[A-Za-z0-9_-]{32}$/);assert.equal(Buffer.from(attempt,'base64url').length,24);}assert.notEqual(attempts[0],attempts[1],'pending retirement must not share a deliberate-attempt identity');
  for(const row of starts){const {attemptId,...declarations}=row.body;assert.deepEqual(declarations,before);assert.equal(row.headers['x-miloroute-planning-operation'],undefined);}
  const provider={phase:'route',root:input.root};await second.request('/api/route',provider);assert.deepEqual(h.calls.find(row=>row.path==='/api/route').body,provider);assert.deepEqual(input,before);
  for(const attempt of attempts){assert.equal(JSON.stringify(input).includes(attempt),false);assert.equal(JSON.stringify(first).includes(attempt),false);assert.equal(JSON.stringify(second).includes(attempt),false);for(const row of h.calls.filter(row=>row.path!=='/api/planning-operations'))assert.equal(JSON.stringify(row.body).includes(attempt),false);}
 }finally{release();await cleanup;await second?.dispose();}
 assert.equal(h.calls.filter(row=>row.path==='/api/planning-operations').length,2);assert.equal(h.calls.filter(row=>row.path==='/api/planning-operations/retire').length,2);
});

async function delayedStartupBody(context,{receivedAt,remainingMs=1000}){
 let clock=0;const timer=fakeTimers(),h=await serverHarness(context,(row,_req,res)=>{if(row.path==='/api/planning-operations')return started(res,remainingMs);if(row.path==='/api/planning-operations/retire'){res.writeHead(204);return res.end();}return reply(res,200,{status:'ready'});});
 const fetchImpl=async(path,options)=>{const response=await h.fetchImpl(path,options);if(path!=='/api/planning-operations')return response;const read=response.json.bind(response);response.json=async()=>{const value=await read();clock=receivedAt;return value;};return response;};
 return {...h,...timer,fetchImpl,monotonic:()=>clock,setClock:value=>{clock=value;}};
}
test('startup body latency consumes returned family allowance instead of renewing it at receipt',async context=>{
 const h=await delayedStartupBody(context,{receivedAt:500}),op=await beginPlanningOperation(body(),h);context.after(()=>op.dispose());assert.equal(h.timers.size,1);assert.equal([...h.timers.values()][0].delay,500,'only the unspent part of issued1000ms remains');
 h.setClock(1001);await assert.rejects(op.request('/api/route',{}),error=>error.code==='PLANNING_DEADLINE');assert.equal(op.signal.aborted,true);assert.equal(h.calls.filter(row=>row.path!=='/api/planning-operations/retire').length,1,'no source may dispatch beyond original start+allowance');await op.dispose();assert.equal(h.calls.filter(row=>row.path==='/api/planning-operations/retire').length,1);assert.equal(h.timers.size,0);
});
test('a startup body that consumes all remaining family allowance is rejected and retires its valid known token',async context=>{
 const h=await delayedStartupBody(context,{receivedAt:1001});await assert.rejects(beginPlanningOperation(body(),h),error=>error.code==='PLANNING_DEADLINE');assert.equal(h.calls.length,2);assert.deepEqual(h.calls.map(row=>row.path),['/api/planning-operations','/api/planning-operations/retire']);assert.equal(h.calls[1].headers['x-miloroute-planning-operation'],opaque);assert.deepEqual(h.calls[1].body,{});assert.equal(h.timers.size,0);
});

test('unsupported meal recovery accepts only a bounded exact dated window and never supplier error text',()=>{
 const intent={meal:'lunch',localDate:'2026-10-02',timeZone:'Europe/Paris',start:'12:00',end:'14:00',minimumMinutes:45},response={status:400,headers:{get:()=>null}},data={error:{code:'MEAL_OBLIGATION_UNSUPPORTED',message:'PRIVATE SUPPLIER TEXT',fields:[intent]}};
 const error=plannerResponseError(response,data,'source');assert.equal(error.message,'meal-obligation-unsupported');assert.deepEqual(error.mealWindow,intent);assert.equal(error.retryAfterSeconds,null);
 for(const fields of [[],[intent,intent],[{...intent,start:'99:00'}],[{...intent,url:'secret'}]]){const bad=plannerResponseError(response,{error:{...data.error,fields}},'source');assert.equal(bad.message,'source');assert.equal(bad.mealWindow,undefined);}
});
