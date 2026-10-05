import test from 'node:test';
import assert from 'node:assert/strict';
import {stayAddressQuery,stayCandidate,stayRoadContext,stayComparisonRequest,stayResultReady,stayResponseCurrent,normalizedStayAddress,stayDateLabel,stayPlanningMismatch} from '../public/stay-comparison-ui.mjs';
import {stayComparisonMessages} from '../public/stay-comparison-i18n.mjs';
const point=(label,coordinates)=>({label,coordinates});
const start=point('Paris departure',[2.3,48.8]),end=point('Lyon destination',[4.8,45.7]),middle=point('Auxerre pause',[3.5,47.8]);
const stop={id:'pause',point:middle,kind:'break',reservation:'planned',checkin:null,checkout:null,phone:null,sourceUrl:null,party:null};
function snapshot(){return {origin:start,destination:end,selectedRouteId:'road',stops:[stop],result:{status:'ready',dataMode:'provider-reference',quoteToken:'T'.repeat(32),fetchedAt:new Date(90000).toISOString(),providerMode:'reference',source:{name:'OSRM',url:'https://routing.openstreetmap.de/about.html'},quoteExpiresAt:new Date(200000).toISOString(),waypoints:[middle],routes:[{id:'road'}]}};}
const candidate={id:'stay-one',point:point('Hotel des voyageurs',[3.8,47.5]),phone:'+33123456789',sourceUrl:'https://example.com/hotel'};
test('human address queries reject coordinate pairs and controls without changing named addresses',()=>{assert.equal(stayAddressQuery('  Hôtel des voyageurs,  12 rue A '),'Hôtel des voyageurs, 12 rue A');for(const value of ['2.3,48.8','+2.3; -48.8','ab','road\u202ename',null,'x'.repeat(241)])assert.equal(stayAddressQuery(value),null);});
test('strict trip contact guards retain public references and discard token URLs and invalid telephones',()=>{assert.deepEqual(stayCandidate(candidate),{point:candidate.point,phone:candidate.phone,sourceUrl:candidate.sourceUrl,checkin:null,checkout:null,party:null});for(const sourceUrl of ['javascript:alert(1)','http://example.com','https://example.com/?token=private','https://user:password@example.com','https://example.com/?offer=private'])assert.equal(stayCandidate({...candidate,sourceUrl}).sourceUrl,null);assert.equal(stayCandidate({...candidate,phone:'01 23 45 67 89'}).phone,null);assert.equal(stayCandidate({...candidate,point:{label:'2.3,48.8',coordinates:[2.3,48.8]}}),null);});
test('only fresh current provider roads with exact ordered stops qualify',()=>{assert.equal(stayRoadContext(snapshot(),{now:100000}).routeId,'road');for(const mutate of [value=>value.historical=true,value=>value.result.dataMode='sample',value=>value.result.quoteExpiresAt=null,value=>value.result.waypoints=[],value=>value.selectedRouteId='other',value=>value.stops=Array.from({length:8},(_,index)=>({...stop,id:String(index)}))]){const value=snapshot();mutate(value);assert.equal(stayRoadContext(value,{now:100000}),null);}assert.equal(stayRoadContext(snapshot(),{now:200000}),null);assert.equal(stayRoadContext(snapshot(),{now:100000,online:false}),null);});
test('request is a bounded exact source-bound shortlist projection with no copied contacts or prices',()=>{assert.deepEqual(stayComparisonRequest(snapshot(),[candidate],1,'30',{now:100000}),{quoteToken:'T'.repeat(32),routeId:'road',candidates:[{id:candidate.id,point:candidate.point}],insertionAfterStop:1,maxExtraMinutes:30});for(const value of ['','-1','1.5','181','1e2'])assert.throws(()=>stayComparisonRequest(snapshot(),[candidate],0,value,{now:100000}));assert.throws(()=>stayComparisonRequest(snapshot(),[candidate,{...candidate,id:'another'}],0,'30',{now:100000}));assert.throws(()=>stayComparisonRequest(snapshot(),[{...candidate,point:middle}],0,'30',{now:100000}));assert.throws(()=>stayComparisonRequest(snapshot(),[candidate],2,'30',{now:100000}));});
test('signed deltas remain valid while unknown or inconsistent before/after driving never becomes complete',()=>{const value={status:'ready',extraDistanceMeters:-1000,extraDrivingSeconds:-60,distanceMeters:20000,durationSeconds:1200,drivingBeforeStaySeconds:500,drivingAfterStaySeconds:700,withinTimeLimit:true};assert.equal(stayResultReady(value),true);for(const change of [{status:'unknown'},{durationSeconds:1211},{drivingBeforeStaySeconds:-1},{extraDrivingSeconds:0.5},{withinTimeLimit:'true'}])assert.equal(stayResultReady({...value,...change}),false);});
test('English and French expose the same keys and a directory compare action',()=>{assert.deepEqual(Object.keys(stayComparisonMessages.en).sort(),Object.keys(stayComparisonMessages.fr).sort());assert.equal(stayComparisonMessages.en.stayCompareProperty,'Compare this stay');assert.equal(stayComparisonMessages.fr.stayCompareProperty,'Comparer ce séjour');});

test('raw comparison response requires a complete ID bijection and cannot outlive source evidence',()=>{
 const road=snapshot(),candidates=[candidate,{...candidate,id:'stay-two',point:point('Another hotel',[3.9,47.4])}],row={candidateId:candidate.id,status:'ready',extraDistanceMeters:1000,extraDrivingSeconds:60,distanceMeters:20000,durationSeconds:1200,drivingBeforeStaySeconds:500,drivingAfterStaySeconds:700,withinTimeLimit:true,fetchedAt:new Date(90000).toISOString(),source:road.result.source},data={status:'ready',results:[row,{...row,candidateId:'stay-two'}],comparison:{scope:'selected-stays-driving-only',leastAddedDrivingCandidateId:candidate.id},quoteExpiresAt:new Date(200000).toISOString()};
 assert.equal(stayResponseCurrent(data,candidates,road,{now:100000}),true);
 for(const results of [[row,row],[row],[...data.results,{...row,candidateId:'alien'}],[...data.results,row]])assert.equal(stayResponseCurrent({...data,results},candidates,road,{now:100000}),false);
 for(const quoteExpiresAt of [null,new Date(99999).toISOString(),new Date(200001).toISOString()])assert.equal(stayResponseCurrent({...data,quoteExpiresAt},candidates,road,{now:100000}),false);
 assert.equal(stayResponseCurrent({...data,results:[{...row,fetchedAt:new Date(100001).toISOString()},data.results[1]]},candidates,road,{now:100000}),false);
 assert.equal(stayResponseCurrent({...data,results:[{...row,fetchedAt:new Date(-800001).toISOString()},data.results[1]]},candidates,road,{now:100000}),false);
 const older=snapshot();older.result.fetchedAt=new Date(-799000).toISOString();older.result.quoteExpiresAt=new Date(1000000).toISOString();assert.equal(stayRoadContext(older,{now:100000}).expiry,101000);
 assert.equal(stayResponseCurrent({...data,quoteExpiresAt:new Date(101000).toISOString()},candidates,older,{now:100000}),true);assert.equal(stayRoadContext(older,{now:101000}),null);
});

test('unedited civic-address metadata binds only to an exact normalized token string',()=>{
 const address='22 rue des Gravières, 21200 Montagny-lès-Beaune, France';
 assert.equal(normalizedStayAddress(address),normalizedStayAddress('22 Rue des Gravieres 21200 Montagny-les-Beaune'));
 for(const other of ['23 Rue des Gravieres 21200 Montagny-les-Beaune','22 Rue des Gravieres 21201 Montagny-les-Beaune','22 Rue des Gravieres 21200 Beaune','22 Rue des Voyageurs 21200 Montagny-les-Beaune'])assert.notEqual(normalizedStayAddress(address),normalizedStayAddress(other));
});
test('prepared planning dates and party survive strict projection without carrying quotes',()=>{
 const offered={...candidate,checkin:'2026-10-02',checkout:'2026-10-03',party:{adults:3,children:1,rooms:2},offerId:'private-offer',priceCents:12345,quoteToken:'private-token',bookingId:'private-booking'},value=stayCandidate(offered);
 assert.equal(value.checkin,offered.checkin);assert.equal(value.checkout,offered.checkout);assert.deepEqual(value.party,offered.party);assert.notEqual(value.party,offered.party);assert.deepEqual(Object.keys(value).sort(),['point','phone','sourceUrl','checkin','checkout','party'].sort());
});

test('invalid date pairs and party declarations are independently discarded without losing point/contact',()=>{
 const valid={...candidate,checkin:'2026-10-02',checkout:'2026-10-03',party:{adults:3,children:1,rooms:2}};
 for(const dates of [{checkout:null},{checkin:'2026-02-30'},{checkout:'2026-10-02'},{checkin:20261002}]){const value=stayCandidate({...valid,...dates});assert.equal(value.checkin,null);assert.equal(value.checkout,null);assert.deepEqual(value.party,valid.party);assert.deepEqual(value.point,candidate.point);assert.equal(value.phone,candidate.phone);}
 for(const party of [{adults:'3',children:1,rooms:2},{adults:3,children:1,rooms:0},{adults:3,children:1,rooms:2,price:12},null]){const value=stayCandidate({...valid,party});assert.equal(value.party,null);assert.equal(value.checkin,valid.checkin);assert.equal(value.checkout,valid.checkout);assert.equal(value.sourceUrl,candidate.sourceUrl);}
});

test('planning calendar labels are localized in UTC and leave exact source dates unchanged',()=>{
 assert.equal(stayDateLabel('2026-10-02','en'),'2 Oct 2026');assert.equal(stayDateLabel('2026-10-02','fr'),'2 oct. 2026');for(const value of ['2026-02-30','2026-10-02T00:00',null,'2 Oct'])assert.equal(stayDateLabel(value),null);
});

test('changed or cleared current planning assumptions require visible review without replacing retained metadata',()=>{
 const candidate={checkin:'2026-10-02',checkout:'2026-10-03',party:{adults:2,children:1,rooms:1},preparedDepartureDate:'2026-10-01'},context={departureDate:'2026-10-01',party:{adults:2,children:1,rooms:1}},before=structuredClone(candidate);
 assert.equal(stayPlanningMismatch(candidate,context),false);assert.equal(stayPlanningMismatch(candidate,{...context,departureDate:'2026-10-02'}),true);assert.equal(stayPlanningMismatch(candidate,{...context,departureDate:null}),true);assert.equal(stayPlanningMismatch(candidate,{...context,party:null}),true);assert.equal(stayPlanningMismatch(candidate,{...context,party:{adults:3,children:1,rooms:1}}),true);assert.deepEqual(candidate,before);assert.equal(stayPlanningMismatch({checkin:null,checkout:null,party:null},context),false);
});

test('canonical and legacy TomTom roads retain exact current quote guards without source migration',()=>{for(const url of ['https://www.tomtom.com/legal/copyrights/','https://www.tomtom.com/copyright']){const road=snapshot();road.result.providerMode='configured';road.result.source={name:'TomTom Routing',url};const before=structuredClone(road);assert.equal(stayRoadContext(road,{now:100000}).routeId,'road');assert.deepEqual(road,before);for(const change of [r=>r.historical=true,r=>r.result.quoteExpiresAt=null,r=>r.result.source.url=url+'.evil.invalid',r=>r.result.source=null,r=>r.selectedRouteId='missing']){const invalid=structuredClone(road);change(invalid);assert.equal(stayRoadContext(invalid,{now:100000}),null);}}});
