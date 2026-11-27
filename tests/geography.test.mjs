import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { createGeographyProvider, GEOCODE_ENDPOINT, ROUTE_ENDPOINT, validateGeocodeQuery, validateRouteRequest } from '../server/geography.mjs';

const lanes = () => ({ geocode: { active: false, lastStart: -Infinity }, route: { active: false, lastStart: -Infinity } });
const request = { origin: { label: 'Paris address', coordinates: [2.3522, 48.8566] }, destination: { label: 'Nice address', coordinates: [7.2619, 43.7102] } };
const geoPayload = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { label: '73 avenue de Paris 94160 Saint-Mandé', type: 'housenumber', score: 0.91 }, geometry: { type: 'Point', coordinates: [2.423, 48.844] } }] };
const routePayload = { code: 'Ok', routes: [{ distance: 931123.4, duration: 31001.8, geometry: { type: 'LineString', coordinates: [[2.3522, 48.8566], [4.8, 45.7], [7.2619, 43.7102]] } }], waypoints: [{ location: request.origin.coordinates, distance: 15 }, { location: request.destination.coordinates, distance: 21 }] };
const provider = options => createGeographyProvider({ enabled: true, routingEnabled: true, lanes: lanes(), ...options });

test('precise points reject coerced, out-of-range and injected URL inputs', () => {
  assert.equal(validateGeocodeQuery('  73 avenue de Paris   Saint-Mandé '), '73 avenue de Paris Saint-Mandé');
  for (const query of [null, '', 'ab', 'a'.repeat(201), 'https://127.0.0.1/private', 'file:///etc/passwd', 'address\u0000']) assert.throws(() => validateGeocodeQuery(query));
  assert.deepEqual(validateRouteRequest(request), request);
  for (const coords of [['2', 48], [Infinity, 48], [181, 48], [2, -91], [2], [2, 48, 0], null]) assert.throws(() => validateRouteRequest({ ...request, origin: { label: 'Point', coordinates: coords } }));
  assert.throws(() => validateRouteRequest({ ...request, url: 'http://169.254.169.254' }));
  assert.throws(() => validateRouteRequest({ ...request, origin: { ...request.origin, url: 'https://elsewhere' } }));
});

test('IGN fixed-origin search maps valid candidates and caches successful responses', async () => {
  let calls = 0; let upstream; let options;
  const geo = provider({ fetchImpl: async (url, init) => { calls++; upstream = new URL(url); options = init; return Response.json(geoPayload); } });
  const first = await geo.geocode('73 avenue de Paris');
  assert.equal(first.status, 'ready'); assert.equal(first.candidates[0].precision, 'address');
  assert.deepEqual(first.candidates[0].coordinates, [2.423, 48.844]);
  assert.equal(upstream.origin, new URL(GEOCODE_ENDPOINT).origin);
  assert.equal(upstream.pathname, '/geocodage/search'); assert.equal(upstream.searchParams.get('limit'), '5');
  assert.equal(upstream.searchParams.get('autocomplete'), '0'); assert.equal(options.redirect, 'error');
  assert.match(options.headers['user-agent'], /Miloroute/);
  assert.equal((await geo.geocode('73 avenue de Paris')).fromCache, true); assert.equal(calls, 1);
});

test('same-name IGN places retain reported locality and specific category for selection', async () => {
  const place=(coordinates,category,city)=>({type:'Feature',geometry:{type:'Point',coordinates},properties:{_type:'poi',toponym:'Gare de Lyon',category:[category,'transport'],postcode:['75012'],city:[city,'Paris']}});
  const payload={type:'FeatureCollection',features:[place([2.372965,48.845654],'station de métro','Paris 12e Arrondissement'),place([2.374677,48.844162],'gare voyageurs uniquement','Paris 12e Arrondissement'),place([4.8,45.7],'gare voyageurs uniquement','Lyon')]};
  let calls=0;
  const geo=provider({fetchImpl:async()=>{calls++;return Response.json(payload);}});
  const result=await geo.geocode('Gare de Lyon, Paris');
  assert.equal(result.status,'ready');assert.equal(new Set(result.candidates.map(row=>row.label)).size,3);
  assert.equal(result.candidates[0].displayName,'Gare de Lyon');
  assert.equal(result.candidates[0].context,'station de métro · 75012 Paris 12e Arrondissement');
  assert.equal(result.candidates[1].label,'Gare de Lyon · gare voyageurs uniquement · 75012 Paris 12e Arrondissement');
  assert.deepEqual(result.candidates[1].coordinates,[2.374677,48.844162]);
  assert.deepEqual((await geo.geocode('Gare de Lyon, Paris')).candidates,result.candidates);assert.equal(calls,1);
});

test('IGN place context uses bounded reported text without coercion or invented locality', async () => {
  const properties=[{toponym:'Named place',city:'Saint-Mandé',postcode:'94160',category:'parking'},{toponym:'Name only',city:[null,{},''],postcode:12345,category:{}},{toponym:'N'.repeat(240),city:['Town'.repeat(40)],postcode:['75012'],category:['Type'.repeat(40)]},{toponym:'Safe\u0000 name',city:['Town\u202e spoof'],postcode:['not a postcode'],category:[null,'parking']}];
  const geo=provider({fetchImpl:async()=>Response.json({type:'FeatureCollection',features:properties.map((p,i)=>({properties:p,geometry:{type:'Point',coordinates:[2+i*.01,48]}}))})});
  const rows=(await geo.geocode('Entered query is not locality')).candidates;
  assert.equal(rows[0].label,'Named place · parking · 94160 Saint-Mandé');
  assert.equal(rows[1].label,'Name only');assert.equal(rows[1].context,'');
  assert.ok(rows[2].label.length<=240);assert.match(rows[2].label,/75012 Town/);
  assert.doesNotMatch(JSON.stringify(rows),/Entered query|\[object Object\]|not a postcode|\u0000|\u202e/);
});

test('complete IGN address labels and identity remain unchanged', async () => {
  const enriched=structuredClone(geoPayload);Object.assign(enriched.features[0].properties,{city:'Saint-Mandé',postcode:'94160',category:['address']});
  const original=(await provider({fetchImpl:async()=>Response.json(geoPayload)}).geocode('73 avenue de Paris')).candidates[0];
  const row=(await provider({fetchImpl:async()=>Response.json(enriched)}).geocode('73 avenue de Paris')).candidates[0];
  assert.deepEqual(row,original);assert.equal(row.label,geoPayload.features[0].properties.label);
});

test('provider coordinate text never becomes a stop or stay label', async () => {
  const coordinates=[2.374677,48.844162];
  const properties={_type:'poi',toponym:'Rest area (48.844162, 2.374677)',city:['Paris (48.844162, 2.374677)'],postcode:['75012'],category:['parking (48.844162, 2.374677)']};
  const geo=provider({fetchImpl:async()=>Response.json({type:'FeatureCollection',features:[{properties,geometry:{type:'Point',coordinates}}]})});
  const row=(await geo.geocode('Public place')).candidates[0];
  const {stayCandidate}=await import('../public/stay-comparison-ui.mjs');
  assert.equal(row.label,'Rest area · parking · 75012 Paris');
  assert.equal(stayCandidate(row).point.label,row.label);assert.deepEqual(stayCandidate(row).point.coordinates,coordinates);
  assert.doesNotMatch(row.displayName+row.context,/48\.844162|2\.374677/);
});

test('coordinate-only legacy labels fall back to the usable reported toponym', async () => {
  const geo=provider({fetchImpl:async()=>Response.json({type:'FeatureCollection',features:[{properties:{label:'48.844162, 2.374677',toponym:'Useful named POI',city:['Paris']},geometry:{type:'Point',coordinates:[2.374677,48.844162]}}]})});
  const result=await geo.geocode('Public named place');assert.equal(result.status,'ready');assert.equal(result.candidates[0].label,'Useful named POI · Paris');
});

test('ordinary and reverse labels never split a Unicode character at the boundary', async () => {
  const payload=structuredClone(geoPayload);payload.features[0].properties.label='A'.repeat(239)+'🚗';
  const make=()=>provider({fetchImpl:async()=>Response.json(payload)});
  for(const result of [await make().geocode('Public long address'),await make().reverse([2,48])]){
    assert.equal(result.status,'ready');assert.equal(result.candidates[0].label,'A'.repeat(239));assert.doesNotMatch(result.candidates[0].label,/[\uD800-\uDFFF]/u);
  }
});

test('route preview preserves provider geometry and unknown money/traffic rather than demo prices', async () => {
  let upstream;
  const geo = provider({ fetchImpl: async url => { upstream = new URL(url); return Response.json(routePayload); } });
  const result = await geo.route(request);
  assert.equal(result.status, 'ready'); assert.equal(result.dataMode, 'provider-reference');
  assert.equal(result.routes[0].distanceMeters, 931123); assert.equal(result.routes[0].durationSeconds, 31002);
  assert.equal(result.routes[0].tolls.costCents, null); assert.equal(result.routes[0].fuelCostCents, null);
  assert.equal(result.traffic, 'unknown'); assert.match(result.disclosure, /Development.*no guaranteed live ETA/);
  assert.equal(upstream.href.startsWith(ROUTE_ENDPOINT), true); assert.equal(upstream.searchParams.get('radiuses'), '1000;1000');
  assert.equal(upstream.searchParams.get('overview'), 'full');
  assert.equal(result.snappedPoints[0].distanceMeters, 15);
  const renamed = { ...request, origin: { ...request.origin, label: 'Renamed location' } };
  const cached = await geo.route(renamed);
  assert.equal(cached.fromCache, true); assert.equal(cached.origin.label, 'Renamed location');
});

test('coalesced searches do not duplicate upstream requests and all route instances share spacing lane', {timeout:3000}, async () => {
  let resolveFetch; let calls = 0; let time = 2000; let notifyStart;
  let started = new Promise(resolve => { notifyStart = resolve; });
  const shared = lanes();
  const options = { now: () => time, lanes: shared, fetchImpl: async () => { calls++; notifyStart(); return new Promise(resolve => { resolveFetch = resolve; }); } };
  const firstProvider = provider(options); const secondProvider = provider(options);
  const first = firstProvider.route(request); const same = firstProvider.route(request);
  await started;
  assert.equal((await secondProvider.route(request)).status, 'busy'); assert.equal(calls, 1);
  resolveFetch(Response.json(routePayload));
  assert.equal((await first).status, 'ready'); assert.equal((await same).status, 'ready');
  assert.equal((await secondProvider.route(request)).status, 'busy');
  time += 1000;
  started = new Promise(resolve => { notifyStart = resolve; });
  const later = secondProvider.route(request); await started; resolveFetch(Response.json(routePayload));
  assert.equal((await later).status, 'ready'); assert.equal(calls, 2);
});

test('provider failure, malformed geometry, oversized stream, timeout and empty routes remain safe', async () => {
  const failing = provider({ fetchImpl: async () => { throw new Error('secret address token'); } });
  const failed = await failing.route(request); assert.equal(failed.status, 'unavailable'); assert.deepEqual(failed.routes, []);
  assert.ok(!JSON.stringify(failed).includes('secret'));
  const empty = provider({ fetchImpl: async () => Response.json({ code: 'NoRoute' }) });
  assert.equal((await empty.route(request)).status, 'no-route');
  const malformed = provider({ fetchImpl: async () => Response.json({ ...routePayload, routes: [{ ...routePayload.routes[0], geometry: { type: 'LineString', coordinates: [[181, 0], [2, 48]] } }] }) });
  assert.equal((await malformed.route(request)).status, 'unavailable');
  const stream = provider({ fetchImpl: async () => new Response(new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(262145)); controller.close(); } })) });
  assert.equal((await stream.geocode('Lyon station')).status, 'unavailable');
  const timeout = provider({ timeoutMs: 5, fetchImpl: async () => new Promise(() => {}) });
  assert.equal((await timeout.geocode('Lyon station')).status, 'unavailable');
  const none = provider({ fetchImpl: async () => Response.json({ type: 'FeatureCollection', features: [] }) });
  assert.equal((await none.geocode('No location')).status, 'no-results');
});

test('disable switches never contact providers and stale route caches are not served on failure', async () => {
  let calls = 0; let time = 5000; let unavailable = false;
  const disabled = provider({ enabled: false, fetchImpl: async () => { calls++; throw new Error(); } });
  assert.equal((await disabled.geocode('Lyon address')).status, 'disabled'); assert.equal((await disabled.route(request)).status, 'disabled'); assert.equal(calls, 0);
  const geo = provider({ cacheMs: 10, now: () => time, fetchImpl: async () => { if (unavailable) throw new Error(); return Response.json(routePayload); } });
  await geo.route(request); time += 1000; unavailable = true;
  const result = await geo.route(request); assert.equal(result.status, 'unavailable'); assert.deepEqual(result.routes, []);
});

async function fixture(t, geographyProvider) {
  const app = createApp({ geographyProvider });
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(async () => { app.closeAllConnections(); await new Promise(resolve => app.close(resolve)); });
  return `http://127.0.0.1:${app.address().port}`;
}

test('HTTP endpoints validate before invoking providers and reject cross-origin route submissions', async t => {
  let calls = 0;
  const url = await fixture(t, { geocode: async () => { calls++; return { status: 'ready', candidates: [] }; }, route: async () => { calls++; return { status: 'busy', routes: [] }; } });
  const post = (value, extra = {}) => fetch(`${url}/api/route`, { method: 'POST', headers: { 'content-type': 'application/json', ...extra }, body: JSON.stringify(value) });
  assert.equal((await fetch(`${url}/api/geocode?q=Lyon`)).status, 200);
  for (const query of ['q=https%3A%2F%2F127.0.0.1', 'q=Lyon&url=http://169.254.169.254', 'q=Lyon&q=Paris', 'q=ab']) assert.equal((await fetch(`${url}/api/geocode?${query}`)).status, 400);
  assert.equal((await post({ ...request, url: 'http://127.0.0.1' })).status, 400);
  assert.equal((await post(request, { origin: 'https://attacker.example' })).status, 403);
  assert.equal((await fetch(`${url}/api/route`)).status, 405);
  assert.equal(calls, 1);
  const busy = await post(request); assert.equal(busy.status, 200); assert.equal(busy.headers.get('retry-after'), '1'); assert.equal((await busy.json()).status, 'busy');
  assert.equal(calls, 2);
});


test('saved road identity follows geometry when provider alternative order changes',async()=>{
  const first=routePayload.routes[0];const second={...first,distance:950000,duration:32000,geometry:{type:'LineString',coordinates:[[2.3522,48.8566],[5.1,46.2],[7.2619,43.7102]]}};
  const before=await provider({fetchImpl:async()=>Response.json({...routePayload,routes:[first,second]})}).route(request);
  const after=await provider({fetchImpl:async()=>Response.json({...routePayload,routes:[second,first]})}).route(request);
  assert.equal(before.routes[0].id,after.routes[1].id);
  assert.equal(before.routes[1].id,after.routes[0].id);
  assert.notEqual(before.routes[0].id,before.routes[1].id);
});

test('reverse lookup uses a fixed IGN address radius, caches by selected point and preserves nearest-address distinction', async () => {
  let calls = 0; let upstream;
  const geo = provider({ fetchImpl: async url => { calls++; upstream = new URL(url); return Response.json({ ...geoPayload, features: [{ ...geoPayload.features[0], properties: { ...geoPayload.features[0].properties, distance: 23.6 } }] }); } });
  const point = [2.4231, 48.8441]; const result = await geo.reverse(point);
  assert.equal(upstream.pathname, '/geocodage/reverse'); assert.equal(upstream.origin, 'https://data.geopf.fr');
  assert.equal(upstream.searchParams.get('index'), 'address'); assert.equal(upstream.searchParams.get('limit'), '1');
  assert.deepEqual(JSON.parse(upstream.searchParams.get('searchgeom')), { type: 'Circle', coordinates: point, radius: 200 });
  assert.equal(result.status, 'ready'); assert.equal(result.candidates[0].distanceMeters, 24);
  assert.deepEqual(result.candidates[0].coordinates, [2.423, 48.844]); assert.match(result.disclosure, /not a confirmed entrance/);
  assert.equal((await geo.reverse(point)).fromCache, true); assert.equal(calls, 1);
  assert.rejects(() => geo.reverse(['2', 48]));
});

test('HTTP reverse rejects unexpected, duplicate and coerced parameters without provider calls', async t => {
  const requests = [];
  const url = await fixture(t, { reverse: async point => { requests.push(point); return { status: 'ready', candidates: [] }; } });
  for (const query of ['', '?lon=2', '?lon=2&lat=48&url=https://elsewhere', '?lon=2&lon=3&lat=48', '?lon=NaN&lat=48', '?lon=181&lat=48', '?lon=2&lat=-91', '?lon=2e0&lat=48']) assert.equal((await fetch(`${url}/api/reverse${query}`)).status, 400);
  assert.equal((await fetch(`${url}/api/reverse?lon=2&lat=48`, { method: 'POST' })).status, 405);
  assert.equal(requests.length, 0);
  assert.equal((await fetch(`${url}/api/reverse?lon=2.4231&lat=48.8441`)).status, 200);
  assert.deepEqual(requests, [[2.4231, 48.8441]]);
});

test('production routing permits configured operator HTTPS or explicitly private HTTP and excludes reference backends', async () => {
  const { routingConfiguration } = await import('../server/geography.mjs');
  const config = routingConfiguration({ NODE_ENV: 'production', TRIP_OSRM_BASE_URL: 'https://roads.example/engine' });
  assert.equal(config.endpoint, 'https://roads.example/engine/route/v1/driving/'); assert.equal(config.enabled, true);
  assert.equal(routingConfiguration({ NODE_ENV: 'production' }).enabled, false);
  for (const url of ['https://routing.openstreetmap.de/routed-car', 'https://router.project-osrm.org', 'https://user:secret@roads.example', 'https://roads.example?key=secret', 'file:///etc/passwd', 'http://public.example', 'http://169.254.169.254', 'http://10.attacker.example', 'http://192.168.attacker.example']) assert.throws(() => routingConfiguration({ NODE_ENV: 'production', TRIP_OSRM_BASE_URL: url, TRIP_OSRM_ALLOW_PRIVATE_HTTP: 'true' }));
  assert.throws(() => routingConfiguration({ TRIP_OSRM_BASE_URL: 'http://osrm:5000' }));
  assert.equal(routingConfiguration({ TRIP_OSRM_BASE_URL: 'http://osrm:5000', TRIP_OSRM_ALLOW_PRIVATE_HTTP: 'true' }).endpoint, 'http://osrm:5000/route/v1/driving/');
  let upstream;
  const geo = provider({ routing: config, fetchImpl: async url => { upstream = url; return Response.json(routePayload); } });
  const result = await geo.route(request); assert.ok(upstream.startsWith(config.endpoint)); assert.equal(result.providerMode, 'configured');
  assert.equal(result.traffic, 'unknown'); assert.equal(result.routes[0].tolls.costCents, null);
  assert.ok(!JSON.stringify(geo.capabilities()).includes('roads.example'));
});

const tomtomEnv={NODE_ENV:'production',TRIP_IGN_USAGE_APPROVED:'true',TRIP_ROUTING_PROVIDER:'tomtom',TRIP_TOMTOM_ROUTING_ENABLED:'true',TRIP_TOMTOM_KEY:'fixture_only_not_a_real_key'};
const tomtomPayload={formatVersion:'0.0.12',routes:[{summary:{lengthInMeters:931123.4,travelTimeInSeconds:32001.8,trafficDelayInSeconds:1000,noTrafficTravelTimeInSeconds:30000,departureTime:'2026-10-01T14:00:00+02:00',arrivalTime:'2026-10-01T22:53:22+02:00'},legs:[{points:[{longitude:2.3522,latitude:48.8566},{longitude:4.8,latitude:45.7}]},{points:[{longitude:4.8,latitude:45.7},{longitude:7.2619,latitude:43.7102}]}]}]};
const tomtom=options=>createGeographyProvider({env:tomtomEnv,lanes:lanes(),budget:{reserve:async()=>true},...options});

test('TomTom routing requires operator flag, key and budget, with no automatic paid fallback',async()=>{
 let calls=0;
 for(const options of [{env:{...tomtomEnv,TRIP_TOMTOM_KEY:''}},{env:{...tomtomEnv,TRIP_TOMTOM_ROUTING_ENABLED:'false'}},{env:{...tomtomEnv,TRIP_GEOGRAPHY_ENABLED:'false'}},{budget:null}]){
  const geo=tomtom({...options,fetchImpl:async()=>{calls++;return Response.json(tomtomPayload);}});
  assert.equal((await geo.route(request)).status,'disabled');assert.equal(geo.capabilities().routing,'disabled');
 }
 assert.equal(calls,0);
 const missing=tomtom({env:{...tomtomEnv,TRIP_TOMTOM_KEY:'bad key? secret'},fetchImpl:async()=>{calls++;throw new Error();}});
 assert.equal((await missing.route(request)).status,'disabled');assert.equal(calls,0);
});

test('TomTom fixed-origin traffic-aware routes use server key and preserve geometry, times and unknown prices',async()=>{
 let upstream,init,reserves=0;
 const geo=tomtom({now:()=>Date.parse('2026-10-01T12:00:00Z'),budget:{reserve:async name=>{assert.equal(name,'routing');reserves++;return true;}},fetchImpl:async(url,options)=>{upstream=new URL(url);init=options;return Response.json(tomtomPayload);}});
 const result=await geo.route(request);
 assert.equal(upstream.origin,'https://api.tomtom.com');assert.equal(upstream.pathname,'/routing/1/calculateRoute/48.8566,2.3522:43.7102,7.2619/json');
 assert.equal(upstream.searchParams.get('key'),tomtomEnv.TRIP_TOMTOM_KEY);
 for(const[key,value]of Object.entries({maxAlternatives:'2',traffic:'true',routeType:'fastest',departAt:'now',routeRepresentation:'polyline',computeTravelTimeFor:'all'}))assert.equal(upstream.searchParams.get(key),value);
 assert.equal(init.redirect,'error');assert.equal(reserves,1);assert.equal(result.status,'ready');assert.equal(result.traffic,'provider-estimate');assert.equal(result.routingProvider,'tomtom');
 assert.equal(result.fetchedAt,'2026-10-01T12:00:00.000Z');assert.equal(result.routes[0].distanceMeters,931123);assert.equal(result.routes[0].durationSeconds,32002);
 assert.deepEqual(result.routes[0].geometry.coordinates,routePayload.routes[0].geometry.coordinates);
 assert.equal(result.routes[0].traffic.delaySeconds,1000);assert.equal(result.routes[0].departureTime,'2026-10-01T14:00:00+02:00');assert.equal(result.routes[0].arrivalTime,'2026-10-01T22:53:22+02:00');
 assert.equal(result.routes[0].tolls.costCents,null);assert.equal(result.routes[0].fuelCostCents,null);assert.equal(result.routes[0].chargingCostCents,null);
 assert.match(result.source.attribution,/TomTom/);assert.match(result.disclosure,/departure now/);
 assert.equal(geo.capabilities().routing,'configured');assert.equal(geo.capabilities().routingProvider,'tomtom');
 assert.ok(!JSON.stringify([result,geo.capabilities()]).includes(tomtomEnv.TRIP_TOMTOM_KEY));assert.ok(!JSON.stringify(result).includes('api.tomtom.com'));
 const cached=await geo.route({...request,origin:{...request.origin,label:'New display label'}});assert.equal(cached.fromCache,true);assert.equal(cached.origin.label,'New display label');assert.equal(reserves,1);
});

test('TomTom coalescing and spacing reserve one request per attempt; exhausted budget never fetches',async()=>{
 let release,calls=0,reserves=0,time=5000;
 const geo=tomtom({now:()=>time,budget:{reserve:async()=>{reserves++;return true;}},fetchImpl:async()=>{calls++;return new Promise(resolve=>{release=resolve;});}});
 const first=geo.route(request),same=geo.route(request);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls,1);assert.equal(reserves,1);release(Response.json(tomtomPayload));assert.equal((await first).status,'ready');assert.equal((await same).status,'ready');
 await geo.route(request);assert.equal(reserves,1);
 const different={...request,destination:{label:'Montpellier',coordinates:[3.879,43.609]}};
 assert.equal((await geo.route(different)).status,'busy');assert.equal(reserves,1);
 const blocked=tomtom({budget:{reserve:async()=>false},fetchImpl:async()=>{calls++;throw new Error('should not fetch');}});
 assert.equal((await blocked.route(request)).status,'disabled');assert.equal(calls,1);
 const failed=tomtom({budget:{reserve:async()=>{throw new Error('ledger inaccessible');}},fetchImpl:async()=>{calls++;throw new Error();}});
 assert.equal((await failed.route(request)).status,'unavailable');assert.equal(calls,1);
});

test('TomTom malformed/oversized/time-out responses leak no key, never invent prices and keep geometry identities',async()=>{
 const invalids=[{routes:[{...tomtomPayload.routes[0],summary:{lengthInMeters:'931123',travelTimeInSeconds:1}}]},{routes:[{...tomtomPayload.routes[0],legs:[{points:[{longitude:181,latitude:48},{longitude:2,latitude:48}]}]}]}, {routes:[{...tomtomPayload.routes[0],legs:[{encodedPolyline:'secret-shaped-value'}]}]}];
 for(const payload of invalids)assert.equal((await tomtom({fetchImpl:async()=>Response.json(payload)}).route(request)).status,'unavailable');
 const secret=tomtomEnv.TRIP_TOMTOM_KEY;
 const bad=await tomtom({fetchImpl:async()=>{throw new Error(secret);}}).route(request);assert.equal(bad.status,'unavailable');assert.ok(!JSON.stringify(bad).includes(secret));
 const tooBig=tomtom({fetchImpl:async()=>new Response(new Uint8Array(2097153))});assert.equal((await tooBig.route(request)).status,'unavailable');
 const timeout=tomtom({timeoutMs:5,fetchImpl:async()=>new Promise(()=>{})});assert.equal((await timeout.route(request)).status,'unavailable');
 assert.equal((await tomtom({fetchImpl:async()=>Response.json({routes:[]})}).route(request)).status,'no-route');
 const alternative={...tomtomPayload.routes[0],legs:[{points:[{longitude:2.3522,latitude:48.8566},{longitude:5,latitude:46},{longitude:7.2619,latitude:43.7102}]}]};
 const before=await tomtom({fetchImpl:async()=>Response.json({routes:[tomtomPayload.routes[0],alternative]})}).route(request);
 const after=await tomtom({fetchImpl:async()=>Response.json({routes:[alternative,tomtomPayload.routes[0]]})}).route(request);
 assert.equal(before.routes[0].id,after.routes[1].id);assert.equal(before.routes[1].id,after.routes[0].id);
});

const stopRequest={...request,waypoints:[{label:'Lunch stop',coordinates:[3.7,47.1]},{label:'Overnight stop',coordinates:[5.1,45.8]}]};
function osrmStopPayload(input=stopRequest){
 const points=[input.origin,...(input.waypoints??[]),input.destination];
 return {code:'Ok',routes:[{distance:950123.4,duration:32000.2,geometry:{type:'LineString',coordinates:points.map(point=>point.coordinates)},legs:points.slice(1).map((point,index)=>({distance:100001.4+index*1000,duration:3600.2+index*60}))}],waypoints:points.map(point=>({location:[point.coordinates[0]+.00001,point.coordinates[1]],distance:8.5}))};
}
function tomtomStopPayload(input=stopRequest){
 const points=[input.origin,...(input.waypoints??[]),input.destination];
 return {routes:[{summary:{lengthInMeters:950123.4,travelTimeInSeconds:32000.2},legs:points.slice(1).map((point,index)=>({summary:{lengthInMeters:100001.4+index*1000,travelTimeInSeconds:3600.2+index*60},points:[points[index],point].map(value=>({longitude:value.coordinates[0],latitude:value.coordinates[1]}))}))}]};
}

test('optional ordered waypoints are bounded and validated like precise endpoints',()=>{
 assert.deepEqual(validateRouteRequest(request),request);
 assert.deepEqual(validateRouteRequest({...request,waypoints:[]}),{...request,waypoints:[]});
 assert.deepEqual(validateRouteRequest(stopRequest),stopRequest);
 const copied=validateRouteRequest(stopRequest);copied.waypoints[0].coordinates[0]=100;assert.equal(stopRequest.waypoints[0].coordinates[0],3.7);
 for(const waypoints of [null,{},'3.7,47.1',Array(1),Array.from({length:9},()=>stopRequest.waypoints[0]),[{coordinates:[3,47]}],[{label:' ',coordinates:[3,47]}],[{label:'Invalid',coordinates:['3',47]}],[{label:'Invalid',coordinates:[3,91]}],[{label:'Invalid',coordinates:[3,47,0]}],[{label:'Invalid\u0000',coordinates:[3,47]}],[{label:'URL injection',coordinates:[3,47],url:'https://169.254.169.254/'}],[{label:'Nested injection',coordinates:[3,47],options:{profile:'truck'}}]])assert.throws(()=>validateRouteRequest({...request,waypoints}));
 assert.throws(()=>validateRouteRequest({...stopRequest,url:'https://attacker.example'}));
});

test('OSRM sends all stops in order and returns full geometry, per-leg metrics and all snapped road points',async()=>{
 let upstream;
 const geo=provider({fetchImpl:async url=>{upstream=new URL(url);return Response.json(osrmStopPayload());}});
 const result=await geo.route(stopRequest);
 assert.equal(result.status,'ready');assert.deepEqual(result.waypoints,stopRequest.waypoints);
 assert.equal(upstream.origin,new URL(ROUTE_ENDPOINT).origin);
 assert.equal(upstream.pathname,'/routed-car/route/v1/driving/2.3522,48.8566;3.7,47.1;5.1,45.8;7.2619,43.7102');
 assert.equal(upstream.searchParams.get('radiuses'),'1000;1000;1000;1000');assert.equal(upstream.searchParams.get('overview'),'full');
 assert.deepEqual(result.routes[0].legs,[{distanceMeters:100001,durationSeconds:3600},{distanceMeters:101001,durationSeconds:3660},{distanceMeters:102001,durationSeconds:3720}]);
 assert.deepEqual(result.routes[0].geometry.coordinates,[stopRequest.origin,...stopRequest.waypoints,stopRequest.destination].map(point=>point.coordinates));
 assert.equal(result.snappedPoints.length,4);assert.equal(result.snappedPoints[1].distanceMeters,9);assert.notDeepEqual(result.snappedPoints[1].coordinates,stopRequest.waypoints[0].coordinates);
 assert.deepEqual(result.waypoints[0].coordinates,stopRequest.waypoints[0].coordinates);assert.equal(result.routes[0].tolls.costCents,null);assert.equal(result.routes[0].chargingCostCents,null);
});

test('waypoint cache keys distinguish order and coordinates, preserve current labels and reuse empty direct routes',async()=>{
 let calls=0,time=1000;
 const geo=provider({now:()=>time,fetchImpl:async url=>{
  calls++;const all=new URL(url).pathname.split('/driving/')[1].split(';').map(point=>point.split(',').map(Number));
  return Response.json(osrmStopPayload({origin:{label:'a',coordinates:all[0]},destination:{label:'b',coordinates:all.at(-1)},waypoints:all.slice(1,-1).map(coordinates=>({label:'stop',coordinates}))}));
 }});
 await geo.route(stopRequest);const renamed=await geo.route({...stopRequest,waypoints:stopRequest.waypoints.map(point=>({...point,label:`Renamed ${point.label}`}))});
 assert.equal(renamed.fromCache,true);assert.equal(calls,1);assert.equal(renamed.waypoints[0].label,'Renamed Lunch stop');
 time+=1000;await geo.route({...stopRequest,waypoints:[...stopRequest.waypoints].reverse()});assert.equal(calls,2);
 time+=1000;await geo.route({...stopRequest,waypoints:[{...stopRequest.waypoints[0],coordinates:[3.71,47.1]},stopRequest.waypoints[1]]});assert.equal(calls,3);
 time+=1000;await geo.route(request);assert.equal(calls,4);assert.equal((await geo.route({...request,waypoints:[]})).fromCache,true);assert.equal(calls,4);
});

test('stop routes fail safely when provider legs or road snapping are missing, malformed or mismatched',async()=>{
 const base=osrmStopPayload();
 for(const candidate of [{...base.routes[0],legs:undefined},{...base.routes[0],legs:base.routes[0].legs.slice(1)},{...base.routes[0],legs:[...base.routes[0].legs,base.routes[0].legs[0]]},{...base.routes[0],legs:base.routes[0].legs.map((leg,index)=>index===1?{distance:-1,duration:20}:leg)},{...base.routes[0],legs:base.routes[0].legs.map((leg,index)=>index===1?{distance:20,duration:'3600'}:leg)}]){
  const result=await provider({fetchImpl:async()=>Response.json({...base,routes:[candidate]})}).route(stopRequest);assert.equal(result.status,'unavailable');assert.deepEqual(result.routes,[]);assert.deepEqual(result.waypoints,stopRequest.waypoints);
 }
 for(const snapped of [undefined,base.waypoints.slice(1),base.waypoints.map((point,index)=>index===1?{...point,location:[181,47]}:point)])assert.equal((await provider({fetchImpl:async()=>Response.json({...base,waypoints:snapped})}).route(stopRequest)).status,'unavailable');
 const noRoute=await provider({fetchImpl:async()=>Response.json({code:'NoRoute'})}).route(stopRequest);assert.equal(noRoute.status,'no-route');assert.deepEqual(noRoute.waypoints,stopRequest.waypoints);
 const failed=await provider({fetchImpl:async()=>{throw new Error('upstream address detail');}}).route(stopRequest);assert.equal(failed.status,'unavailable');assert.deepEqual(failed.waypoints,stopRequest.waypoints);assert.ok(!JSON.stringify(failed).includes('upstream address detail'));
});

test('TomTom ordered stops normalize leg summaries and use one budget reservation per provider attempt',async()=>{
 let upstream,reserves=0,calls=0;
 const geo=tomtom({budget:{reserve:async name=>{assert.equal(name,'routing');reserves++;return true;}},fetchImpl:async url=>{calls++;upstream=new URL(url);return Response.json(tomtomStopPayload());}});
 const [result,same]=await Promise.all([geo.route(stopRequest),geo.route(stopRequest)]);
 assert.equal(result.status,'ready');assert.equal(same.status,'ready');assert.equal(reserves,1);assert.equal(calls,1);
 assert.equal(upstream.pathname,'/routing/1/calculateRoute/48.8566,2.3522:47.1,3.7:45.8,5.1:43.7102,7.2619/json');
 assert.deepEqual(result.waypoints,stopRequest.waypoints);assert.deepEqual(result.routes[0].legs,[{distanceMeters:100001,durationSeconds:3600},{distanceMeters:101001,durationSeconds:3660},{distanceMeters:102001,durationSeconds:3720}]);
 assert.equal(result.routes[0].geometry.coordinates.length,4);assert.equal(result.routes[0].tolls.costCents,null);assert.equal(result.traffic,'provider-estimate');
 assert.equal((await geo.route(stopRequest)).fromCache,true);assert.equal(reserves,1);assert.ok(!JSON.stringify(result).includes(tomtomEnv.TRIP_TOMTOM_KEY));
 const base=tomtomStopPayload();
 for(const legs of [base.routes[0].legs.slice(1),[...base.routes[0].legs,base.routes[0].legs[0]],base.routes[0].legs.map((leg,index)=>index===1?{...leg,summary:undefined}:leg),base.routes[0].legs.map((leg,index)=>index===1?{...leg,summary:{lengthInMeters:5,travelTimeInSeconds:NaN}}:leg)]){
  const invalid=await tomtom({fetchImpl:async()=>Response.json({routes:[{...base.routes[0],legs}]})}).route(stopRequest);assert.equal(invalid.status,'unavailable');assert.deepEqual(invalid.waypoints,stopRequest.waypoints);assert.deepEqual(invalid.routes,[]);
 }
});

test('HTTP stop requests preserve ordered labels and reject invalid waypoints before invoking routing',async t=>{
 const calls=[];const url=await fixture(t,{route:async input=>{calls.push(input);return {status:'busy',routes:[],waypoints:input.waypoints??[]};}});
 const post=value=>fetch(`${url}/api/route`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)});
 for(const waypoints of [null,Array.from({length:9},()=>stopRequest.waypoints[0]),[{...stopRequest.waypoints[0],url:'http://169.254.169.254'}],[{label:'Bad coordinates',coordinates:['3',47]}]])assert.equal((await post({...request,waypoints})).status,400);
 assert.equal(calls.length,0);
 const response=await post(stopRequest);assert.equal(response.status,200);assert.deepEqual(calls,[stopRequest]);assert.deepEqual((await response.json()).waypoints,stopRequest.waypoints);
});

const ignTrip = { origin: { label: 'Annecy', coordinates: [6.12,45.9] }, destination: { label: 'Chessy', coordinates: [2.76,48.88] },
  waypoints: [{ label: 'First private label', coordinates: [4.84,46.78] }, { label: 'Second private label', coordinates: [3.57,47.79] }] };
const ignPoints = [ignTrip.origin,...ignTrip.waypoints,ignTrip.destination].map(point=>point.coordinates);
function ignResponse(points=ignPoints) {
  const portions = points.slice(1).map((end,i)=>({ start:points[i].join(','), end:end.join(','), distance:2000, duration:300 }));
  return {resource:'bdtopo-osrm', resourceVersion:'2026-11-25', profile:'car', optimization:'fastest', crs:'EPSG:4326',
    distanceUnit:'meter', timeUnit:'second', start:points[0].join(','), end:points.at(-1).join(','),
    distance:2000*portions.length, duration:300*portions.length, portions, geometry:{type:'LineString',coordinates:structuredClone(points)}};
}
const ignEnv = {NODE_ENV:'production',TRIP_IGN_USAGE_APPROVED:'true',TRIP_ROUTING_PROVIDER:'ign'};

test('IGN production road uses an explicit France provider, ordered coordinate-only requests and dated attribution',async t=>{
  const {isIgnRouteSource} = await import('../public/ign-route-source.mjs');
  let calls=0;
  const geo=createGeographyProvider({env:ignEnv,lanes:lanes(),fetchImpl:async(url,options)=>{
    calls++;
    const upstream=new URL(url);
    assert.equal(upstream.origin+upstream.pathname,'https://data.geopf.fr/navigation/itineraire');
    assert.equal(upstream.searchParams.get('start'),'6.12,45.9');
    assert.equal(upstream.searchParams.get('end'),'2.76,48.88');
    assert.equal(upstream.searchParams.get('intermediates'),'4.84,46.78|3.57,47.79');
    assert.equal(upstream.searchParams.get('profile'),'car');
    assert.equal(upstream.searchParams.get('distanceUnit'),'meter');
    assert.equal(upstream.searchParams.get('timeUnit'),'second');
    assert.ok(!url.includes('private')&&!url.includes('Annecy'));
    assert.equal(options.redirect,'error');
    return Response.json(ignResponse());
  }});
  const base=await fixture(t,geo);
  const response=await fetch(base+'/api/route',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(ignTrip)});
  assert.equal(response.status,200);
  const result=await response.json();
  assert.equal(result.status,'ready');
  assert.equal(result.routingProvider,'ign');
  assert.equal(result.traffic,'unknown');
  assert.ok(result.quoteToken);
  assert.ok(isIgnRouteSource(result.source));
  assert.ok(!isIgnRouteSource({...result.source,attribution:'untrusted'}));
  assert.match(result.source.attribution,/2026-11-25$/);
  assert.deepEqual(result.routes[0].legs,Array(3).fill({distanceMeters:2000,durationSeconds:300}));
  assert.deepEqual(result.routes[0].geometry.coordinates,ignPoints);
  assert.deepEqual(result.snappedPoints.map(point=>point.distanceMeters),[0,0,0,0]);
  assert.deepEqual(result.routes[0].guidance,{status:'unavailable',steps:[]});
  assert.equal(result.routes[0].tolls.costCents,null);
  const duplicate=await geo.route({...ignTrip,origin:{...ignTrip.origin,label:'Changed private label'}});
  assert.equal(duplicate.fromCache,true);
  assert.equal(duplicate.origin.label,'Changed private label');
  assert.equal(calls,1);
});

test('IGN keeps geography controls and cannot silently activate a disabled or unselected provider',async()=>{
  for(const env of [{...ignEnv,TRIP_GEOGRAPHY_ENABLED:'false'},{...ignEnv,TRIP_IGN_USAGE_APPROVED:'false'},{NODE_ENV:'production',TRIP_IGN_USAGE_APPROVED:'true'}]){
    const geo=createGeographyProvider({env,lanes:lanes(),fetchImpl:async()=>assert.fail('no upstream call')});
    assert.equal((await geo.route(ignTrip)).status,'disabled');
    assert.equal(geo.capabilities().routing,'disabled');
  }
});

test('IGN rejects inconsistent route data and distant snaps',async()=>{
  for(const [change,status] of [
    [r=>{r.distanceUnit='kilometer';},'unavailable'],
    [r=>{r.timeUnit='minute';},'unavailable'],
    [r=>{r.resourceVersion='<untrusted>';},'unavailable'],
    [r=>{r.portions.pop();},'unavailable'],
    [r=>{r.portions[1].start='0,0';},'unavailable'],
    [r=>{r.distance=120;},'unavailable'],
    [r=>{r.geometry.coordinates.splice(1,1);},'unavailable'],
    [r=>{r.geometry.coordinates.reverse();},'unavailable'],
    [r=>{r.geometry.coordinates[1]=[1,90];r.portions[0].end='1,90';r.portions[1].start='1,90';},'no-route']
  ]){
    const payload=ignResponse();
    change(payload);
    const geo=createGeographyProvider({env:ignEnv,lanes:lanes(),fetchImpl:async()=>Response.json(payload)});
    const result=await geo.route(ignTrip);
    assert.equal(result.status,status);
    assert.deepEqual(result.routes,[]);
  }
});

test('IGN keeps snapped stops in a long returned road within the existing saved-route size limit',async()=>{
  const points=[[2,48],[2.1,48],[2.2,48]],response=ignResponse(points);
  const geometry=Array.from({length:22001},(_,i)=>[2+i/110000,48]);
  response.geometry.coordinates=geometry;
  const geo=createGeographyProvider({env:ignEnv,lanes:lanes(),fetchImpl:async()=>Response.json(response)});
  const point=i=>({label:'Selected point',coordinates:points[i]});
  const route=await geo.route({origin:point(0),destination:point(2),waypoints:[point(1)]});
  assert.equal(route.status,'ready');
  const shape=route.routes[0].geometry.coordinates;
  assert.ok(shape.length<=20000);
  assert.ok(shape.some(p=>Math.abs(p[0]-2.1)<0.00003));
  assert.deepEqual([shape[0],shape.at(-1)],[points[0],points[2]]);
});

test('IGN reported steps establish a timed meal location and retain absent bearings',async()=>{
  const {roadPositionAtLegTime}=await import('../shared/road-stops.mjs');
  const timed=ignResponse();
  timed.portions.forEach((portion,i)=>{
    const start=ignPoints[i],end=ignPoints[i+1];
    portion.steps=[{distance:portion.distance,duration:portion.duration,instruction:{type:'depart',modifier:'straight'},geometry:{type:'LineString',coordinates:[start,end]}},
      {distance:0,duration:0,instruction:{type:'arrive'},geometry:{type:'LineString',coordinates:[end,end]}}];
  });
  const geo=()=>createGeographyProvider({env:ignEnv,lanes:lanes(),fetchImpl:async()=>Response.json(timed)});
  const result=await geo().route(ignTrip),road=result.routes[0];
  assert.equal(road.guidance.status,'ready');
  assert.equal(road.guidance.steps.length,6);
  assert.equal(road.guidance.steps[0].maneuver.bearingBefore,null);
  assert.equal(road.guidance.steps[0].maneuver.bearingAfter,null);
  assert.equal(roadPositionAtLegTime(road,{legIndex:1,elapsedSeconds:150}).planningBasis,'provider-step-time');
  timed.portions[1].steps[0].geometry.coordinates.splice(1,0,[9,40]);
  const damaged=await geo().route(ignTrip);
  assert.equal(damaged.status,'ready');
  assert.equal(damaged.routes[0].guidance.status,'unavailable');
  assert.equal(roadPositionAtLegTime(damaged.routes[0],{legIndex:1,elapsedSeconds:150}),null);
});
