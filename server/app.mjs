import {checkRequest,PlanningLimitError,createRequestLifetime} from './request-lifetime.mjs';
import {createPlanningOperations} from './planning-operations.mjs';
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
import {createMotorwayAreasProvider} from './motorway-areas.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BODY_LIMIT = 16384;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };

function json(res, status, value) {
  if(res.writableEnded||res.destroyed)return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

function fail(res, status, code, message, fields) {
  json(res, status, { error: { code, message, ...(fields?.length ? { fields } : {}) } });
}

function body(req,limit=BODY_LIMIT,options={}) {
  return new Promise((resolve,reject)=>{
    let bytes=0,settled=false;const chunks=[];
    const cleanup=()=>{req.removeListener('data',data);req.removeListener('end',end);req.removeListener('aborted',interrupted);req.removeListener('error',interrupted);options.signal?.removeEventListener('abort',cancel);};
    const finish=(error,value)=>{if(settled)return;settled=true;cleanup();chunks.length=0;if(error){req.resume();reject(error);}else resolve(value);};
    const cancel=()=>{try{checkRequest(options);}catch(error){finish(error);}};
    const interrupted=()=>finish(new RequestError('The request was interrupted.',[],'REQUEST_INTERRUPTED'));
    const data=chunk=>{bytes+=chunk.length;if(bytes>limit)finish(new RequestError('Request is too large.',[],'BODY_TOO_LARGE'));else chunks.push(chunk);};
    const end=()=>{try{checkRequest(options);finish(null,JSON.parse(Buffer.concat(chunks).toString('utf8')));}catch(error){finish(error instanceof PlanningLimitError?error:new RequestError('Send a valid JSON request.',[],'INVALID_JSON'));}};
    req.on('data',data);req.once('end',end);req.once('aborted',interrupted);req.once('error',interrupted);options.signal?.addEventListener('abort',cancel,{once:true});
    if(Number(req.headers['content-length'])>limit)finish(new RequestError('Request is too large.',[],'BODY_TOO_LARGE'));else if(options.signal?.aborted)cancel();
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

export function createApp({ publicDir = path.join(ROOT, 'public'), fuelProvider = createFuelProvider(), placesProvider = loadPlaces, geographyProvider = /** @type {{geocode:(value:any,options?:any)=>Promise<any>, route:(value:any,options?:any)=>Promise<any>, reverse?:(value:any,options?:any)=>Promise<any>, capabilities?:()=>any}|null} */ (null), chargingProvider = /** @type {ReturnType<typeof createChargingProvider>|null} */ (null), env = process.env, now = () => Date.now(), apiLimit = env.NODE_ENV === 'production' ? 60 : 240, liveServices = /** @type {ReturnType<typeof createLiveTripServices>|null} */ (null),vehicleCatalog=createEvVehicleCatalog({env,now}),httpDeadlineMs=28000,planningDeadlineMs=90000,adminControl=/** @type {any} */(null),onAdminApply=/** @type {((settings:any)=>Promise<void>)|undefined} */(undefined) } = {}) {
  chargingProvider ??= createChargingProvider({dynamicEnabled:env.TRIP_DYNAMIC_CHARGING_ENABLED!=='false'});
  liveServices ??= createLiveTripServices({env,now,vehicleCatalog});
  const motorwayAreas = createMotorwayAreasProvider({env,now,budget:liveServices.budget});
  geographyProvider ??= createGeographyProvider({env,now,budget:liveServices.budget});
  const operations=createPlanningOperations({now,timeoutMs:planningDeadlineMs});
  const planningPaths=new Set(['/api/hotels/search','/api/fuel-corridor','/api/charging-corridor','/api/meal-corridor/search','/api/meal-corridor/batch','/api/meal-corridor/admit','/api/route','/api/fuel-purchase-plan','/api/ev/arrival-preview','/api/ev/session-estimates','/api/itinerary-comparison','/api/planning-reviews/register','/api/planning-reviews/prepare']);
  const principalFor=req=>{const forwarded=req.headers['x-miloroute-client-ip'];return env.TRIP_TRUST_PROXY==='true'&&typeof forwarded==='string'&&isIP(forwarded)?forwarded:req.socket.remoteAddress??'unknown';};
  const clients = new Map();
  const googleVenues=createGoogleVenues({env,now,publicDir});
  const production = env.NODE_ENV === 'production';
  const imageOrigins=approvedHotelImageOrigins(env);
  const budgetProjection=state=>{const fairness=state.fairness?.required!==true||state.fairness.ready===true;return {enabled:state.enabled&&fairness,reason:state.reason,providers:Object.fromEntries(Object.entries(state.providers??{}).map(([name,value])=>[name,{enabled:value.enabled&&fairness}]))};};
  const publicBudget=async()=>budgetProjection(await liveServices.budget.status());
  const metrics={startedAt:now(),apiRequests:0,serverErrors:0,totalResponseMs:0};
  // Both public introspection routes share the actual ledger-read capacity.
  let readinessPending=false;
  const readiness = async(budgetOverride=/** @type {any} */(null)) => {
    const capabilities = geographyProvider.capabilities?.() ?? { geocoding: 'unknown', reverseGeocoding: 'unknown', routing: 'unknown' };
    const budget=budgetOverride??await publicBudget();
    const gates = { configuredRouting: capabilities.routing === 'configured', routingBudget: capabilities.routingProvider!=='tomtom'||budget.providers.routing?.enabled===true, addressUsage: capabilities.geocoding === 'enabled' && (!production || env.TRIP_IGN_USAGE_APPROVED === 'true'), visualRights: env.TRIP_VISUAL_RIGHTS_APPROVED === 'true', privacyReview: env.TRIP_PRIVACY_APPROVED === 'true' };
    return { status: Object.values(gates).every(Boolean) ? 'ready' : 'not-ready', deploymentScope: 'road-planner-with-external-navigation', gates, capabilities, productionReady: false, fullProductReady: false, remaining: ['hotel-inventory-and-booking', 'toll-and-energy-cost-provider', 'whole-trip-stop-energy-optimizer', 'external-navigation-device-validation', 'native-device-release-validation'], upstreamHealth: 'not-probed' };
  };
  const allowApi = req => {
    const key=principalFor(req);const time=now();
    for (const [client, value] of clients) if (time - value.at >= 60000) clients.delete(client);
    if (!clients.has(key)) { if (clients.size >= 10000) return false; clients.set(key, { at: time, count: 0 }); }
    const value = clients.get(key); value.count++; return value.count <= apiLimit;
  };
  const shutdownController=new AbortController(),physical=new Set(),handlers=new Set();
  let closing=false,shutdownPromise;
  const trackDrain=promise=>{const actual=Promise.resolve(promise);physical.add(actual);void actual.then(()=>physical.delete(actual),()=>physical.delete(actual));};
  const server = http.createServer((req,res)=>{
    if(closing){securityHeaders(res,production,imageOrigins);return fail(res,503,'SERVER_SHUTDOWN','Server is shutting down. Retry shortly.');}
    let completed;
    const handler=new Promise(resolve=>{completed=resolve;});handlers.add(handler);
    void handle(req,res).finally(()=>{handlers.delete(handler);completed();});
  });
  async function handle(req,res){
    securityHeaders(res, production, imageOrigins);
    const connection=new AbortController(),lifetime=createRequestLifetime({signal:AbortSignal.any([connection.signal,shutdownController.signal]),timeoutMs:httpDeadlineMs});
    let disconnectedTransport=false,operation=null;
    const options={signal:lifetime.signal,check:lifetime.check,principal:principalFor(req),allowance:undefined,trackDrain};
    const disconnected=()=>{if(!res.writableEnded){disconnectedTransport=true;connection.abort();}};
    const deadlineResponse=()=>{if(!disconnectedTransport&&options.signal.reason instanceof PlanningLimitError)fail(res,options.signal.reason.status,options.signal.reason.code,options.signal.reason.message);};
    const cleanup=()=>{lifetime.dispose();res.removeListener('close',disconnected);req.removeListener('aborted',disconnected);options.signal.removeEventListener('abort',deadlineResponse);};
    const observe=result=>{checkRequest(options);operation?.observe(result);return result;};
    const bind=(pathname,input)=>{checkRequest(options);if(operation)liveServices.assertPlanningRequest(operation,pathname,input);return input;};
    res.once('close',disconnected);req.once('aborted',disconnected);res.once('finish',cleanup);res.once('close',cleanup);
    options.signal.addEventListener('abort',deadlineResponse,{once:true});if(res.destroyed||req.aborted)disconnected();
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
      if(url.pathname==='/api/admin'||url.pathname.startsWith('/api/admin/')){
        if(!adminControl)return fail(res,404,'NOT_FOUND','This endpoint is not available.');
        const handled=await adminControl.handle(req,res,{
          readBody:(limit=BODY_LIMIT)=>body(req,limit,options),
          json:(status,value)=>json(res,status,value),
          fail:(status,code,message)=>fail(res,status,code,message),
          snapshot:async()=>{
            const budget=await liveServices.budget.status();
            const googleAdmissions=await googleVenues.adminStatus(options);
            checkRequest(options);
            return {readiness:await readiness(budgetProjection(budget)),budget,googleAdmissions,
              capabilities:{...liveServices.capabilities(),motorwayAreas:motorwayAreas.capabilities(),googleVenues:googleVenues.capabilities(),routing:geographyProvider.capabilities?.()},
              metrics:{uptimeSeconds:Math.max(0,Math.floor((now()-metrics.startedAt)/1000)),apiRequests:metrics.apiRequests,serverErrors:metrics.serverErrors,meanResponseMs:metrics.apiRequests?Math.round(metrics.totalResponseMs/metrics.apiRequests*100)/100:null}};
          },onApply:onAdminApply
        });
        if(!handled)return fail(res,404,'NOT_FOUND','This endpoint is not available.');
        return;
      }
      const adminAssets=new Map([['/admin','admin.html'],['/admin/','admin.html'],['/admin.html','admin.html'],['/admin.mjs','admin.mjs'],['/admin.css','admin.css']]);
      if(adminAssets.has(rawPath)){
        if(!adminControl||url.search)return fail(res,404,'NOT_FOUND','This page is not available.');
        if(!['GET','HEAD'].includes(req.method))return fail(res,405,'METHOD_NOT_ALLOWED','Use GET for this page.');
        const filename=adminAssets.get(rawPath),root=await realpath(publicDir),resolved=await realpath(path.join(root,filename));
        if(!resolved.startsWith(root+path.sep))return fail(res,403,'PATH_NOT_ALLOWED','This path is not available.');
        const file=await readFile(resolved);checkRequest(options);
        res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Robots-Tag','noindex, nofollow');
        res.writeHead(200,{'Content-Type':MIME[path.extname(filename)],'Cache-Control':'no-store','Content-Length':file.length});res.end(req.method==='HEAD'?undefined:file);return;
      }
      if(url.pathname.startsWith('/api/')&&!['/api/health','/api/providers','/api/readiness'].includes(url.pathname)){
        const started=performance.now();res.once('finish',()=>{metrics.apiRequests++;metrics.totalResponseMs+=Math.max(0,performance.now()-started);if(res.statusCode>=500)metrics.serverErrors++;});
      }
      if (url.pathname.startsWith('/api/') && url.pathname!=='/api/health') {
        const origin = req.headers.origin;
        if (req.headers['sec-fetch-site'] === 'cross-site' || (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)) return fail(res, 403, 'ORIGIN_NOT_ALLOWED', 'This origin cannot use the API.');
        const ownedRetirement=url.pathname==='/api/planning-operations/retire'&&req.method==='POST'&&!url.search&&operations.admitRetirement(req.headers['x-miloroute-planning-operation'],options.principal);
        if (!ownedRetirement&&!allowApi(req)) { res.setHeader('Retry-After', '60'); return fail(res, 429, 'RATE_LIMITED', 'Too many requests. Retry shortly.'); }
      }
      const operationToken=req.headers['x-miloroute-planning-operation'];
      if(url.pathname==='/api/planning-operations/retire'){
        if(req.method!=='POST'||url.search||typeof operationToken!=='string')throw new PlanningLimitError('PLANNING_OPERATION',400);
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req,128,options);
        if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).length&&(Object.keys(input).length!==2||input.version!==2||typeof input.preview!=='string'||!/^[A-Za-z0-9_-]{32}$/.test(input.preview)))throw new PlanningLimitError('PLANNING_OPERATION',400);
        operations.retire(operationToken,options.principal,input);res.writeHead(204,{'Cache-Control':'no-store'});res.end();return;
      }
      if(operationToken!==undefined){
        if(!planningPaths.has(url.pathname)||typeof operationToken!=='string')throw new PlanningLimitError('PLANNING_OPERATION',400);
        operation=operations.acquire(operationToken,options.principal);options.allowance=operation;
        options.signal.removeEventListener('abort',deadlineResponse);options.signal=AbortSignal.any([lifetime.signal,operation.signal]);
        options.signal.addEventListener('abort',deadlineResponse,{once:true});res.setHeader('X-Miloroute-Planning-Operation',operationToken);checkRequest(options);
      }
      if(['/api/planning-reviews/register','/api/planning-reviews/choice','/api/planning-reviews/prepare','/api/planning-reviews/use','/api/planning-reviews/discard','/api/planning-reviews/reconcile'].includes(url.pathname)){
        if(req.method!=='POST'||url.search||!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))throw new PlanningLimitError('PLANNING_OPERATION',400);
        const input=await body(req,65536,options);let result;
        if(url.pathname==='/api/planning-reviews/register'){if(!operation)throw new PlanningLimitError('PLANNING_OPERATION',410);result=operations.registerReview(operationToken,options.principal,input,liveServices.reviewHotel,candidate=>liveServices.reviewCandidate(operation,candidate));}
        else if(url.pathname==='/api/planning-reviews/prepare'){if(!operation)throw new PlanningLimitError('PLANNING_OPERATION',410);result=operations.prepareChoice(operationToken,options.principal,input,liveServices.reviewHotel,(candidate,authority)=>liveServices.reviewCandidate(authority,candidate));}
        else if(url.pathname==='/api/planning-reviews/choice')result=operations.beginChoice(input,options.principal,liveServices.reviewHotel);
        else if(url.pathname==='/api/planning-reviews/reconcile')result=operations.reconcileChoice(input,options.principal,liveServices.reviewHotel);
        else if(url.pathname==='/api/planning-reviews/discard')result=operations.discardChoice(input,options.principal);else result=operations.useChoice(input,options.principal,liveServices.reviewHotel,(candidate,authority)=>liveServices.reviewCandidate(authority,candidate));
        checkRequest(options);return json(res,200,result);
      }
      if(url.pathname==='/api/planning-operations'){
        if(req.method!=='POST'||url.search)return fail(res,400,'PLANNING_OPERATION','Start a trip search with POST.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req,BODY_LIMIT,options),binding=input?.binding;
        if(!binding||typeof binding!=='object'||!binding.settings||!binding.schedule||!['petrol','diesel','ev'].includes(binding.settings.vehicle?.kind))throw new PlanningLimitError('PLANNING_OPERATION',400);
        const result=operations.begin(input,options.principal,liveServices.planningRoot(input.root));checkRequest(options);res.setHeader('X-Miloroute-Planning-Operation',result.token);return json(res,200,result);
      }
      if(url.pathname==='/api/google-venues/prepare'){
        if(req.method!=='POST'||url.search)return fail(res,400,'INVALID_VENUE_REQUEST','Use POST without parameters for venue details.');
        const result=await googleVenues.prepare(await body(req,4096,options),options);checkRequest(options);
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
        if(readinessPending){res.setHeader('Retry-After','1');return json(res,503,{status:'busy',deploymentScope:'road-planner-with-external-navigation',productionReady:false,fullProductReady:false,upstreamHealth:'not-probed'});}
        // Capacity belongs to the actual ledger read, including after caller cancellation.
        // A fresh request computes fresh gates; no previous Ready result is cached.
        readinessPending=true;
        try{const report=await readiness();checkRequest(options);return json(res,report.status==='ready'?200:503,report);}
        finally{readinessPending=false;}
      }
      if (url.pathname === '/api/health') {
        if (req.method !== 'GET') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use GET for this endpoint.');
        return json(res,200,{status:'ok',schemaVersion:1,scope:'process-liveness',planningMode:'demo',liveFuel:'optional-reported-price-feed',productionReady:false,fullProductReady:false,deploymentConfigured:null,readinessEndpoint:'/api/readiness',upstreamHealth:'not-probed'});
      }
      if (url.pathname === '/api/providers') {
        if(req.method!=='GET'||url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Use GET without parameters for provider capabilities.');
        if(readinessPending){res.setHeader('Retry-After','1');return json(res,503,{status:'busy',productionReady:false,fullProductReady:false,upstreamHealth:'not-probed'});}
        readinessPending=true;
        try{const budget=await publicBudget();checkRequest(options);return json(res,200,{...liveServices.capabilities(),motorwayAreas:motorwayAreas.capabilities(),googleVenues:googleVenues.capabilities(),routing:geographyProvider.capabilities?.(),budget,productionReady:false});}
        finally{readinessPending=false;}
      }
      if(url.pathname==='/api/ev/vehicles') {
        if(req.method!=='GET')return fail(res,405,'METHOD_NOT_ALLOWED','Use GET for the vehicle list.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','The vehicle list does not accept parameters.');
        const result=await vehicleCatalog.query(options);checkRequest(options);return json(res,200,result);
      }
      if(['/api/fuel-corridor','/api/charging-corridor'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a road energy search.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Road searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=bind(url.pathname,await body(req,BODY_LIMIT,options));
        const result=await (url.pathname==='/api/fuel-corridor'?liveServices.fuelCorridor(input,{...options,queryFuel:(search,fuel,queryOptions)=>fuelProvider.query(search,fuel,queryOptions)}):liveServices.chargingCorridor(input,{...options,queryCharging:(search,queryOptions)=>chargingProvider.query(search,queryOptions)}));
        return json(res,200,observe(result));
      }
      if(['/api/fuel-detours','/api/stay-detours','/api/break-detours','/api/charging-detours'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a road detour comparison.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Detour comparisons do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=await body(req,BODY_LIMIT,options);
        const result=await (url.pathname==='/api/charging-detours'?liveServices.chargingDetours:url.pathname==='/api/stay-detours'?liveServices.stayDetours:url.pathname==='/api/break-detours'?liveServices.breakDetours:liveServices.fuelDetours)(input,{...options,route:(value,queryOptions)=>geographyProvider.route(value,queryOptions)});
        checkRequest(options);return json(res,200,result);
      }
      if(['/api/itinerary-comparison','/api/itinerary-search'].includes(url.pathname)){
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for this comparison.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Comparison requests do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=bind(url.pathname,await body(req,url.pathname==='/api/itinerary-search'?262144:65536,options));
        const result=await (url.pathname==='/api/itinerary-search'?liveServices.itinerarySearch:liveServices.itineraryComparison)(input,options);if(url.pathname==='/api/itinerary-comparison'&&operation)operation.recordComparison(input,result);return json(res,200,observe(result));
      }
      if(url.pathname==='/api/meal-corridor/admit'){
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST to check complete meal composition.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Meal admission does not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        if(!operation)throw new PlanningLimitError('PLANNING_OPERATION',400,'Start a current trip search before checking meal composition.');
        const input=bind(url.pathname,await body(req,3*BODY_LIMIT+64,options));
        return json(res,200,observe(liveServices.mealCorridorAdmit(input,options)));
      }
      if(url.pathname==='/api/meal-corridor/batch'){
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for complete dated meal discovery.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Meal discovery does not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        if(!operation)throw new PlanningLimitError('PLANNING_OPERATION',400,'Start a current trip search before complete meal discovery.');
        const input=bind(url.pathname,await body(req,BODY_LIMIT,options));return json(res,200,observe(await liveServices.mealCorridorBatch(input,options)));
      }
      if(url.pathname==='/api/meal-corridor/search'){
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for a meal window search.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Meal window searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=bind(url.pathname,await body(req,BODY_LIMIT,options));return json(res,200,observe(await liveServices.mealCorridor(input,options)));
      }
      if (['/api/restaurants/search','/api/meal-areas','/api/meal-restaurants/search'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for restaurant discovery.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Restaurant searches do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const origin=req.headers.origin;
        if(origin&&origin!==`http://${req.headers.host}`&&origin!==`https://${req.headers.host}`)return fail(res,403,'ORIGIN_NOT_ALLOWED','This origin cannot search trip points.');
        const input=await body(req,BODY_LIMIT,options);
        const result=await (url.pathname==='/api/meal-areas'?liveServices.mealAreas:url.pathname==='/api/meal-restaurants/search'?liveServices.mealRestaurantSearch:liveServices.restaurantSearch)(input,options);
        checkRequest(options);return json(res,200,result);
      }
      if (['/api/hotels/search','/api/hotels/detail','/api/trip-estimates','/api/trip-stops','/api/ev/session-estimates','/api/ev/arrival-preview','/api/ev/backup-preview','/api/ev/backup-comparison','/api/energy-trip','/api/journey-trip','/api/fuel-purchase-plan'].includes(url.pathname)) {
        if(req.method!=='POST')return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for this provider request.');
        if(url.search)return fail(res,400,'INVALID_PROVIDER_REQUEST','Provider requests do not accept URL parameters.');
        if(!/^application\/json(?:;|$)/i.test(req.headers['content-type']??''))return fail(res,415,'JSON_REQUIRED','Send this request as application/json.');
        const input=bind(url.pathname,await body(req,BODY_LIMIT,options));
        try {
          const result=url.pathname==='/api/ev/backup-comparison'?await liveServices.evBackupComparison(input):url.pathname==='/api/ev/backup-preview'?liveServices.evBackup(input):url.pathname==='/api/ev/arrival-preview'?liveServices.evArrival(input):url.pathname==='/api/fuel-purchase-plan'?liveServices.fuelPurchasePlan(input):url.pathname==='/api/journey-trip'?liveServices.journeyTrip(input):url.pathname==='/api/energy-trip'?liveServices.energyTrip(input):url.pathname==='/api/trip-estimates'?await liveServices.estimate(input,options):url.pathname==='/api/trip-stops'?liveServices.stops(input):url.pathname==='/api/ev/session-estimates'?await liveServices.evEstimate(input,options):url.pathname==='/api/hotels/detail'?await liveServices.hotelDetail(input,options):await liveServices.hotelSearch(input,options);
          operation?.recordEnergy(url.pathname,input,result);return json(res,200,observe(result));
        } catch(error) {
          if(error instanceof PlanningLimitError||error instanceof RequestError)throw error;
          checkRequest(options);
          return fail(res,400,'INVALID_PROVIDER_REQUEST','Check the dates, party, location and estimate inputs.');
        }
      }
      if (url.pathname === '/api/plan') {
        if (req.method !== 'POST') return fail(res, 405, 'METHOD_NOT_ALLOWED', 'Use POST to plan a journey.');
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return fail(res, 415, 'JSON_REQUIRED', 'Send this request as application/json.');
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return fail(res, 403, 'ORIGIN_NOT_ALLOWED', 'This origin cannot submit a plan.');
        const input = await body(req,BODY_LIMIT,options);
        return json(res, 200, planTrip(input));
      }
      if (url.pathname === '/api/motorway-areas') {
        if (req.method !== 'POST') return fail(res,405,'METHOD_NOT_ALLOWED','Use POST for motorway area discovery.');
        if (url.search) return fail(res,400,'INVALID_QUERY','Area discovery does not accept URL parameters.');
        if (!/^application\/json(?:;|$)/i.test(req.headers['content-type'] ?? '')) return fail(res,415,'JSON_REQUIRED','Send JSON.');
        const origin=req.headers.origin;
        if(origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`) return fail(res,403,'ORIGIN_NOT_ALLOWED','This origin cannot search areas.');
        const result=await motorwayAreas.query(await body(req,BODY_LIMIT,options),options);
        checkRequest(options);
        return json(res,200,result);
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
        const input = bind(url.pathname,validateRouteRequest(await body(req,BODY_LIMIT,options)));
        liveServices.assertRouteAdmission();
        const result = await geographyProvider.route(input,options);
        checkRequest(options);
        if (result.status === 'busy') res.setHeader('Retry-After', '1');
        if(operation&&result.status==='ready')operation.preflightRoad();
        const registered=liveServices.register(result,input,operation?.sourceExpiresAt??Infinity);if(operation&&registered.status==='ready')operation.registerRoad(registered,input);return json(res,200,registered);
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
      const fuelMath=['/shared/fuel-split.mjs','/shared/fuel-purchases.mjs','/shared/road-stops.mjs','/shared/road-sphere.mjs','/shared/stay-dining.mjs'].includes(url.pathname);
      const root = await realpath(fuelMath?path.resolve(publicDir,'../shared'):publicDir);
      const filename = fuelMath?url.pathname.slice('/shared/'.length):url.pathname === '/' ? 'index.html' : rawPath.slice(1);
      const candidate = path.resolve(root, filename);
      if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) return fail(res, 403, 'PATH_NOT_ALLOWED', 'This path is not available.');
      let resolved;
      try { resolved = await realpath(candidate); }
      catch { return fail(res, 404, 'NOT_FOUND', 'This page is not available.'); }
      if (!resolved.startsWith(`${root}${path.sep}`) || !(await stat(resolved)).isFile()) return fail(res, 403, 'PATH_NOT_ALLOWED', 'This path is not available.');
      // Encoded, case-insensitive and symlink aliases cannot bypass the admin route.
      if(['admin.html','admin.mjs','admin.css'].includes(path.basename(resolved).toLowerCase()))return fail(res,404,'NOT_FOUND','This page is not available.');
      const mime = MIME[path.extname(resolved)];
      if (!mime) return fail(res, 404, 'NOT_FOUND', 'This file is not available.');
      const file = await readFile(resolved);
      checkRequest(options);
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache', 'Content-Length': file.length });
      res.end(req.method === 'HEAD' ? undefined : file);
    } catch (error) {
      if (res.writableEnded||res.destroyed||disconnectedTransport) return;
      if(error instanceof PlanningLimitError)return fail(res,error.status,error.code,error.message);
      if(options.signal.aborted)return;
      if (error instanceof RequestError) return fail(res, error.code === 'BODY_TOO_LARGE' ? 413 : error.code==='PLANNER_CAPACITY'?429:400, error.code, error.message, error.fields);
      // Do not leak filesystem paths, tokens, provider responses, or stack traces.
      return fail(res, 500, 'REQUEST_FAILED', 'This request could not be completed. Try again.');
    } finally {cleanup();}
  }
  server.once('close',()=>{if(!closing)operations.dispose();});
  // Explicit shutdown owns cancellation and physical work after HTTP disconnect.
  // Ordinary server.close keeps its existing graceful HTTP semantics.
  function shutdown(){
    if(shutdownPromise)return shutdownPromise;
    closing=true;
    shutdownController.abort(new PlanningLimitError('PLANNING_OPERATION',503,'Server is shutting down. Retry shortly.'));
    const operationDrain=operations.close();
    const budgetDrain=/** @type {{close?:()=>Promise<void>}} */(liveServices.budget).close?.();
    const httpClosed=new Promise((resolve,reject)=>server.close(error=>error&&/** @type {NodeJS.ErrnoException} */(error).code!=='ERR_SERVER_NOT_RUNNING'?reject(error):resolve(undefined)));
    server.closeIdleConnections();
    const completion=Promise.allSettled([httpClosed,operationDrain,budgetDrain,googleVenues.close()]);
    shutdownPromise=(async()=>{
      const results=await completion;
      while(handlers.size)await Promise.allSettled([...handlers]);
      while(physical.size)await Promise.allSettled([...physical]);
      const failure=results.find(result=>result.status==='rejected');if(failure?.status==='rejected')throw failure.reason;
    })();
    return shutdownPromise;
  }
  server.maxHeadersCount = 60;
  server.keepAliveTimeout = 5000;
  server.maxRequestsPerSocket = 200;
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  return Object.assign(server,{shutdown});
}
