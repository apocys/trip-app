import {checkRequest} from './request-lifetime.mjs';
import {createGoogleVenues} from './google-venues.mjs';
import {googleVenuePage} from './google-venue-page.mjs';
import http from 'node:http';
import { isIP } from 'node:net';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { planTrip, RequestError, reservationContact } from '../shared/planner.mjs';
import { createFuelProvider, parseFuelSearch } from './fuel.mjs';
import { createChargingProvider } from './charging.mjs';
import { createGeographyProvider, validateGeocodeQuery, validateReverseQuery, validateRouteRequest } from './geography.mjs';
import { createLiveTripServices,approvedHotelImageOrigins } from './live-trip.mjs';
import {createEvVehicleCatalog} from './ev-vehicles.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BODY_LIMIT = 16384;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function fail(res, status, code, message, fields) {
  json(res, status, { error: { code, message, ...(fields?.length ? { fields } : {}) } });
}

function body(req,limit=BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > limit) {
      req.resume(); reject(new RequestError('Request is too large.', [], 'BODY_TOO_LARGE')); return;
    }
    let bytes = 0; const chunks = [];
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > limit) { reject(new RequestError('Request is too large.', [], 'BODY_TOO_LARGE')); chunks.length = 0; }
      else chunks.push(chunk);
    });
    req.on('end', () => {
      if (bytes > limit) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new RequestError('Send a valid JSON request.', [], 'INVALID_JSON')); }
    });
    req.on('aborted', () => reject(new RequestError('The request was interrupted.', [], 'REQUEST_INTERRUPTED')));
    req.on('error', () => reject(new RequestError('The request could not be read.', [], 'REQUEST_INTERRUPTED')));
  });
}

function securityHeaders(res, production, imageOrigins=[]) {
  if (production) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://data.geopf.fr https://static.wixstatic.com https://www.hotel-les-negociants.com https://www.hotel-montpellier-eurociel.fr https://cdn.prod.website-files.com https://totalenergies.com https://www.autogrill.fr https://www.shell.com; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  if(imageOrigins.length)res.setHeader('Content-Security-Policy',res.getHeader('Content-Security-Policy').toString().replace('; connect-src',` ${imageOrigins.join(' ')}; connect-src`));
}

async function loadPlaces(routeId) {
  // This confirmed directory stays separate from the fictional pricing model.
  const directory = JSON.parse(await readFile(path.join(ROOT, 'public', 'data', 'places.json'), 'utf8'));
  const places = Array.isArray(directory) ? directory : [
    ...(directory.overnightProperties ?? []).map(place => ({ type: 'accommodation', ...place })),
    ...(directory.motorwayAreas ?? []),
  ];
  return Array.isArray(places) ? places.filter(place => !place.routeIds || place.routeIds.includes(routeId)) : [];
}

export function createApp({ publicDir = path.join(ROOT, 'public'), fuelProvider = createFuelProvider(), placesProvider = loadPlaces, geographyProvider = /** @type {{geocode:(value:any,options?:any)=>Promise<any>, route:(value:any,options?:any)=>Promise<any>, reverse?:(value:any,options?:any)=>Promise<any>, capabilities?:()=>any}|null} */ (null), chargingProvider = createChargingProvider(), env = process.env, now = () => Date.now(), apiLimit = env.NODE_ENV === 'production' ? 60 : 240, liveServices = /** @type {ReturnType<typeof createLiveTripServices>|null} */ (null),vehicleCatalog=createEvVehicleCatalog({env,now}) } = {}) {
  liveServices ??= createLiveTripServices({env,now,vehicleCatalog});
  geographyProvider ??= createGeographyProvider({env,now,budget:liveServices.budget});
  const clients = new Map();
  const googleVenues=createGoogleVenues({env,now,publicDir});
  const production = env.NODE_ENV === 'production';
  const imageOrigins=approvedHotelImageOrigins(env);
  const publicBudget=async()=>{const state=await liveServices.budget.status();return {enabled:state.enabled,reason:state.reason,providers:Object.fromEntries(Object.entries(state.providers??{}).map(([name,value])=>[name,{enabled:value.enabled}]))};};
  const readiness = async() => {
    const capabilities = geographyProvider.capabilities?.() ?? { geocoding: 'unknown', reverseGeocoding: 'unknown', routing: 'unknown' };
    const budget=await publicBudget();
    const gates = { configuredRouting: capabilities.routing === 'configured', routingBudget: capabilities.routingProvider!=='tomtom'||budget.providers.routing?.enabled===true, addressUsage: capabilities.geocoding === 'enabled' && (!production || env.TRIP_IGN_USAGE_APPROVED === 'true'), visualRights: env.TRIP_VISUAL_RIGHTS_APPROVED === 'true', privacyReview: env.TRIP_PRIVACY_APPROVED === 'true' };
    return { status: Object.values(gates).every(Boolean) ? 'ready' : 'not-ready', deploymentScope: 'road-planner-with-external-navigation', gates, capabilities, fullProductReady: false, remaining: ['hotel-inventory-and-booking', 'toll-and-energy-cost-provider', 'whole-trip-stop-energy-optimizer', 'external-navigation-device-validation', 'native-device-release-validation'], upstreamHealth: 'not-probed' };
  };
  const allowApi = req => {
    const forwarded = req.headers['x-miloroute-client-ip'];
    const key = env.TRIP_TRUST_PROXY === 'true' && typeof forwarded === 'string' && isIP(forwarded) ? forwarded : req.socket.remoteAddress ?? 'unknown'; const time = now();
    for (const [client, value] of clients) if (time - value.at >= 60000) clients.delete(client);
    if (!clients.has(key)) { if (clients.size >= 10000) return false; clients.set(key, { at: time, count: 0 }); }
    const value = clients.get(key); value.count++; return value.count <= apiLimit;
  };
  const server = http.createServer(async (req, res) => {
    securityHeaders(res, production, imageOrigins);
    const lifetime=new AbortController(),options={signal:lifetime.signal};
    const disconnected=()=>{if(!res.writableEnded)lifetime.abort();};
    res.once('close',disconnected);req.once('aborted',disconnected);
    if(res.destroyed||req.aborted)lifetime.abort();
    try {
      checkRequest(options);
      if (!req.url || req.url.length > 2048) return fail(res, 414, 'URL_TOO_LONG', 'The request URL is too long.');
      let rawPath;
      try { rawPath = decodeURIComponent(req.url.split('?')[0]); }
      catch { return fail(res, 400, 'INVALID_PATH', 'The request path is invalid.'); }
      if (rawPath.includes('\\') || rawPath.includes('\0') || rawPath.split('/').some(segment => segment === '..' || segment.startsWith('.'))) {
        return fail(res, 403, 'PATH_NOT_ALLOWED', 'This path is not available.');
      }
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname.startsWith('/api/') && !['/api/health', '/api/readiness'].includes(url.pathname)) {
        const origin = req.headers.origin;
        if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)) return fail(res, 403, 'ORIGIN_NOT_ALLOWED', 'This origin cannot use the API.');
        if (!allowApi(req)) { res.setHeader('Retry-After', '60'); return fail(res, 429, 'RATE_LIMITED', 'Too many requests. Retry shortly.'); }
      }
      if(url.pathname==='/api/google-venues/prepare'){
        if(req.method!=='POST'||url.search)return fail(res,400,'INVALID_VENUE_REQUEST','Use POST without parameters for venue details.');
        const result=await googleVenues.prepare(await body(req,4096),options);checkRequest(options);
        if(result.status!=='ready')return json(res,200,{status:result.status});
        return json(res,200,{status:'ready',frameUrl:`/google-venue.html?token=${result.frameToken}`,venue:result.venue,expiresAt:new Date(result.expiresAt).toISOString()});
      }
      if(url.pathname==='/google-venue.html'){
        if(req.method!=='GET'||[...url.searchParams.keys()].some(key=>!['token','language'].includes(key))||url.searchParams.getAll('token').length!==1||url.searchParams.getAll('language').length>1||!['en','fr'].includes(url.searchParams.get('language')??'en'))return fail(res,400,'INVALID_VENUE_FRAME','This venue view is not available.');
        if(req.headers['sec-fetch-site']==='cross-site')return fail(res,403,'ORIGIN_NOT_ALLOWED','This origin cannot open the venue view.');
        const binding=await googleVenues.consume(url.searchParams.get('token'),options);checkRequest(options);
        if(!binding)return fail(res,410,'VENUE_FRAME_EXPIRED','Reopen the venue details from Miloroute.');
        const page=googleVenuePage(binding,url.searchParams.get('language')??'en');res.setHeader('Content-Security-Policy',page.csp);res.setHeader('X-Frame-Options','SAMEORIGIN');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Length':Buffer.byteLength(page.html)});res.end(page.html);return;
      }
      if (url.pathname === '/api/readiness') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for readiness.');
        const report = await readiness(); return json(res, report.status === 'ready' ? 200 : 503, report);
      }
      if (url.pathname === '/api/health') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for this endpoint.');
        return json(res, 200, { status: 'ok', schemaVersion: 1, planningMode: 'demo', liveFuel: 'optional-reported-price-feed', capabilities: geographyProvider.capabilities?.() ?? {}, productionReady: false, deploymentConfigured: (await readiness()).status === 'ready' });
      }
      if (url.pathname === '/api/providers') {
        if(req.method!=='GET'||url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Use GET without parameters for provider capabilities.');
        return json(res,200,{...liveServices.capabilities(),googleVenues:googleVenues.capabilities(),routing:geographyProvider.capabilities?.(),budget:await publicBudget(),productionReady:false});
      }
      if(url.pathname==='/api/ev/vehicles') {
        if(req.method!=='GET')return fail(res,405,'METHOD_NOT_ALLOWED','Use GET for the vehicle list.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','The vehicle list does not accept parameters.');
        const result=await vehicleCatalog.query(options);checkRequest(options);return json(res,200,result);
      }
      if(url.pathname==='/api/fuel-corridor') {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a road fuel search.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Road fuel searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req),controller=new AbortController(),cancelled=()=>{if(!res.writableEnded)controller.abort();};
        res.once('close',cancelled);if(res.destroyed||req.aborted)controller.abort();
        try{const result=await liveServices.fuelCorridor(input,{queryFuel:(search,fuel,queryOptions)=>fuelProvider.query(search,fuel,queryOptions),signal:controller.signal});if(!controller.signal.aborted)return json(res,200,result);return;}
        finally{res.removeListener('close',cancelled);}
      }
      if(url.pathname==='/api/charging-corridor') {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a road charging search.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Road charging searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req),controller=new AbortController(),cancelled=()=>{if(!res.writableEnded)controller.abort();};
        res.once('close',cancelled);if(res.destroyed||req.aborted)controller.abort();
        try{const result=await liveServices.chargingCorridor(input,{queryCharging:(search,queryOptions)=>chargingProvider.query(search,queryOptions),signal:controller.signal});if(!controller.signal.aborted)return json(res,200,result);return;}
        finally{res.removeListener('close',cancelled);}
      }
      if(['/api/fuel-detours','/api/stay-detours','/api/break-detours','/api/charging-detours'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a road detour comparison.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Detour comparisons do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req),controller=new AbortController();
        const cancelled=()=>{if(!res.writableEnded)controller.abort();};
        res.once('close',cancelled);if(res.destroyed||req.aborted)controller.abort();
        try {
          const result=await (url.pathname==='/api/charging-detours'?liveServices.chargingDetours:url.pathname==='/api/stay-detours'?liveServices.stayDetours:url.pathname==='/api/break-detours'?liveServices.breakDetours:liveServices.fuelDetours)(input,{route:(value,queryOptions)=>geographyProvider.route(value,queryOptions),signal:controller.signal});
          if(!controller.signal.aborted)return json(res,200,result);
          return;
        } finally {res.removeListener('close',cancelled);}
      }
      if(['/api/itinerary-comparison','/api/itinerary-search'].includes(url.pathname)){
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for this comparison.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Comparison requests do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req,url.pathname==='/api/itinerary-search'?262144:65536),controller=new AbortController(),cancelled=()=>{if(!res.writableEnded)controller.abort();};
        res.once('close',cancelled);if(res.destroyed||req.aborted)controller.abort();
        try{const result=await (url.pathname==='/api/itinerary-search'?liveServices.itinerarySearch:liveServices.itineraryComparison)(input,{signal:controller.signal});if(!controller.signal.aborted)return json(res,200,result);return;}
        finally{res.removeListener('close',cancelled);}
      }
      if(url.pathname==='/api/meal-corridor/search'){
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a meal window search.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Meal window searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req),controller=new AbortController(),cancelled=()=>{if(!res.writableEnded)controller.abort();};
        res.once('close',cancelled);if(res.destroyed||req.aborted)controller.abort();
        try{const result=await liveServices.mealCorridor(input,{signal:controller.signal});if(!controller.signal.aborted)return json(res,200,result);return;}
        finally{res.removeListener('close',cancelled);}
      }
      if (['/api/restaurants/search','/api/meal-areas','/api/meal-restaurants/search'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for restaurant discovery.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Restaurant searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const origin=req.headers.origin;
        if(origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)return fail(res,403,'ORIGIN_NOT_ALLOWED','This origin cannot search trip points.');
        const input=await body(req);
        const result=await (url.pathname==='/api/meal-areas'?liveServices.mealAreas:url.pathname==='/api/meal-restaurants/search'?liveServices.mealRestaurantSearch:liveServices.restaurantSearch)(input,options);
        checkRequest(options);return json(res,200,result);
      }
      if (['/api/hotels/search','/api/hotels/detail','/api/trip-estimates','/api/trip-stops','/api/ev/session-estimates','/api/ev/arrival-preview','/api/energy-trip','/api/journey-trip','/api/fuel-purchase-plan'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for this provider request.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Provider requests do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req);
        try {
          const result=url.pathname==='/api/ev/arrival-preview'?liveServices.evArrival(input):url.pathname==='/api/fuel-purchase-plan'?liveServices.fuelPurchasePlan(input):url.pathname==='/api/journey-trip'?liveServices.journeyTrip(input):url.pathname==='/api/energy-trip'?liveServices.energyTrip(input):url.pathname==='/api/trip-estimates'?await liveServices.estimate(input,options):url.pathname==='/api/trip-stops'?liveServices.stops(input):url.pathname==='/api/ev/session-estimates'?await liveServices.evEstimate(input,options):url.pathname==='/api/hotels/detail'?await liveServices.hotelDetail(input,options):await liveServices.hotelSearch(input,options);
          checkRequest(options);return json(res,200,result);
        } catch(error) {
          if(options.signal.aborted)return;
          if(error instanceof RequestError)throw error;
          return fail(res,400,'INVALID_PROVIDER_REQUEST','Check the dates, party, location and estimate inputs.');
        }
      }
      if (url.pathname === '/api/plan') {
        if (req.method !== 'POST') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use POST to plan a journey.');
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return fail(res, 415, 'JSON_REQUIRED', 'Send this request as application/json.');
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return fail(res, 403, 'ORIGIN_NOT_ALLOWED', 'This origin cannot submit a plan.');
        const input = await body(req);
        return json(res, 200, planTrip(input));
      }
      if (url.pathname === '/api/geocode') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET to search for a location.');
        if ([...url.searchParams.keys()].some(key => key !== 'q') || url.searchParams.getAll('q').length !== 1) return fail(res, 400, 'INVALID_QUERY', 'Send one address or place query using q.');
        const query = validateGeocodeQuery(url.searchParams.get('q'));
        const result = await geographyProvider.geocode(query,options);
        checkRequest(options);
        if (result.status === 'busy') res.setHeader('Retry-After', '1');
        return json(res, 200, result);
      }
      if (url.pathname === '/api/reverse') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET to identify a map point.');
        if ([...url.searchParams.keys()].some(key => !['lon', 'lat'].includes(key)) || ['lon', 'lat'].some(key => url.searchParams.getAll(key).length !== 1)) return fail(res, 400, 'INVALID_QUERY', 'Send one longitude and latitude.');
        const coordinates = validateReverseQuery(url.searchParams.get('lon'), url.searchParams.get('lat'));
        const result = await geographyProvider.reverse(coordinates,options);
        checkRequest(options);
        if (result.status === 'busy') res.setHeader('Retry-After', '1');
        return json(res, 200, result);
      }
      if (url.pathname === '/api/route') {
        if (req.method !== 'POST') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use POST to request a route preview.');
        if (url.search) return fail(res, 400, 'INVALID_QUERY', 'Route preview does not accept URL parameters.');
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return fail(res, 415, 'JSON_REQUIRED', 'Send this request as application/json.');
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return fail(res, 403, 'ORIGIN_NOT_ALLOWED', 'This origin cannot submit a route.');
        const input = validateRouteRequest(await body(req));
        liveServices.assertRouteAdmission();
        const result = await geographyProvider.route(input,options);
        checkRequest(options);
        if (result.status === 'busy') res.setHeader('Retry-After', '1');
        return json(res, 200, liveServices.register(result,input));
      }
      if (url.pathname === '/api/charging') {
        if(req.method !== 'GET')return fail(res,405,'METHOD_NOT_ALLOWED','Use GET for charging discovery.');
        if([...url.searchParams.keys()].some(key=>!['lon','lat','radiusKm'].includes(key)) || ['lon','lat'].some(key=>url.searchParams.getAll(key).length!==1) || url.searchParams.getAll('radiusKm').length>1)return fail(res,400,'INVALID_QUERY','Send one longitude, latitude and optional radiusKm.');
        const numeric=value=>typeof value==='string' && /^[+-]?\d{1,3}(?:\.\d{1,12})?$/.test(value);
        const lon=url.searchParams.get('lon'),lat=url.searchParams.get('lat'),radius=url.searchParams.get('radiusKm')??'10';
        if(![lon,lat,radius].every(numeric)||Math.abs(Number(lon))>180||Math.abs(Number(lat))>90||Number(radius)<1||Number(radius)>25)return fail(res,400,'INVALID_QUERY','Use valid coordinates and radiusKm from 1 to 25.');
        liveServices.assertChargingAdmission();
        const result=await chargingProvider.query({coordinates:[Number(lon),Number(lat)],radiusKm:Number(radius)},options);
        checkRequest(options);
        if(result.status==='busy')res.setHeader('Retry-After','1');
        return json(res,200,liveServices.registerCharging(result));
      }
      if (url.pathname === '/api/fuel') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for reported prices.');
        let input;
        try { input = parseFuelSearch(url.searchParams); }
        catch { return fail(res, 400, 'INVALID_QUERY', 'Choose a supported city or one longitude, latitude and optional radiusKm from 1 to 25, with a supported fuel grade.'); }
        liveServices.assertFuelAdmission();
        const result=await fuelProvider.query(input.search,input.fuel,options);checkRequest(options);
        return json(res,200,liveServices.registerFuel(result,input.search));
      }
      if (url.pathname === '/api/places') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for the contact directory.');
        const routeId = url.searchParams.get('routeId') ?? 'paris-barcelona';
        if (!['paris-barcelona', 'paris-nice'].includes(routeId)) return fail(res, 400, 'UNSUPPORTED_CORRIDOR', 'Choose a supported example corridor.', ['routeId']);
        const places = await placesProvider(routeId);
        return json(res, 200, { status: places.length ? 'ready' : 'no-data', routeId,
          disclosure: 'Curated contact directory. No quoted stay prices, bookings, ratings, route reachability, or live availability.',
          places: places.map(place => ({ ...place, nightlyCents: null, availability: 'unknown',
            contact: reservationContact(place), priceStatus: 'unknown', routeReachability: 'unknown' })) });
      }
      if (url.pathname.startsWith('/api/')) return fail(res, 404, 'NOT_FOUND', 'This endpoint is not available.');
      if (!['GET', 'HEAD'].includes(req.method)) return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for this page.');
      const fuelMath=['/shared/fuel-split.mjs','/shared/fuel-purchases.mjs','/shared/road-stops.mjs','/shared/road-sphere.mjs'].includes(url.pathname);
      const root = await realpath(fuelMath?path.resolve(publicDir,'../shared'):publicDir);
      const filename = fuelMath?url.pathname.slice('/shared/'.length):url.pathname === '/' ? 'index.html' : rawPath.slice(1);
      const candidate = path.resolve(root, filename);
      if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) return fail(res, 403, 'PATH_NOT_ALLOWED', 'This path is not available.');
      let resolved;
      try { resolved = await realpath(candidate); }
      catch { return fail(res, 404, 'NOT_FOUND', 'This page is not available.'); }
      if (!resolved.startsWith(`${root}${path.sep}`) || !(await stat(resolved)).isFile()) return fail(res, 403, 'PATH_NOT_ALLOWED', 'This path is not available.');
      const mime = MIME[path.extname(resolved)];
      if (!mime) return fail(res, 404, 'NOT_FOUND', 'This file is not available.');
      const file = await readFile(resolved);
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache', 'Content-Length': file.length });
      res.end(req.method === 'HEAD' ? undefined : file);
    } catch (error) {
      if (res.writableEnded||res.destroyed||options.signal.aborted) return;
      if (error instanceof RequestError) return fail(res, error.code === 'BODY_TOO_LARGE' ? 413 : error.code==='PLANNER_CAPACITY'?429:400, error.code, error.message, error.fields);
      // Do not leak filesystem paths, tokens, provider responses, or stack traces.
      return fail(res, 500, 'REQUEST_FAILED', 'This request could not be completed. Try again.');
    } finally {res.removeListener('close',disconnected);req.removeListener('aborted',disconnected);}
  });
  server.maxHeadersCount = 60;
  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 200;
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return server;
}
