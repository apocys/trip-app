import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {createRestaurantProvider, restaurantConfiguration} from '../server/restaurants.mjs';
import {restaurantListingsValid} from '../public/restaurant-search.mjs';
import {restaurantCards} from '../public/restaurant-cards.mjs';

const require = createRequire(import.meta.url);
const now = Date.parse('2026-11-27T12:00:00Z');
const query = {coordinates:[6.13,45.9],radiusMeters:1000};
const envFor = file => ({NODE_ENV:'production', TRIP_RESTAURANT_FORMAT:'geodatamine-france',
  TRIP_RESTAURANT_GEOPACKAGE:file, TRIP_RESTAURANT_SOURCE_APPROVED:'true', TRIP_RESTAURANTS_ENABLED:'true'});
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(),'miloroute-meals-'));
  t.after(() => rm(directory,{force:true,recursive:true}));
  const path = join(directory,'restaurants.gpkg');
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE gpkg_contents(table_name,data_type,srs_id,last_change);
    INSERT INTO gpkg_contents VALUES('sql_statement','features',3857,'2026-11-27T05:00:00Z');
    CREATE TABLE sql_statement(fid INTEGER PRIMARY KEY,osm_id,type,name,opening_hours,cuisine,phone,website,com_nom);
    INSERT INTO sql_statement VALUES(1,'way/77','restaurant','Test Café',NULL,'regional',NULL,NULL,'Annecy');
    CREATE VIRTUAL TABLE rtree_sql_statement_geom USING rtree(id,minx,maxx,miny,maxy);`);
  const x = 6378137 * query.coordinates[0] * Math.PI/180;
  const y = 6378137 * Math.asinh(Math.tan(query.coordinates[1]*Math.PI/180));
  db.prepare('INSERT INTO rtree_sql_statement_geom VALUES(1,?,?,?,?)').run(x,x,y,y);
  db.close();
  return path;
}
test('local French listings work through individual and batched production searches with source attribution and unknown claims',async t=>{
  const path=await fixture(t);
  let reservations=0, outbound=0;
  const provider=createRestaurantProvider({env:envFor(path),now:()=>now,lanes:{},budget:{reserve:async()=>{reservations++;return true;}},
    fetchImpl:()=>{outbound++;throw Error('External lookup');}});
  assert.equal(provider.capabilities().enabled,true);
  const batch=await provider.queryMany([query,{coordinates:[2,48],radiusMeters:500}]);
  assert.deepEqual(batch.results.map(row=>row.status),['ready','no-data']);
  const cached=await provider.query(query);
  assert.equal(cached.fromCache,true);
  assert.equal(cached.candidates[0].sourceUrl,'https://www.openstreetmap.org/way/77');
  assert.equal(cached.candidates[0].pointBasis,'dataset-point');
  assert.equal(cached.candidates[0].dietarySuitability,'unknown');
  assert.equal(cached.candidates[0].openingStatus,'unknown');
  assert.equal(cached.osmBaseAt,null);
  const expiry=now+900000;
  assert.equal(restaurantListingsValid({...cached,expiresAt:new Date(expiry).toISOString()},{point:query,radiusMeters:1000,expiry},{now}),true);
  const html=restaurantCards(cached,{language:'fr'});
  assert.match(html,/GéoDataMine/);assert.doesNotMatch(html,/mensuel|monthly/);
  assert.equal(outbound,0);assert.equal(reservations,1);
});
test('missing, expired and future snapshots do not serve results; production switches, file configuration and ledger are enforced',async t=>{
  const path=await fixture(t);
  for(const [file,time] of [[path,now+7*86400000],[path,now-86400000],[path+'.missing',now]]) {
    const provider=createRestaurantProvider({env:envFor(file),now:()=>time,lanes:{},budget:{reserve:async()=>true}});
    assert.equal(provider.capabilities().enabled,false);
    assert.equal((await provider.query(query)).status,'unavailable');
  }
  for(const key of ['TRIP_RESTAURANT_SOURCE_APPROVED','TRIP_RESTAURANTS_ENABLED']){
    const provider=createRestaurantProvider({env:{...envFor(path),[key]:'false'},budget:{reserve:async()=>true}});
    assert.equal((await provider.query(query)).status,'disabled');
  }
  assert.equal((await createRestaurantProvider({env:envFor(path)}).query(query)).status,'disabled');
  for(const patch of [{TRIP_RESTAURANT_GEOPACKAGE:'relative.gpkg'},{TRIP_RESTAURANT_ENDPOINT:'https://api.example.org/query'},{TRIP_OVERPASS_CH_KEY:'held-test-only'}]){
    assert.throws(()=>restaurantConfiguration({...envFor(path),...patch}),/GéoDataMine/);
  }
});

test('local-only reads can exceed 38 while persisted operator limits and per-traveller fairness still apply', async t => {
  const file = await fixture(t);
  const {createProviderBudget, initializeProviderBudget} = await import('../server/provider-budget.mjs');
  const {createMotorwayAreasProvider} = await import('../server/motorway-areas.mjs');
  const env = {...envFor(file), TRIP_PROVIDER_BUDGET_FILE: join(file,'..','budget.json'),
    TRIP_RESTAURANTS_DAILY_LIMIT:'44', TRIP_RESTAURANTS_MONTHLY_LIMIT:'42', TRIP_MOTORWAY_AREAS_ENABLED:'true'};
  await initializeProviderBudget(env.TRIP_PROVIDER_BUDGET_FILE,{fairness:true});
  let clock = now, fetched = 0;
  const budget = createProviderBudget({env, now:()=>clock});
  const setup = {env, budget, lanes:{}, now:()=>clock, fetchImpl:()=>{fetched++;throw Error('unexpected network call');}};
  const local = createRestaurantProvider(setup);
  const motorway = createMotorwayAreasProvider({...setup,lanes:{}});
  assert.equal(motorway.capabilities().enabled,false);
  assert.equal((await motorway.query({coordinates:query.coordinates,radiusMeters:15000},{principal:'local-a'})).status,'disabled');
  async function lookup(index,principal) {
    clock += 2100;
    const area = {coordinates:[2+index/100000,47],radiusMeters:500};
    if (index%2) return (await local.query(area,{principal})).status;
    return (await local.queryMany([area],{principal})).results[0].status;
  }
  for(let index=0;index<24;index++) assert.equal(await lookup(index,'local-a'),'no-data');
  assert.equal(await lookup(24,'local-a'),'budget-exhausted');
  for(let index=24;index<42;index++) assert.equal(await lookup(index,'local-b'),'no-data');
  assert.equal(await lookup(42,'local-b'),'budget-exhausted');
  const status=await budget.status();assert.equal(status.providers.restaurants.dailyUsed,42);assert.equal(status.providers.restaurants.monthlyUsed,42);
  assert.equal(status.providers.restaurants.dailyLimit,44);
  await budget.close();

  // Switching an existing ledger back to a network source restores the lower
  // cap immediately. Both callers share counters spent before the switch.
  const overpass={...env,TRIP_RESTAURANT_FORMAT:'overpass',TRIP_RESTAURANT_ENDPOINT:'https://approved.example/query'};
  const networkBudget=createProviderBudget({env:overpass,now:()=>clock});
  assert.equal((await networkBudget.status()).providers.restaurants.dailyLimit,38);
  const options={...setup,env:overpass,budget:networkBudget};
  assert.equal((await createRestaurantProvider({...options,lanes:{}}).query(query,{principal:'new'})).status,'budget-exhausted');
  assert.equal((await createMotorwayAreasProvider({...options,lanes:{}}).query({coordinates:query.coordinates,radiusMeters:15000},{principal:'new'})).status,'budget-exhausted');
  assert.equal(fetched,0); await networkBudget.close();
});

test('individual and batch meal observations expire within the snapshot lifetime', async t => {
  const path = await fixture(t);
  const expires = Date.parse('2026-12-04T05:00:00Z');
  for (const batched of [false, true]) {
    let clock = expires - 900000;
    const provider = createRestaurantProvider({env:envFor(path), lanes:{}, now:()=>clock, budget:{reserve:async()=>true}});
    const read = async area => batched ? (await provider.queryMany([area])).results[0] : provider.query(area);
    assert.equal((await read(query)).status,'ready');
    clock = expires - 1;
    assert.equal((await read(query)).fromCache,true);
    assert.equal((await read({...query,radiusMeters:2000})).status,'unavailable');
    clock = expires;
    assert.notEqual(provider.queryWorkHint(query).kind,'cache');
    assert.notEqual(provider.queryManyWorkHint([query]).kind,'cache');
    assert.notEqual((await read(query)).status,'ready');
  }
});
