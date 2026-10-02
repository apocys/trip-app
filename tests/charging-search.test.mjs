import test from 'node:test';
import assert from 'node:assert/strict';
import {chargingSearchPoints,chargingPointsMatching,chargingStationPoint,chargingStationSource,canAddChargingStop,CHARGING_DIRECTORY_SOURCE,CHARGING_CONNECTORS,CHARGING_POWER_FILTERS} from '../public/charging-search.mjs';
import {CHARGING_SOURCE} from '../server/charging.mjs';

const origin={label:'Tour Eiffel',coordinates:[2.2945,48.8584]};
const destination={label:'Place Bellecour',coordinates:[4.832,45.757]};
const station={name:'Aire de Beaune',address:'Autoroute A6',city:'Beaune',coordinates:[4.84,47.04],sourceUrl:'https://www.data.gouv.fr/datasets/64ae3dfcb1dfc7f76770e6c1/',directorySourceUrl:CHARGING_SOURCE,points:[
  {id:'FRABC1',connectors:['ccs'],powerKw:150,availability:'occupied',tariffStatus:'unknown'},
  {id:'FRABC2',connectors:['type2'],powerKw:22,availability:'unknown'},
  {id:'FRABC3',connectors:['ccs','chademo'],powerKw:null,availability:'available'},
  {id:'FRABC4',connectors:['domestic','other'],powerKw:3.7}
]};

test('selected charger areas preserve order and project only named points',()=>{
  const result=chargingSearchPoints({origin:{...origin,token:'secret'},destination,stops:[{id:'one',point:{label:'Pause',coordinates:[4,46]},quoteCents:100},{id:'two',point:{label:'Bad',coordinates:[190,20]}}]});
  assert.deepEqual(result,[{id:'destination',point:destination},{id:'origin',point:origin},{id:'stop:one',point:{label:'Pause',coordinates:[4,46]}}]);
  result[0].point.coordinates[0]=0;assert.equal(destination.coordinates[0],4.832);assert.doesNotMatch(JSON.stringify(result),/token|secret|quoteCents/);
  assert.deepEqual(chargingSearchPoints(),[]);
});
test('charger areas reject malformed coordinates, control labels, numeric labels and unsafe stop IDs',()=>{
  for(const coordinates of [[181,2],[2,91],[2,NaN],[2,Infinity],['2',48],[2],Array(2)]) assert.deepEqual(chargingSearchPoints({origin:{label:'Place',coordinates}}),[]);
  const extra=[2,48];extra.token='secret';assert.deepEqual(chargingSearchPoints({origin:{label:'Place',coordinates:extra}}),[]);
  for(const label of ['',null,{},'2.3, 48.4','48,8; 2,3','Place\nsecret','x'.repeat(241)]) assert.deepEqual(chargingSearchPoints({origin:{label,coordinates:[2,48]}}),[]);
  assert.equal(chargingSearchPoints({origin:{label:'Tour Eiffel (48.85840, 2.29450)',coordinates:[2,48]}})[0].point.label,'Tour Eiffel');
  assert.deepEqual(chargingSearchPoints({stops:[{id:'a\n',point:origin},{id:'',point:origin},{id:'valid',point:origin},{id:'valid',point:destination}]}).map(item=>item.id),['stop:valid']);
  assert.deepEqual(chargingSearchPoints({stops:undefined}),[]);assert.deepEqual(chargingSearchPoints({stops:null}),[]);
});
test('connector and power must match the same actual point, with no availability inference',()=>{
  assert.deepEqual(chargingPointsMatching(station,{connector:'ccs',minPowerKw:150}),[station.points[0]]);
  assert.equal(chargingPointsMatching(station,{connector:'ccs',minPowerKw:0})[1],station.points[2]);
  assert.deepEqual(chargingPointsMatching(station,{connector:'type2',minPowerKw:50}),[]);
  assert.deepEqual(chargingPointsMatching(station,{connector:'chademo',minPowerKw:22}),[]);
  assert.deepEqual(chargingPointsMatching(station,{connector:'any',minPowerKw:350}),[]);
  assert.deepEqual(chargingPointsMatching(station),station.points);
  for(const connector of CHARGING_CONNECTORS.slice(1))assert.ok(chargingPointsMatching(station,{connector,minPowerKw:0}).every(point=>point.connectors.includes(connector)));
  for(const minPowerKw of CHARGING_POWER_FILTERS)assert.ok(chargingPointsMatching(station,{connector:'any',minPowerKw}).every(point=>minPowerKw===0||point.powerKw>=minPowerKw));
  assert.equal(station.points[0].availability,'occupied');assert.equal(station.points[0].tariffStatus,'unknown');
});
test('invalid filters and malformed reported charging points do not create matches',()=>{
  for(const filters of [null,[],false,{connector:'tesla'},{connector:null},{minPowerKw:10},{minPowerKw:'50'},{minPowerKw:NaN}])assert.deepEqual(chargingPointsMatching(station,filters),[]);
  for(const points of [null,{},Array(101).fill(station.points[0]),[{id:'x',connectors:'ccs',powerKw:150}],[{id:'x',connectors:['ccs','fictional'],powerKw:150}]])assert.deepEqual(chargingPointsMatching({points}),[]);
  for(const powerKw of [-1,0,1501,Infinity,NaN,'150'])assert.deepEqual(chargingPointsMatching({points:[{id:'x',connectors:['ccs'],powerKw}]}),[]);
  assert.deepEqual(chargingPointsMatching({points:[station.points[0],station.points[0]]}),[station.points[0]]);
  assert.deepEqual(chargingPointsMatching({points:[{id:'x',connectors:Array(2),powerKw:150}]}),[]);
  assert.deepEqual(chargingPointsMatching({points:[{id:'x',connectors:['ccs']}]}).map(point=>point.id),['x']);
  assert.deepEqual(chargingPointsMatching({points:[{id:'x',connectors:['ccs']} ]},{minPowerKw:22}),[]);
});
test('charger provenance accepts only canonical directory or official dataset references',()=>{
  assert.equal(CHARGING_DIRECTORY_SOURCE,CHARGING_SOURCE);
  assert.equal(chargingStationSource(station),station.sourceUrl);
  assert.equal(chargingStationSource({directorySourceUrl:CHARGING_SOURCE}),CHARGING_SOURCE);
  assert.equal(chargingStationSource({sourceUrl:CHARGING_SOURCE}),CHARGING_SOURCE);
  assert.equal(chargingStationSource({sourceUrl:station.sourceUrl.replace('www.','')}),station.sourceUrl);
  for(const sourceUrl of ['https://fake.example/','http://odre.opendatasoft.com/explore/dataset/bornes-irve/','https://user:secret@odre.opendatasoft.com/explore/dataset/bornes-irve/',`${CHARGING_SOURCE}?token=secret`,`${CHARGING_SOURCE}#token`,`${CHARGING_SOURCE}?`,'https://www.data.gouv.fr/datasets/not-a-dataset/','https://www.data.gouv.fr/datasets/64ae3dfcb1dfc7f76770e6c1/resources/','https://www.data.gouv.fr:444/datasets/64ae3dfcb1dfc7f76770e6c1/','https://odre.opendatasoft.com:443/explore/dataset/bornes-irve/'])assert.equal(chargingStationSource({sourceUrl,directorySourceUrl:CHARGING_SOURCE}),null);
});
test('charger stop points require public provenance, human names and reported lon-lat geometry',()=>{
  assert.deepEqual(chargingStationPoint(station),{label:'Aire de Beaune · Autoroute A6 · Beaune',coordinates:[4.84,47.04]});
  const result=chargingStationPoint(station);result.coordinates[0]=0;assert.equal(station.coordinates[0],4.84);
  for(const invalid of [{...station,sourceUrl:'https://fake.example/'},{...station,coordinates:[1,91]},{...station,coordinates:{lon:4.84,lat:47.04}},{...station,name:'',address:'',city:''},{...station,name:'47.04, 4.84',address:'',city:''}])assert.equal(chargingStationPoint(invalid),null);
  assert.deepEqual(chargingStationPoint({...station,name:'47.04, 4.84',address:'10 rue de Paris',city:''}),{label:'10 rue de Paris',coordinates:[4.84,47.04]});
  assert.doesNotMatch(JSON.stringify(chargingStationPoint({...station,pricePerKwh:0.7,quoteToken:'secret'})),/pricePerKwh|quoteToken|secret/);
});
test('adding a charging break protects the cap, exact duplicates and point-level filters',()=>{
  assert.equal(canAddChargingStop(station,[],{connector:'ccs',minPowerKw:150}),true);
  assert.equal(canAddChargingStop(station,[],{connector:'type2',minPowerKw:50}),false);
  assert.equal(canAddChargingStop(station,[{point:chargingStationPoint(station)}]),false);
  assert.equal(canAddChargingStop(station,Array(8).fill({point:origin})),false);
  assert.equal(canAddChargingStop(station,null),false);assert.equal(canAddChargingStop({...station,points:[]},[]),false);
  assert.equal(canAddChargingStop({...station,sourceUrl:'https://fake.example/'},[]),false);
  assert.equal(canAddChargingStop(station,[{point:{...chargingStationPoint(station),coordinates:[4.85,47.04]}}]),true);
});

test('charging corridor requests require a current selected source road and online explicit identity',async()=>{
  const {chargingCorridorRequest}=await import('../public/charging-search.mjs');
  const now=100000,iso=value=>new Date(value).toISOString(),snapshot={historical:false,selectedRouteId:'selected-road',result:{status:'ready',dataMode:'provider-reference',providerMode:'reference',quoteToken:'R'.repeat(32),fetchedAt:iso(90000),quoteExpiresAt:iso(150000),routes:[{id:'selected-road'}]}};
  assert.deepEqual(chargingCorridorRequest(snapshot,{now}),{quoteToken:'R'.repeat(32),routeId:'selected-road'});
  assert.equal(chargingCorridorRequest(snapshot,{now,online:false}),null);
  for(const mutate of [row=>row.historical=true,row=>row.historical=undefined,row=>row.selectedRouteId='other',row=>row.result.status='partial',row=>row.result.dataMode='sample',row=>row.result.providerMode='sample',row=>row.result.quoteToken='expired',row=>row.result.fetchedAt=iso(now+1),row=>row.result.fetchedAt=iso(now-900000),row=>row.result.quoteExpiresAt=iso(now)]){const value=structuredClone(snapshot);mutate(value);assert.equal(chargingCorridorRequest(value,{now}),null);}
  assert.equal(chargingCorridorRequest(null,{now}),null);
});
test('a charging corridor ticket requires sparse canonical ready evidence within original road and source expiry',async()=>{
  const {chargingCorridorCurrent}=await import('../public/charging-search.mjs');
  const now=100000,iso=value=>new Date(value).toISOString(),data={searchMode:'corridor',scope:'sampled-road-areas',coverageComplete:false,status:'ready',sourceUrl:CHARGING_DIRECTORY_SOURCE,stationToken:'S'.repeat(32),fetchedAt:iso(90000),stationExpiresAt:iso(110000)};
  assert.equal(chargingCorridorCurrent(data,{now}),true);
  for(const change of [{searchMode:'nearby'},{scope:'whole-route'},{coverageComplete:true},{status:'partial'},{status:'stale-cache'},{sourceUrl:'https://example.com/'},{stationToken:'copied-token'},{fetchedAt:iso(now+1)},{fetchedAt:iso(now-600000)},{stationExpiresAt:iso(now)},{stationExpiresAt:null}])assert.equal(chargingCorridorCurrent({...data,...change},{now}),false);
});
