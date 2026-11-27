import {checkRequest, createRequestCoalescer, PlanningLimitError} from './request-lifetime.mjs';
import {RESTAURANT_OBSERVATION_MS, localMealSource, mealSnapshotReady, readMealSnapshot} from './restaurant-geopackage.mjs';
import { isIP } from 'node:net';
import { RequestError } from '../shared/planner.mjs';
import { validCoordinates } from './geography.mjs';
import {RESTAURANT_ODS_SOURCE, RESTAURANT_GEODATAMINE_SOURCE} from '../public/restaurant-source.mjs';
import {RESTAURANT_ODS_ENDPOINT,restaurantOdsUrl,parseRestaurantOds} from './restaurant-ods.mjs';
import {overpassChAuthentication} from './overpass-ch.mjs';

export const RESTAURANT_ENDPOINT = 'https://overpass-api.de/api/interpreter';
export const RESTAURANT_SOURCE = Object.freeze({ name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', attribution: '© OpenStreetMap contributors · ODbL' });
const LIMITS = Object.freeze({ intervalMs: 2000, timeoutMs: 7000, responseBytes: 131072, dailyRequests: 40, dailyBytes: 5000000, cacheEntries: 50, cacheMs: RESTAURANT_OBSERVATION_MS });
const sharedLane = { active: false, lastStart: -Infinity, day: '', requests: 0, bytes: 0, cache: new Map(), pending: new Map() };
const clean = (value, limit = 240) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, limit) : '';

function publicHost(host) {
  return host.length <= 253 && host.includes('.') && /^[a-z0-9.-]+$/i.test(host) && !isIP(host)
    && !/^(?:\d+\.)*\d+$/.test(host) && !/(?:^|\.)(?:localhost|local|internal|lan|home|invalid)$/.test(host)
    && host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(part));
}

function serviceUrl(raw) {
  let url;
  try { url = new URL(raw); } catch { throw new Error('TRIP_RESTAURANT_ENDPOINT must be an absolute HTTPS service URL.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !publicHost(url.hostname)) {
    throw new Error('Restaurant discovery requires a public HTTPS hostname without credentials, query parameters or fragments.');
  }
  return url;
}

export function restaurantConfiguration(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const format=env.TRIP_RESTAURANT_FORMAT===undefined||env.TRIP_RESTAURANT_FORMAT===''?'overpass':env.TRIP_RESTAURANT_FORMAT;
  if(!['overpass','ods-france','geodatamine-france'].includes(format))throw new Error('TRIP_RESTAURANT_FORMAT must be overpass, ods-france or geodatamine-france.');
  const configured = typeof env.TRIP_RESTAURANT_ENDPOINT === 'string' && Boolean(env.TRIP_RESTAURANT_ENDPOINT.trim());
  if (format === 'geodatamine-france') {
    const snapshot = env.TRIP_RESTAURANT_GEOPACKAGE;
    if (!localMealSource(env)) {
      throw new Error('GéoDataMine requires an absolute TRIP_RESTAURANT_GEOPACKAGE path without an Overpass endpoint or key.');
    }
    return {format, snapshot, endpoint: RESTAURANT_GEODATAMINE_SOURCE.url, configured:true, mode:'local-france',
      enabled: production ? env.TRIP_RESTAURANTS_ENABLED === 'true' && env.TRIP_RESTAURANT_SOURCE_APPROVED === 'true' : env.TRIP_RESTAURANTS_ENABLED !== 'false'};
  }
  if(format==='ods-france'){
    overpassChAuthentication(env,RESTAURANT_ODS_ENDPOINT,format);
    if(configured)throw new Error('The ODS France preview uses its fixed dataset endpoint; do not configure TRIP_RESTAURANT_ENDPOINT.');
    return {format,endpoint:RESTAURANT_ODS_ENDPOINT,configured:false,mode:'development-ods-france',enabled:!production&&env.TRIP_RESTAURANTS_ENABLED!=='false'};
  }
  const endpoint = serviceUrl(configured ? env.TRIP_RESTAURANT_ENDPOINT.trim() : RESTAURANT_ENDPOINT);
  overpassChAuthentication(env,endpoint.href,format);
  const publicHosts = ['overpass.kumi.systems', 'overpass.private.coffee', 'overpass.osm.ch', 'overpass.nchc.org.tw', 'overpass.openstreetmap.ru', 'overpass.openstreetmap.fr', 'overpass.osm.jp', 'overpass.osm.rambler.ru', 'overpass.osm.vi-di.fr', 'maps.mail.ru'];
  if (production && configured && (endpoint.hostname === 'overpass-api.de' || endpoint.hostname.endsWith('.overpass-api.de') || publicHosts.some(host=>endpoint.hostname===host||endpoint.hostname.endsWith('.'+host)))) {
    throw new Error('Shared public Overpass servers cannot be configured as a production restaurant backend.');
  }
  return { format, endpoint: endpoint.href, configured, mode: configured ? 'configured' : 'development-reference',
    enabled: production ? configured && env.TRIP_RESTAURANTS_ENABLED === 'true' && env.TRIP_RESTAURANT_SOURCE_APPROVED === 'true' : env.TRIP_RESTAURANTS_ENABLED !== 'false' };
}

export function validateRestaurantQuery(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['coordinates', 'radiusMeters'].includes(key))
    || !validCoordinates(input.coordinates) || (input.radiusMeters !== undefined && ![500, 1000, 2000].includes(input.radiusMeters))) {
    throw new RequestError('Use numeric WGS84 coordinates and a restaurant radius of 500, 1000 or 2000 metres.', ['coordinates', 'radiusMeters'], 'INVALID_RESTAURANT_QUERY');
  }
  return { coordinates: input.coordinates.slice(), radiusMeters: input.radiusMeters ?? 1000 };
}

function reportedWebsite(value) {
  const text = clean(value, 500);
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password && publicHost(url.hostname) ? url.href : null;
  } catch { return null; }
}

function reportedPhone(value) {
  const phone = clean(value, 80).replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

function sourceTimestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().replace('.000Z', 'Z') === value.replace('.000Z', 'Z') ? value : null;
}

function distanceMeters(a, b) {
  const radians = value => value * Math.PI / 180;
  const latA = radians(a[1]), latB = radians(b[1]);
  const h = Math.sin((latB - latA) / 2) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin(radians(b[0] - a[0]) / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)));
}

function parsePlaces(payload, request, rawTruncated=payload?.elements?.length>=80) {
  if (!payload || !Array.isArray(payload.elements) || payload.remark) throw new Error('restaurant-response-format');
  const seen = new Set(); const candidates = [];
  for (const element of payload.elements.slice(0, 80)) {
    const type = element?.type, id = element?.id, tags = element?.tags;
    if (!['node', 'way', 'relation'].includes(type) || !Number.isSafeInteger(id) || id <= 0 || !tags || typeof tags !== 'object' || Array.isArray(tags)) continue;
    const name = clean(tags.name, 160), kind = tags.amenity;
    if (!name || !['restaurant', 'fast_food', 'cafe'].includes(kind)) continue;
    const coordinates = type === 'node' ? [element.lon, element.lat] : [element.center?.lon, element.center?.lat];
    if (!validCoordinates(coordinates)) continue;
    const distance = distanceMeters(request.coordinates, coordinates), key = `${type}:${id}`;
    if (distance > request.radiusMeters || seen.has(key)) continue;
    seen.add(key);
    const address = [clean(tags['addr:housenumber'], 30), clean(tags['addr:street'], 120)].filter(Boolean).join(' ');
    const locality = [clean(tags['addr:postcode'], 30), clean(tags['addr:city'], 80)].filter(Boolean).join(' ');
    candidates.push({ id: `osm-${type}-${id}`, osm: { type, id }, name, kind, coordinates,
      pointBasis: type === 'node' ? 'mapped-node' : 'geometry-center', distanceMeters: Math.round(distance),
      address: [address, locality].filter(Boolean).join(', ') || null,
      cuisine: clean(tags.cuisine, 120) || null, openingHours: clean(tags.opening_hours) || null,
      phone: reportedPhone(tags['contact:phone']) || reportedPhone(tags.phone),
      website: reportedWebsite(tags['contact:website']) || reportedWebsite(tags.website),
      sourceUrl: `https://www.openstreetmap.org/${type}/${id}`, rating: null, costCents: null,
      openingStatus: 'unknown', dietarySuitability: 'unknown', entranceVerified: false });
  }
  candidates.sort((a, b) => a.distanceMeters - b.distanceMeters || a.id.localeCompare(b.id));
  return { status: candidates.length ? 'ready' : 'no-data', candidates: candidates.slice(0, 12), osmBaseAt: sourceTimestamp(payload.osm3s?.timestamp_osm_base),
    truncated: rawTruncated || candidates.length > 12 };
}

const denseArray=value=>Array.isArray(value)&&Reflect.ownKeys(value).length===value.length+1&&Array.from({length:value.length},(_,index)=>{const descriptor=Object.getOwnPropertyDescriptor(value,index);return descriptor?.enumerable&&Object.hasOwn(descriptor,'value');}).every(Boolean);
function validateRestaurantBatch(inputs){
  if(!denseArray(inputs)||inputs.length<1||inputs.length>18)throw new RequestError('Choose one to eighteen exact restaurant areas.',[],'INVALID_RESTAURANT_QUERY');
  return inputs.map(input=>{
    if(!input||typeof input!=='object'||Array.isArray(input)||![Object.prototype,null].includes(Object.getPrototypeOf(input))||Reflect.ownKeys(input).some(key=>typeof key!=='string'||!['coordinates','radiusMeters'].includes(key)||!Object.hasOwn(Object.getOwnPropertyDescriptor(input,key),'value'))||!denseArray(input.coordinates))throw new RequestError('Use exact numeric restaurant areas.',[],'INVALID_RESTAURANT_QUERY');
    return validateRestaurantQuery(input);
  });
}

/** Named sets delimit each area's bounded rows with its complete source count. */
function parseBatchPlaces(payload,queries){
  if(!payload||!Array.isArray(payload.elements)||Object.hasOwn(payload,'remark'))throw new Error('restaurant-response-format');
  let offset=0;
  const results=queries.map(request=>{
    const elements=[];
    while(offset<payload.elements.length&&payload.elements[offset]?.type!=='count'){
      const row=payload.elements[offset++];if(elements.length>=80||!['node','way','relation'].includes(row?.type))throw new Error('restaurant-response-framing');elements.push(row);
    }
    const marker=payload.elements[offset++],tags=marker?.tags,keys=['nodes','ways','relations','total'];
    if(marker?.type!=='count'||marker.id!==0||Object.keys(marker).some(key=>!['type','id','tags'].includes(key))||!tags||typeof tags!=='object'||Array.isArray(tags)||Object.keys(tags).some(key=>!keys.includes(key)&&key!=='areas')||Object.hasOwn(tags,'areas')&&tags.areas!=='0'||keys.some(key=>typeof tags[key]!=='string'||!/^(?:0|[1-9]\d*)$/.test(tags[key])||!Number.isSafeInteger(Number(tags[key]))))throw new Error('restaurant-response-framing');
    const totals=Object.fromEntries(keys.map(key=>[key,Number(tags[key])])),rawCounts={nodes:0,ways:0,relations:0},identities=new Set();
    for(const row of elements){const identity=JSON.stringify([row.type,row.id]);if(identities.has(identity))throw new Error('restaurant-response-framing');identities.add(identity);rawCounts[{node:'nodes',way:'ways',relation:'relations'}[row.type]]++;}
    if(totals.total!==totals.nodes+totals.ways+totals.relations||elements.length!==Math.min(80,totals.total)||['nodes','ways','relations'].some(key=>rawCounts[key]>totals[key]||totals.total<=80&&rawCounts[key]!==totals[key]))throw new Error('restaurant-response-framing');
    return parsePlaces({elements,osm3s:payload.osm3s},request,totals.total>80);
  });
  if(offset!==payload.elements.length)throw new Error('restaurant-response-framing');
  return results;
}

/** Process-local pacing/cache plus a required persistent attempt budget in production. No queue/retries. */
export function createRestaurantProvider({ env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(), timeoutMs = LIMITS.timeoutMs,
  intervalMs = LIMITS.intervalMs, lanes = sharedLane, dailyRequestLimit = LIMITS.dailyRequests, dailyByteLimit = LIMITS.dailyBytes, budget = null } = {}) {
  const config = restaurantConfiguration(env);
  const authentication=overpassChAuthentication(env,config.endpoint,config.format);
  const production = env.NODE_ENV === 'production';
  const local = config.format === 'geodatamine-france';
  const source = local ? RESTAURANT_GEODATAMINE_SOURCE : config.format === 'ods-france' ? RESTAURANT_ODS_SOURCE : RESTAURANT_SOURCE;
  const budgetReady = typeof budget?.reserve === 'function';
  const enabled = config.enabled && (!production || budgetReady);
  const timeout = Number.isFinite(timeoutMs) ? Math.max(1, Math.min(LIMITS.timeoutMs, timeoutMs)) : LIMITS.timeoutMs;
  const spacing = Number.isFinite(intervalMs) ? Math.max(LIMITS.intervalMs, intervalMs) : LIMITS.intervalMs;
  const networkMaxRequests = Number.isFinite(dailyRequestLimit) ? Math.max(0, Math.min(LIMITS.dailyRequests, Math.floor(dailyRequestLimit))) : LIMITS.dailyRequests;
  // Local queries spend the configured persistent allowance in production.
  // No network bytes are reserved. Pacing, single-flight and cache limits remain.
  const maxRequests = local ? null : networkMaxRequests;
  const maxBytes = Number.isFinite(dailyByteLimit) ? Math.max(0, Math.min(LIMITS.dailyBytes, Math.floor(dailyByteLimit))) : LIMITS.dailyBytes;
  lanes.cache ??= new Map(); lanes.pending ??= new Map();
  lanes.active ??= false; lanes.lastStart ??= -Infinity;
  lanes.day ??= ''; lanes.requests ??= 0; lanes.bytes ??= 0;
  const requests = createRequestCoalescer({pending: lanes.pending, maxPending: 1, clone: structuredClone});
  const queryKey = request => `${config.snapshot ?? authentication.scope}:${config.format}:${config.endpoint}:${request.radiusMeters}:${request.coordinates.join(',')}`;
  const listingBase=()=>({candidates:[],dataMode:'reported-places',source,coverage:'limited',truncated:false,fetchedAt:null,osmBaseAt:null,fromCache:false});
  async function readSource(attempt,queries,batched,onDispatch=()=>{}){
    if (local) {
      attempt.check(); onDispatch();
      return readMealSnapshot(config.snapshot, queries, now(), parsePlaces, attempt.check);
    }
    let url=config.endpoint;
    /** @type {RequestInit} */
    let init;
    const headers={...authentication.headers,accept:'application/json','user-agent':'Miloroute-Restaurant-Preview/0.1 (+https://github.com/apocys/trip-app)'};
    if(config.format==='ods-france'){
      url=restaurantOdsUrl(queries);init={method:'GET',redirect:'error',signal:attempt.signal,headers};
    }else{
      const queryText=batched?'[out:json][timeout:5];'+queries.map(({coordinates:[lon,lat],radiusMeters},index)=>`nwr["amenity"~"^(restaurant|fast_food|cafe)$"](around:${radiusMeters},${lat},${lon})->.q${index};.q${index} out body center 80;.q${index} out count;`).join(''):`[out:json][timeout:5];nwr["amenity"~"^(restaurant|fast_food|cafe)$"](around:${queries[0].radiusMeters},${queries[0].coordinates[1]},${queries[0].coordinates[0]});out body center 80;`;
      init={method:'POST',redirect:'error',signal:attempt.signal,headers:{...headers,'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({data:queryText}).toString()};
    }
    lanes.lastStart=now();attempt.check();onDispatch();
    const response=await attempt.wait(fetchImpl(url,init)),payload=await attempt.readJson(response,LIMITS.responseBytes);
    return config.format==='ods-france'?parseRestaurantOds(payload,queries,parsePlaces):batched?parseBatchPlaces(payload,queries):[parsePlaces(payload,queries[0])];
  }
  const originalExpiry=cached=>Math.min(cached.at,Date.parse(cached.data.fetchedAt))+LIMITS.cacheMs;
  const fresh=(cached,clock)=>cached&&clock>=cached.at&&clock-cached.at<LIMITS.cacheMs&&Date.parse(cached.data.fetchedAt)<=clock&&originalExpiry(cached)>clock;
  // Network work hints preserve the admission clock for legacy entries. Local
  // snapshots also have a fixed dataset expiry tied to the original observation.
  const singleCacheHit=(cached,clock)=>local?fresh(cached,clock):cached&&clock>=cached.at&&clock-cached.at<LIMITS.cacheMs;
  function batchState(inputs){
    const queries=validateRestaurantBatch(inputs),unique=new Map(queries.map(request=>[queryKey(request),request])),warm=new Map(),cold=[];
    const clock=now();for(const [key,request] of [...unique.entries()].sort(([a],[b])=>a.localeCompare(b))){const cached=lanes.cache.get(key);if(fresh(cached,clock))warm.set(key,cached);else cold.push({key,request});}
    return {queries,warm,cold,key:`batch:${JSON.stringify(cold.map(row=>row.key))}`};
  }
  /** Pure exact-query observation; neither cache pruning nor admission occurs here. */
  function queryManyWorkHint(inputs){
    const state=batchState(inputs),expiresAt=state.warm.size?new Date(Math.min(...[...state.warm.values()].map(originalExpiry))).toISOString():null;
    if(!enabled)return {kind:'disabled',expiresAt:null,nextAdmissionDelayMs:0};
    if(!state.cold.length)return {kind:'cache',expiresAt,nextAdmissionDelayMs:0};
    const pending=lanes.pending.get(state.key);
    if(pending){const busy=pending.controller.signal.aborted||pending.finished;return {kind:busy?'busy':'join',expiresAt,nextAdmissionDelayMs:busy?null:0};}
    if(lanes.active||lanes.pending.size)return {kind:'busy',expiresAt,nextAdmissionDelayMs:null};
    const delay=spacing-(now()-lanes.lastStart);return {kind:delay>0?'busy':'cold',expiresAt,nextAdmissionDelayMs:delay>0?Math.max(100,delay):0};
  }
  async function queryMany(inputs,/** @type {import('./request-lifetime.mjs').RequestOptions} */ options={}){
    checkRequest(options);const state=batchState(inputs);
    const finish=(coldRows=new Map(),supplierAttempts=0,joined=false)=>{
      checkRequest(options);const clock=now();let cacheHits=0;
      const results=state.queries.map(request=>{
        const key=queryKey(request),cached=state.warm.get(key);
        if(cached){if(!fresh(cached,clock))return {...listingBase(),status:'expired'};cacheHits++;return structuredClone({...cached.data,fromCache:true});}
        const row=coldRows.get(key);if(row&&['ready','no-data'].includes(row.status)&&!(Date.parse(row.fetchedAt)<=clock&&Date.parse(row.fetchedAt)+LIMITS.cacheMs>clock))return {...listingBase(),status:'expired'};
        return structuredClone(row??{...listingBase(),status:'unavailable'});
      });checkRequest(options);return {results,supplierAttempts,cacheHits,joined};
    };
    const failed=status=>({rows:state.cold.map(({key})=>/** @type {[string,ReturnType<typeof listingBase>&{status:string}]} */([key,{...listingBase(),status}])),supplierAttempts:0});
    if(!enabled)return {results:state.queries.map(()=>({...listingBase(),status:'disabled'})),supplierAttempts:0,cacheHits:0,joined:false};
    if(!state.cold.length)return finish();
    const pending=lanes.pending.get(state.key),joined=Boolean(pending&&!pending.controller.signal.aborted&&!pending.finished);
    if(!pending&&(lanes.active||now()-lanes.lastStart<spacing))return finish(new Map(failed('busy').rows));
    const reply=await requests.run(state.key,options,async lifetime=>{
      lifetime.check();const day=new Date(now()).toISOString().slice(0,10);if(lanes.day!==day){lanes.day=day;lanes.requests=0;lanes.bytes=0;}
      if(!local&&(lanes.requests>=maxRequests||lanes.bytes+LIMITS.responseBytes>maxBytes))return failed('budget-exhausted');
      lanes.active=true;lanes.lastStart=now();let supplierAttempts=0;
      try{
        if(await lifetime.admit('restaurants',production?budget:undefined)!==true)return failed('budget-exhausted');lifetime.check();lanes.requests++;if(!local)lanes.bytes+=LIMITS.responseBytes;
        const localReadAt=local?now():null;
        const parsed=await lifetime.timeout(timeout,attempt=>readSource(attempt,state.cold.map(row=>row.request),true,()=>{supplierAttempts=1;}));
        lifetime.check();const fetchedAt=new Date(localReadAt??now()).toISOString(),rows=state.cold.map(({key},index)=>{const result=parsed[index],observed=['ready','no-data'].includes(result.status);return [key,{...listingBase(),...result,fetchedAt:observed?fetchedAt:null,osmBaseAt:observed&&result.osmBaseAt&&Date.parse(result.osmBaseAt)<=Date.parse(fetchedAt)?result.osmBaseAt:null}];});
        const stored=rows.filter(([,data])=>['ready','no-data'].includes(data.status)).map(([key,data])=>[key,structuredClone(data)]);lifetime.check();const at=now();if(at<Date.parse(fetchedAt)||at>=Date.parse(fetchedAt)+LIMITS.cacheMs)throw new Error('restaurant-response-expired');
        // All frames, bytes, observations and lifetime checks pass before any cache entry changes.
        for(const [key,data] of stored){if(!lanes.cache.has(key)&&lanes.cache.size>=LIMITS.cacheEntries)lanes.cache.delete(lanes.cache.keys().next().value);lanes.cache.set(key,{at,data});}
        return {rows,supplierAttempts};
      }catch(error){if(error instanceof PlanningLimitError)throw error;lifetime.check();return {...failed('unavailable'),supplierAttempts};}
    },failed('busy'),{onDrain:()=>{lanes.active=false;}});
    return finish(new Map(reply.rows.map(([key,row])=>[key,row])),reply.supplierAttempts,joined);
  }
  function capabilities() {
    return { enabled: enabled && (!local || mealSnapshotReady(config.snapshot, now())), mode: config.mode, source, dataMode: 'reported-places', coverage: 'limited',
      processLocalLimits: true, persistentBudgetRequired: production, persistentBudgetControlled: production && budgetReady,
      limitScope: production ? 'single-host persistent attempts; process-local pacing and response limits' : 'process-local development reference limits', minimumIntervalMs: spacing,
      maxDailyRequests: maxRequests, maxDailyResponseBytes: local ? null : maxBytes, maxResponseBytes: local ? null : LIMITS.responseBytes,
      cacheRetentionMs: LIMITS.cacheMs,
      maxCandidates: 12, radiusOptions: [500, 1000, 2000], ratings: false, prices: false, availability: false, entrancesVerified: false };
  }
  /** Read-only work observation. Dispatch admission and source freshness remain authoritative. */
  function queryWorkHint(input) {
    const request=validateRestaurantQuery(input),base={expiresAt:null,nextAdmissionDelayMs:0};
    if(!enabled)return {kind:'disabled',...base};
    const key=queryKey(request),clock=now(),cached=lanes.cache.get(key);
    if(singleCacheHit(cached,clock))return {kind:'cache',expiresAt:new Date(Math.min(cached.at,Date.parse(cached.data.fetchedAt))+LIMITS.cacheMs).toISOString(),nextAdmissionDelayMs:0};
    const pending=lanes.pending.get(key);
    if(pending)return {kind:pending.controller.signal.aborted||pending.finished?'busy':'join',expiresAt:null,nextAdmissionDelayMs:pending.controller.signal.aborted||pending.finished?null:0};
    if(lanes.active||lanes.pending.size)return {kind:'busy',expiresAt:null,nextAdmissionDelayMs:null};
    const delay=spacing-(clock-lanes.lastStart);
    return delay>0?{kind:'busy',expiresAt:null,nextAdmissionDelayMs:Math.max(100,delay)}:{kind:'cold',...base};
  }
  async function query(input, /** @type {import('./request-lifetime.mjs').RequestOptions} */ options = {}) {
    checkRequest(options);
    const request = validateRestaurantQuery(input);
    const base = { candidates: [], dataMode: 'reported-places', source, coverage: 'limited', truncated: false,
      fetchedAt: null, osmBaseAt: null, fromCache: false };
    if (!enabled) return { ...base, status: 'disabled' };
    const key = queryKey(request);
    const cached = lanes.cache.get(key);
    if (singleCacheHit(cached,now())) return structuredClone({ ...base, ...cached.data, fromCache: true });
    if (cached) lanes.cache.delete(key);
    if (!lanes.pending.has(key) && (lanes.active || now() - lanes.lastStart < spacing)) return { ...base, status: 'busy', retryAfterMs: Math.max(100, spacing - (now() - lanes.lastStart)) };
    return requests.run(key, options, async lifetime => {
      lifetime.check();
      const day = new Date(now()).toISOString().slice(0, 10);
      if (lanes.day !== day) { lanes.day = day; lanes.requests = 0; lanes.bytes = 0; }
      // Reserve the maximum response before dispatch. Failed/cancelled attempts remain spent.
      if (!local && (lanes.requests >= maxRequests || lanes.bytes + LIMITS.responseBytes > maxBytes)) return { ...base, status: 'budget-exhausted' };
      lanes.active = true; lanes.lastStart = now();
      try {
        // Reserve inside the shared lane before dispatch; no timeout can launch a late unbudgeted fetch.
        if (await lifetime.admit('restaurants', production ? budget : undefined) !== true) return { ...base, status: 'budget-exhausted' };
        lifetime.check();
        lanes.requests++; if (!local) lanes.bytes += LIMITS.responseBytes;
        const localReadAt=local?now():null;
        const result = (await lifetime.timeout(timeout,attempt=>readSource(attempt,[request],false)))[0];
        lifetime.check();
        if(!['ready','no-data'].includes(result.status))return {...base,...result,fetchedAt:null,osmBaseAt:null};
        const fetchedAt = new Date(localReadAt??now()).toISOString();
        if (localReadAt!==null && (now()<localReadAt || now()-localReadAt>=LIMITS.cacheMs)) return {...base,status:'expired'};
        const data = { ...base, ...result, fetchedAt, osmBaseAt: result.osmBaseAt && Date.parse(result.osmBaseAt) <= Date.parse(fetchedAt) ? result.osmBaseAt : null };
        lifetime.check();
        if (lanes.cache.size >= LIMITS.cacheEntries) lanes.cache.delete(lanes.cache.keys().next().value);
        lanes.cache.set(key, { at: now(), data: structuredClone(data) });
        return data;
      } catch (error) { if(error instanceof PlanningLimitError)throw error; lifetime.check(); return { ...base, status: 'unavailable' }; }
    }, { ...base, status: 'busy', retryAfterMs: Math.max(100, spacing - (now() - lanes.lastStart)) }, {onDrain: () => {lanes.active = false;}});
  }
  return /** @type {{query:typeof query,capabilities:typeof capabilities,queryWorkHint?:typeof queryWorkHint,queryMany?:typeof queryMany,queryManyWorkHint?:typeof queryManyWorkHint,clear:()=>void}} */({ query, capabilities, queryWorkHint, queryMany, queryManyWorkHint, clear: () => { lanes.cache.clear(); } });
}
