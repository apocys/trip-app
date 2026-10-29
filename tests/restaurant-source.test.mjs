import test from 'node:test';
import assert from 'node:assert/strict';
import {restaurantListingsValid} from '../public/restaurant-search.mjs';
const now=Date.parse('2026-10-29T12:00:00Z');
const osm={name:'OpenStreetMap',url:'https://www.openstreetmap.org/copyright',attribution:'© OpenStreetMap contributors · ODbL'};
const ods={name:'OpenStreetMap via Huwise · France · monthly extract',url:'https://public.opendatasoft.com/explore/dataset/osm-france-food-service/',attribution:'© OpenStreetMap contributors · ODbL · Huwise monthly extract'};
const item={id:'osm-node-1',osm:{type:'node',id:1},name:'TEST ONLY cafe',kind:'cafe',coordinates:[2.3,48.85],pointBasis:'dataset-point',distanceMeters:0,address:null,cuisine:null,openingHours:null,phone:null,website:null,sourceUrl:'https://www.openstreetmap.org/node/1',rating:null,costCents:null,openingStatus:'unknown',dietarySuitability:'unknown',entranceVerified:false};
const context={point:{coordinates:[2.3,48.85]},radiusMeters:1000,expiry:now+900000};
const reply={status:'ready',dataMode:'reported-places',coverage:'limited',truncated:false,fromCache:false,source:ods,fetchedAt:new Date(now).toISOString(),expiresAt:new Date(now+900000).toISOString(),osmBaseAt:null,candidates:[item]};
test('France catalogue listings require their exact monthly provenance and dataset-point representation',()=>{
 assert.equal(restaurantListingsValid(reply,context,{now}),true);
 for(const type of ['node','way','relation'])assert.equal(restaurantListingsValid({...reply,candidates:[{...item,id:`osm-${type}-1`,osm:{type,id:1},sourceUrl:`https://www.openstreetmap.org/${type}/1`}]},context,{now}),true);
 for(const source of [osm,{...ods,name:'OpenStreetMap'},{...ods,url:'https://other.example/'},{...ods,attribution:osm.attribution}])assert.equal(restaurantListingsValid({...reply,source},context,{now}),false);
 for(const pointBasis of ['mapped-node','geometry-center'])assert.equal(restaurantListingsValid({...reply,candidates:[{...item,pointBasis}]},context,{now}),false);
 for(const patch of [{rating:4.5},{costCents:1000},{openingStatus:'open'},{dietarySuitability:'vegetarian'},{entranceVerified:true}])assert.equal(restaurantListingsValid({...reply,candidates:[{...item,...patch}]},context,{now}),false);
});
test('Overpass retains its original point and provenance contract',()=>{
 assert.equal(restaurantListingsValid({...reply,source:osm,candidates:[{...item,pointBasis:'mapped-node'}]},context,{now}),true);
 assert.equal(restaurantListingsValid({...reply,source:osm},context,{now}),false);
 assert.equal(restaurantListingsValid({...reply,source:ods,osmBaseAt:'2026-10-29T11:00:00Z'},context,{now}),false);
});
