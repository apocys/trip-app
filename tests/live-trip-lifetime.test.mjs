import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {setImmediate as tick} from 'node:timers/promises';
import {createLiveTripServices} from '../server/live-trip.mjs';
import {createTollProvider} from '../server/tolls.mjs';
import {createApp} from '../server/app.mjs';

const START=Date.parse('2026-10-04T08:00:00Z');
const roads=Array.from({length:3},(_,i)=>({id:'test-road-'+i,distanceMeters:100000+i,durationSeconds:3600+i,geometry:{type:'LineString',coordinates:[[2,48],[3+i*.01,47]]}}));
const profile={kind:'petrol',consumptionPer100:6.5,priceMilliEurosPerUnit:1900};
const unavailable=()=>({status:'disabled',currency:null,tollCents:null});
const aborted=error=>error?.name==='AbortError';
const expired=error=>error?.code==='INVALID_PROVIDER_REQUEST'&&/expired/.test(error.message);
function setup(query){let time=START;const api=createLiveTripServices({env:{},now:()=>time,tolls:{capabilities:()=>({}),query:(input,options)=>query(input,options,()=>time,value=>{time=value;})}});const ticket=api.register({status:'ready',routes:structuredClone(roads),fetchedAt:new Date(START).toISOString()});return {api,ticket};}
for(const at of [1,2,3])test(`Estimate expiry during supplier await ${at} stops publication and later dispatch`,async()=>{
 let calls=0;const {api,ticket}=setup(async(_input,_options,_now,setTime)=>{if(++calls===at)setTime(START+900000);return unavailable();});
 await assert.rejects(api.estimate({quoteToken:ticket.quoteToken,profile}),expired);assert.equal(calls,at);
});
for(const at of [1,2,3])test(`Estimate cancellation during supplier await ${at} stops later dispatch`,async()=>{
 const controller=new AbortController();let calls=0;const {api,ticket}=setup(async()=>{if(++calls===at)controller.abort();return unavailable();});
 await assert.rejects(api.estimate({quoteToken:ticket.quoteToken,profile},{signal:controller.signal}),aborted);assert.equal(calls,at);
});
test('An already cancelled estimate makes no supplier call',async()=>{
 let calls=0;const {api,ticket}=setup(async()=>{calls++;return unavailable();});const controller=new AbortController();controller.abort();
 await assert.rejects(api.estimate({quoteToken:ticket.quoteToken,profile},{signal:controller.signal}),aborted);assert.equal(calls,0);
});
test('Estimate captures caller assumptions and isolates provider geometry before awaits',async()=>{
 const input={profile:structuredClone(profile),paymentMethod:'cash',valueOfTimeCentsPerHour:0};let calls=0;
 const {api,ticket}=setup(async request=>{calls++;if(calls===1){input.profile.priceMilliEurosPerUnit=9900;input.paymentMethod='tag';input.valueOfTimeCentsPerHour=100000;request.route.coordinates[0][0]=100;}else assert.equal(request.paymentMethod,'cash');return unavailable();});input.quoteToken=ticket.quoteToken;
 const actual=await api.estimate(input);
 const baseline=setup(async()=>unavailable());const expected=await baseline.api.estimate({quoteToken:baseline.ticket.quoteToken,profile,paymentMethod:'cash',valueOfTimeCentsPerHour:0});
 assert.deepEqual(actual.routes,expected.routes);assert.deepEqual(actual.comparison,expected.comparison);
});
test('Road expiry during durable reservation keeps attempt spent but skips actual toll fetch',async()=>{
 let time=START,spent=0,fetches=0;const tolls=createTollProvider({env:{TRIP_TOLLGURU_KEY:'TEST-ONLY-private',TRIP_TOLLS_ENABLED:'true'},now:()=>time,budget:{reserve:async()=>{spent++;time=START+900000;return true;}},fetchImpl:async()=>{fetches++;return Response.json({status:'ok'});}});
 const api=createLiveTripServices({env:{},now:()=>time,tolls});const ticket=api.register({status:'ready',routes:structuredClone(roads),fetchedAt:new Date(START).toISOString()});
 await assert.rejects(api.estimate({quoteToken:ticket.quoteToken,profile}),expired);assert.equal(spent,1);assert.equal(fetches,0);
});
test('Fresh estimate passes its captured original expiry check through every supplier dispatch',async()=>{
 const optionsSeen=[];const {api,ticket}=setup(async(_input,options)=>{optionsSeen.push(options);options.check();return unavailable();});
 const result=await api.estimate({quoteToken:ticket.quoteToken,profile});assert.equal(result.status,'ready');assert.equal(result.routes.length,3);assert.equal(optionsSeen.length,3);
});
async function listen(server){await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));return server.address().port;}
async function close(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
async function disconnect(server,{path,method='POST',input={},started,release}){
 const port=await listen(server);let observerResolve;const observed=new Promise(resolve=>{observerResolve=resolve;});
 server.on('request',(_req,res)=>res.once('close',()=>{if(!res.writableEnded)observerResolve();}));
 let published=false;const request=http.request({hostname:'127.0.0.1',port,path,method,headers:{'content-type':'application/json'}},res=>{published=true;res.resume();});request.on('error',()=>{});request.end(method==='POST'?JSON.stringify(input):undefined);
 let timer;const bounded=promise=>Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Owned HTTP probe timed out')),2000);})]).finally(()=>clearTimeout(timer));
 try{await bounded(started);request.destroy();await bounded(observed);await tick();release();await tick();await tick();assert.equal(published,false);}finally{request.destroy();release?.();await close(server);}
}
test('Observed HTTP estimate disconnect revokes supplier lifetime and prevents calls 2 and 3',async()=>{
 let calls=0,options,release,startedResolve;const started=new Promise(resolve=>{startedResolve=resolve;});
 const {api,ticket}=setup(async(_input,opts)=>{calls++;options=opts;if(calls===1){startedResolve();await new Promise(resolve=>{release=resolve;});}return unavailable();});
 const server=createApp({env:{},liveServices:api,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'disabled'})}});
 await disconnect(server,{path:'/api/trip-estimates',input:{quoteToken:ticket.quoteToken,profile},started,release:()=>release()});assert.equal(calls,1);assert.equal(options?.signal?.aborted,true);
});
const directPaths=[['/api/geocode?q=TEST%20ONLY%20address','GET','geocode'],['/api/reverse?lon=2&lat=48','GET','reverse'],['/api/route','POST','route'],['/api/charging?lon=2&lat=48','GET','charging'],['/api/fuel?city=lyon&fuel=E10','GET','fuel'],['/api/ev/vehicles','GET','vehicles'],['/api/hotels/search','POST','hotelSearch'],['/api/hotels/detail','POST','hotelDetail'],['/api/ev/session-estimates','POST','evEstimate'],['/api/restaurants/search','POST','restaurantSearch'],['/api/meal-restaurants/search','POST','mealRestaurantSearch']];
for(const [path,method,name]of directPaths)test(`HTTP ${name} cancels provider subscription and prevents late registration`,{timeout:5000},async()=>{
 let options,release,startedResolve,registered=0;const started=new Promise(resolve=>{startedResolve=resolve;});
 const query=async(...args)=>{options=args.at(-1);startedResolve();await new Promise(resolve=>{release=resolve;});return {status:'ready',stations:[],candidates:[],routes:[],vehicles:[]};};
 const register=value=>{registered++;return value;};
 const liveServices={assertRouteAdmission:()=>{},assertChargingAdmission:()=>{},assertFuelAdmission:()=>{},register,registerCharging:register,registerFuel:register,hotelSearch:query,hotelDetail:query,evEstimate:query,restaurantSearch:query,mealRestaurantSearch:query};
 const server=createApp({env:{},liveServices,geographyProvider:{geocode:query,reverse:query,route:query},fuelProvider:{query},chargingProvider:{query},vehicleCatalog:{query}});
 await disconnect(server,{path,method,input:{origin:{label:'TEST ONLY origin',coordinates:[2,48]},destination:{label:'TEST ONLY destination',coordinates:[3,47]}},started,release:()=>release()});
 assert.equal(options?.signal?.aborted,true);assert.equal(registered,0);
});

for(const operation of ['hotelSearch','hotelDetail'])test(`${operation} cancellation cannot publish fresh quote or detail authority`,async()=>{
 const controller=new AbortController();let calls=0;
 const api=createLiveTripServices({env:{},now:()=>START,hotels:{capabilities:()=>({}),query:async(_input,opts)=>{if(operation==='hotelSearch'){calls++;assert.equal(opts.signal,controller.signal);controller.abort();}return {status:'ready',fetchedAt:new Date(START).toISOString(),hotels:[{id:'test-hotel',offers:[]}]};},detail:async(_input,opts)=>{calls++;assert.equal(opts.signal,controller.signal);controller.abort();return {status:'ready',hotel:{id:'test-hotel'}};}}});
 const ticket=api.register({status:'ready',fetchedAt:new Date(START).toISOString(),routes:structuredClone(roads)}),anchor=api.stops({quoteToken:ticket.quoteToken,routeId:roads[0].id,maxDailyDrivingHours:6,departureDate:'2026-10-04'}).anchors[0];
 const query={anchorToken:anchor.anchorToken,checkin:'2026-10-04',checkout:'2026-10-05',adults:2,children:[],rooms:1,guestNationality:'FR'};
 const input=operation==='hotelSearch'?query:{detailToken:(await api.hotelSearch(query)).detailToken,hotelId:'test-hotel'};
 await assert.rejects(api[operation](input,{signal:controller.signal}),aborted);assert.equal(calls,1);
});
for(const cancelAt of ['catalog-before','tariff','catalog-after'])test(`EV cancellation at ${cancelAt} stops the next phase and private session publication`,async()=>{
 const controller=new AbortController();let catalogCalls=0,tariffCalls=0;
 const api=createLiveTripServices({env:{},now:()=>START,vehicleCatalog:{query:async opts=>{catalogCalls++;assert.equal(opts.signal,controller.signal);if(cancelAt==='catalog-before'&&catalogCalls===1||cancelAt==='catalog-after'&&catalogCalls===2)controller.abort();return {status:'ready',vehicles:[{id:'46adf982-4e41-431b-833a-dfa89b484c71',label:'TEST ONLY car'}]};}},evPrices:{capabilities:()=>({}),query:async(_input,coordinates,opts)=>{assert.deepEqual(coordinates,[2,48]);assert.equal(opts.signal,controller.signal);tariffCalls++;if(cancelAt==='tariff')controller.abort();return {status:'ready',offers:[]};}}});
 const discovery=api.registerCharging({status:'ready',fetchedAt:new Date(START).toISOString(),stations:[{id:'test-station',name:'TEST ONLY station',coordinates:[2,48]}]});
 await assert.rejects(api.evEstimate({stationToken:discovery.stationToken,stationId:'test-station',vehicleId:'46adf982-4e41-431b-833a-dfa89b484c71',socStart:20,socEnd:80,startTimeMinutes:720},{signal:controller.signal}),aborted);
 assert.equal(tariffCalls,cancelAt==='catalog-before'?0:1);assert.equal(catalogCalls,cancelAt==='catalog-after'?2:1);
});

test('Observed HTTP disconnect preserves a second subscriber through the real shared toll provider',{timeout:5000},async t=>{
 let fetches=0,spent=0,upstream,release,subscribers=0,both;
 const subscribed=new Promise(resolve=>{both=resolve;});
 const provider=createTollProvider({env:{TRIP_TOLLS_ENABLED:'true',TRIP_TOLLGURU_KEY:'TEST-ONLY-private'},now:()=>START,budget:{reserve:async()=>{spent++;return true;}},fetchImpl:async(_url,opts)=>{
  fetches++;if(fetches===1){upstream=opts.signal;await new Promise(resolve=>{release=resolve;});}
  return Response.json({status:'ok',summary:{currency:'EUR'},route:{costs:{cash:1},hasTolls:true}});
 }});
 const tolls={capabilities:()=>provider.capabilities(),query:(input,opts)=>{subscribers++;const result=provider.query(input,opts);if(subscribers===2)both();return result;}};
 const api=createLiveTripServices({env:{},now:()=>START,tolls});const ticket=api.register({status:'ready',routes:structuredClone(roads),fetchedAt:new Date(START).toISOString()});
 const server=createApp({env:{},liveServices:api,geographyProvider:{geocode:async()=>({status:'disabled'}),route:async()=>({status:'disabled'})}});const port=await listen(server);
 let closed;const observed=new Promise(resolve=>{closed=resolve;});server.on('request',(_req,res)=>res.once('close',()=>{if(!res.writableEnded)closed();}));
 let first,second; t.after(async()=>{first?.destroy();second?.destroy();release?.();await close(server);});
 const payload=JSON.stringify({quoteToken:ticket.quoteToken,profile});
 const make=callback=>{const request=http.request({hostname:'127.0.0.1',port,path:'/api/trip-estimates',method:'POST',headers:{'content-type':'application/json'}},callback);request.on('error',()=>{});request.end(payload);return request;};
 let firstPublished=false;first=make(res=>{firstPublished=true;res.resume();});
 const survivor=new Promise((resolve,reject)=>{second=make(res=>{let text='';res.on('data',part=>text+=part);res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(text)});}catch(error){reject(error);}});});second.on('error',reject);});
 await subscribed;first.destroy();await observed;await tick();assert.equal(upstream.aborted,false);release();const result=await survivor;
 assert.equal(result.status,200);assert.equal(result.body.status,'ready');assert.equal(result.body.routes.length,3);assert.equal(firstPublished,false);assert.equal(fetches,3);assert.equal(spent,3);
});
