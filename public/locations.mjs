import { createRouteMap, humanPlaceLabel } from './map.mjs';
import { icon } from './icons.mjs';
import {plannerResponseError} from './planner-response.mjs';
import {normalizeTripStops,tripWaypointPoints,tripStopsFingerprint} from './trip-stops.mjs';
import {locationHistoryForStorage} from './location-history.mjs';

/** @typedef {{label:string,coordinates:[number,number],source?:{name:string,url:string},locationHistory?:import('./location-history.mjs').LocationHistory}} Point */
/** Coordinate entry is latitude first for humans; provider APIs use longitude first. */
export function parseCoordinateInput(text) {
  const match=String(text).trim().match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*[,;]\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const latitude=Number(match[1]),longitude=Number(match[2]);
  return Math.abs(latitude)<=90 && Math.abs(longitude)<=180 ? [longitude,latitude] : null;
}
export function validPoint(point) {return Boolean(point && typeof point.label==='string' && point.label.trim() && point.label.length<=240 && Array.isArray(point.coordinates) && point.coordinates.length===2 && point.coordinates.every(Number.isFinite) && Math.abs(point.coordinates[0])<=180 && Math.abs(point.coordinates[1])<=90);}
/** Map selection binds to a stable stop identity; road requests still contain points only. */
export function plannedStopMapPoints(stops) {
  return normalizeTripStops(stops).map(stop=>({...stop.point,stopId:stop.id}));
}
/** UI freshness only; the server still validates every opaque road ticket. */
export function freshMemoryRoad(draft,stops,{now=Date.now()}={}) {
  try {
    const result=draft?.result,fetched=Date.parse(result?.fetchedAt??''),expiry=Date.parse(result?.quoteExpiresAt??'');
    const point=value=>({label:value.label,coordinates:value.coordinates});
    return draft.historical===false&&validPoint(draft.origin)&&validPoint(draft.destination)&&result?.status==='ready'&&result.dataMode==='provider-reference'&&['reference','configured'].includes(result.providerMode)&&/^[A-Za-z0-9_-]{32}$/.test(result.quoteToken??'')&&Number.isFinite(fetched)&&fetched<=now&&now<Math.min(expiry,fetched+900000)&&result.routes?.some(route=>route.id===draft.selectedRouteId)&&JSON.stringify(point(draft.origin))===JSON.stringify(point(result.origin))&&JSON.stringify(point(draft.destination))===JSON.stringify(point(result.destination))&&JSON.stringify(normalizeTripStops(draft.stops))===JSON.stringify(normalizeTripStops(stops))&&JSON.stringify(tripWaypointPoints(stops))===JSON.stringify(result.waypoints??[]);
  } catch {return false;}
}
const escaped=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}};

export function createPrecisePlanner({t,getLanguage,getPreferences,onBusy,onChange,onFeedback,onReady,getStops=()=>[],onDrivingFollowChanged=value=>{},onDiscoverySelected=id=>{},onStopSelected=id=>{},onPointConfirmed=()=>{},onRouteRecovery=reason=>{}}) {
  const inputs={origin:document.getElementById('location-origin'),destination:document.getElementById('location-destination')};
  const lists={origin:document.getElementById('origin-matches'),destination:document.getElementById('destination-matches')};
  const notes={origin:document.getElementById('origin-confirmed'),destination:document.getElementById('destination-confirmed')};
  const output=document.getElementById('road-options'),details=document.getElementById('road-details');
  /** @type {{origin:Point|null,destination:Point|null}} */
  const points={origin:null,destination:null};
  const lookups={origin:null,destination:null};
  const editing=new Set();
  let generation=0,controller=null,result=null,selectedId='',pickTarget=null,restoredUnverified=false,retryUntil=0,retryTimer=null;
  let snapshotBatch=false,snapshotMemo=null;
  const map=createRouteMap(document.getElementById('road-map'),{getLabel:t,onDrivingFollowChanged,onDiscoverySelected,onStopSelected,onPointSelected:point=>{
    if(!pickTarget)return;
    const key=pickTarget;
    setPoint(key,{label:t('mapPin'),coordinates:/** @type {[number,number]} */(point.coordinates)});
    void resolvePinAddress(key,point.coordinates);
  }});
  function stopPicking() {pickTarget=null;map.setPickTarget(null);renderPickButtons();}
  async function resolvePinAddress(key,coordinates) {
    const reverseController=new AbortController();lookups[key]=reverseController;
    try {
      const response=await fetch(`/api/reverse?lon=${encodeURIComponent(coordinates[0].toFixed(8))}&lat=${encodeURIComponent(coordinates[1].toFixed(8))}`,{signal:reverseController.signal});
      const data=await response.json();
      if(!response.ok||data.status!=='ready'||reverseController.signal.aborted||lookups[key]!==reverseController||!points[key]||!points[key].coordinates.every((value,index)=>value===coordinates[index]))return;
      const candidate=(data.candidates??[]).find(validPoint);
      if(!candidate)return;
      // The reported address describes the area. Never replace the selected pin
      // with the geocoder's nearby entrance or silently change an existing road.
      points[key].label=`${t('mapPin')} · ${humanPlaceLabel(candidate.label,t('mapPin'))}`.slice(0,240);
      if(candidate.source)points[key].source=structuredClone(candidate.source);
      inputs[key].value=points[key].label;renderPoint(key);
      map.setPoints(points.origin,points.destination);
      if(result)onChange(snapshot());
    } catch { /* The original pin remains usable when the provider is unavailable. */ }
    finally {if(lookups[key]===reverseController)lookups[key]=null;}
  }
  function invalidate() {onRouteRecovery(null);generation++;controller?.abort();result=null;snapshotMemo=null;selectedId='';restoredUnverified=false;output.innerHTML='';details.innerHTML='';map.setRoutes([],null);onChange(null);}
  function renderPoint(key) {
    const point=points[key];
    const history=point&&Object.hasOwn(point,'locationHistory')?locationHistoryForStorage(point):null;
    const historyText=history?t(history.kind==='device-location'?history.approximate?'locationHistoryApproximate':'locationHistoryGps':'locationHistoryUnknown'):'';
    const measure=history?.kind==='device-location'?` · <span class="location-history-measure">±${new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:0}).format(Math.ceil(history.accuracyMeters))} m</span>`:'';
    notes[key].innerHTML=history?`<span class="location-history-cue" data-location-history="${escaped(history.kind)}" title="${escaped(t('locationHistoryHelp'))}">${icon('info')}<span>${escaped(historyText)}${measure}</span></span><button type="button" class="location-history-correct" data-location-correct="${key}" aria-label="${escaped(t('locationHistoryCorrect'))} · ${escaped(t(key==='origin'?'preciseOrigin':'preciseDestination'))}" title="${escaped(t('locationHistoryHelp'))}">${icon('pin')}<span>${escaped(t('locationHistoryCorrect'))}</span></button>`:point?`${icon('check')}<span>${escaped(humanPlaceLabel(point.label,t('mapPin')))}</span>`:'';
    notes[key].querySelector('[data-location-correct]')?.addEventListener('click',()=>{const input=/** @type {HTMLInputElement} */(inputs[key]);input.focus({preventScroll:true});input.select();});
    notes[key].hidden=!point;
    /** @type {HTMLInputElement} */(inputs[key]).setAttribute('aria-expanded','false');
  }
  function setPoint(key,point,acknowledge=true) {
    if(!(key in points)||!validPoint(point))return;
    editing.delete(key);
    lookups[key]?.abort();points[key]=structuredClone(point);points[key].label=humanPlaceLabel(point.label,t('mapPin'));/** @type {HTMLInputElement} */(inputs[key]).value=points[key].label;stopPicking();
    lists[key].replaceChildren();lists[key].hidden=true;invalidate();renderPoint(key);map.setPoints(points.origin,points.destination);onFeedback('');if(acknowledge)onPointConfirmed();
  }
  function renderPickButtons() {document.body.dataset.picking=String(Boolean(pickTarget));document.querySelectorAll('[data-pick-point]').forEach(button=>button.setAttribute('aria-pressed',String(/** @type {HTMLElement} */(button).dataset.pickPoint===pickTarget)));}
  async function lookup(key) {
    const input=/** @type {HTMLInputElement} */(inputs[key]);
    // Coordinates are an internal representation; the input only accepts places.
    if(parseCoordinateInput(input.value)){onFeedback(t('locationMissing'));input.focus();return;}
    const query=input.value.trim();
    if(query.length<3||query.length>200){onFeedback(t('locationMissing'));input.focus();return;}
    lookups[key]?.abort();const lookupController=new AbortController();lookups[key]=lookupController;
    const box=lists[key];box.hidden=false;box.textContent=t('locationSearching');input.setAttribute('aria-expanded','true');
    try {
      const response=await fetch(`/api/geocode?q=${encodeURIComponent(query)}`,{signal:lookupController.signal});
      const data=await response.json();
      if(lookupController.signal.aborted||input.value.trim()!==query)return;
      if(!response.ok||!['ready','no-results','busy','disabled','unavailable'].includes(data.status))throw new Error('lookup');
      if(data.status!=='ready'){box.textContent=t(data.status==='busy'?'locationBusy':data.status==='disabled'?'locationDisabled':data.status==='no-results'?'locationNotFound':'locationUnavailable');return;}
      const candidates=(data.candidates??[]).filter(validPoint).slice(0,5);
      if(!candidates.length){box.textContent=t('locationNotFound');return;}
      const source=candidates[0].source,sourceUrl=https(source?.url);
      const sharedSource=sourceUrl&&source?.name&&candidates.every(candidate=>candidate.source?.name===source.name&&candidate.source?.url===source.url);
      box.innerHTML=`<p class="match-heading">${escaped(t('chooseLocation'))}</p>`;
      candidates.forEach(candidate=>{
        const button=document.createElement('button');button.type='button';button.className='location-match';
        const name=typeof candidate.displayName==='string'&&candidate.displayName.trim()?candidate.displayName:candidate.label;
        const context=typeof candidate.context==='string'?humanPlaceLabel(candidate.context,''):'';
        button.innerHTML=`${icon('pin')}<span><strong class="location-match-name">${escaped(humanPlaceLabel(name,t('mapPin')))}</strong>${context?`<small class="location-match-context">${escaped(context)}</small>`:''}${sharedSource?'':`<small>${escaped(candidate.source?.name??'IGN')}</small>`}</span>${icon('arrow')}`;
        button.addEventListener('click',()=>setPoint(key,candidate));box.append(button);
      });
      if(sharedSource){const link=document.createElement('a');link.className='location-match-source';link.href=sourceUrl;link.target='_blank';link.rel='noopener noreferrer';link.innerHTML=`${icon('info')}<span>${escaped(source.name)}</span>${icon('external')}`;box.append(link);}
    } catch {if(!lookupController.signal.aborted)box.textContent=t('locationUnavailable');}
    finally {if(lookups[key]===lookupController)lookups[key]=null;}
  }
  Object.entries(inputs).forEach(([key,node])=>{
    node.addEventListener('input',()=>{
      lookups[key]?.abort();lists[key].hidden=true;node.setAttribute('aria-expanded','false');
      if(editing.has(key)&&!points[key]&&!result&&!pickTarget){generation++;controller?.abort();return;}
      editing.add(key);stopPicking();points[key]=null;renderPoint(key);invalidate();map.setPoints(points.origin,points.destination);onFeedback(t('locationChanged'));
    });
    node.addEventListener('keydown',event=>{if(/** @type {KeyboardEvent} */(event).key==='Enter'){event.preventDefault();void lookup(key);}});
  });
  document.querySelectorAll('[data-lookup-point]').forEach(button=>button.addEventListener('click',()=>{void lookup(/** @type {HTMLElement} */(button).dataset.lookupPoint);}));
  document.querySelectorAll('[data-pick-point]').forEach(button=>button.addEventListener('click',()=>{pickTarget=pickTarget===/** @type {HTMLElement} */(button).dataset.pickPoint?null:/** @type {HTMLElement} */(button).dataset.pickPoint;map.setPickTarget(pickTarget);renderPickButtons();document.getElementById('road-map').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}));
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape'||!pickTarget||event.defaultPrevented)return;
    const alerts=document.getElementById('notifications-panel');
    if(document.querySelector('dialog[open]')||alerts&&!alerts.hidden)return;
    const key=pickTarget;event.preventDefault();stopPicking();
    const button=document.querySelector(`[data-pick-point="${key}"]`);
    const target=button instanceof HTMLElement&&button.getClientRects().length?button:document.querySelector('#road-map .route-map__viewport');
    if(target instanceof HTMLElement)target.focus({preventScroll:true});
  });

  function chosenRoute() {return result?.routes.find(route=>route.id===selectedId)??result?.routes[0]??null;}
  function render({notify=true}={}) {
    if(!result?.routes?.length)return;
    const preferences=getPreferences();const selected=chosenRoute();
    const disclosure=document.querySelector('[data-i18n="routeDisclosure"]');if(disclosure)disclosure.textContent=result.routingProvider==='ign'?t('ignRoadDisclosure'):result.disclosure??t('routeDisclosure');
    const recommended=[...result.routes].sort((a,b)=>a.durationSeconds-b.durationSeconds)[0];
    const time=seconds=>{const minutes=Math.round(seconds/60);return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}m`;};
    const number=value=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:1}).format(value);
    output.innerHTML=result.routes.map((route,index)=>`<article class="road-option ${route.id===selectedId?'selected':''}"><button type="button" data-road-id="${escaped(route.id)}" aria-pressed="${route.id===selectedId}"><span class="road-option-name">${icon('route')}${escaped(t('routeOption'))} ${index+1}</span><strong>${time(route.durationSeconds)}</strong><span>${number(route.distanceMeters/1000)} km · ${escaped(t('routeDriving'))}</span><small>${route.id===recommended.id?escaped(t('routeRecommended')):escaped(t('choose'))}</small></button><div class="road-unknown">${icon('lock')}${escaped(t('routeUnknownCosts'))}</div></article>`).join('');
    const stops=normalizeTripStops(getStops()),stays=stops.filter(stop=>stop.kind==='stay').length,breaks=stops.length-stays;
    const days=stays?stays+1:Math.max(1,Math.ceil(selected.durationSeconds/(Number(preferences.maxDailyDrivingHours)*3600)));
    const daysLabel=stays?(days===1?'routePlannedDrivingDay':'routePlannedDrivingDays'):(days===1?'routeMinimumDrivingDay':'routeMinimumDrivingDays'),daysNote=stays?'routePlannedDaysNote':'routeMinimumDaysNote';
    const stopSummary=stops.length?`${stays} ${t('routeSelectedStays')} · ${breaks} ${t('routeSelectedBreaks')}`:t('routeUnplanned');
    details.innerHTML=`${restoredUnverified?`<p class="inline-notice saved-road-warning">${escaped(t('savedRoadHistory'))}</p>`:''}<div class="trip-summary"><img data-milo src="/assets/mascot/idle.png" alt="" width="64" height="64"><div><strong>${escaped(t('routeDetails'))}</strong><p>${days} ${escaped(t(daysLabel))} · ${escaped(t(daysNote))}</p></div></div><div class="route-facts"><div>${icon('route')}<span>${escaped(t('routeDistance'))}<strong>${number(selected.distanceMeters/1000)} km</strong></span></div><div>${icon('clock')}<span>${escaped(t('routeDriving'))}<strong>${time(selected.durationSeconds)}</strong></span></div><div>${icon('bed')}<span>${escaped(t('accommodation'))}<strong>${escaped(t('unknown'))}</strong></span></div><div>${icon('fuel')}<span>${escaped(t('tolls'))} / ${escaped(t('energy'))}<strong>${escaped(t('unknown'))}</strong></span></div></div><p class="field-note">${escaped(stopSummary)}</p>${result.snappedPoints?.some(point=>point?.distanceMeters>20)?`<p class="field-note">${escaped(t('routeSnapped'))}</p>`:''}<p class="source-link route-source">${escaped(t('providerFresh'))}: ${escaped(result.fetchedAt??t('unknown'))} · <a href="${escaped(https(result.source?.url)??'https://routing.openstreetmap.de/about.html')}" target="_blank" rel="noopener noreferrer">OSRM / OpenStreetMap ↗</a></p>`;
    const providerLink=details.querySelector('.route-source a');if(providerLink)providerLink.textContent=`${result.source?.name??'Road provider'} ↗`;
    map.selectRoute(selected.id);if(notify)onChange(snapshot());
  }
  output.addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-road-id]'):null;if(button instanceof HTMLButtonElement){selectedId=button.dataset.roadId;render();onReady('choice');}});
  async function plan({preferredId='',recoverAtForm=false}={}) {
    onRouteRecovery(null);
    let recoveryReason=null;
    if(retryUntil>Date.now()){onFeedback(t('planningRateLimited'));return 'failed';}
    if(!validPoint(points.origin)||!validPoint(points.destination)){onFeedback(t('locationMissing'));return 'failed';}
    controller?.abort();const requestController=new AbortController();controller=requestController;const requestGeneration=++generation;
    onFeedback('');onBusy(true,points.destination.label);
    try {
      const stops=normalizeTripStops(getStops());
      const waypoints=tripWaypointPoints(stops);
      const response=await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({origin:{label:points.origin.label,coordinates:points.origin.coordinates},destination:{label:points.destination.label,coordinates:points.destination.coordinates},...(waypoints.length?{waypoints}:{})}),signal:requestController.signal});
      const data=await response.json();
      if(requestGeneration!==generation||requestController.signal.aborted)return 'cancelled';
      if(response.status===429&&['PLANNER_CAPACITY','RATE_LIMITED'].includes(data?.error?.code)){const error=plannerResponseError(response,data);onFeedback(t(error.code==='PLANNER_CAPACITY'?'planningBusy':'planningRateLimited'));if(error.code==='RATE_LIMITED'){retryUntil=Date.now()+error.retryAfterSeconds*1000;clearTimeout(retryTimer);retryTimer=setTimeout(()=>{retryTimer=null;if(!controller){onBusy(false,'');if(generation===requestGeneration)onFeedback(t('planningRetryReady'));}},Math.max(1,retryUntil-Date.now()+1));}return 'failed';}
      if(!response.ok||!['ready','no-route','busy','unavailable','disabled'].includes(data.status))throw new Error('route');
      if(data.status!=='ready'){
        recoveryReason=data.status==='no-route'?'routeNoRoute':data.status==='busy'?'locationBusy':'routeUnavailable';
        if(!recoverAtForm)onFeedback(t(recoveryReason));
        return 'failed';
      }
      if(!Array.isArray(data.routes)||!data.routes.length||data.routes.length>3||data.routes.some(route=>typeof route.id!=='string'||!Number.isFinite(route.distanceMeters)||!Number.isFinite(route.durationSeconds)||route.geometry?.type!=='LineString'||!Array.isArray(route.geometry.coordinates)||route.geometry.coordinates.length<2||route.geometry.coordinates.length>20000||!route.geometry.coordinates.every(coordinates=>validPoint({label:'route',coordinates}))))throw new Error('route-format');
      if(!waypoints.length&&data.waypoints!==undefined&&JSON.stringify(data.waypoints)!=='[]')throw new Error('route-waypoints');
      if(waypoints.length&&(JSON.stringify(data.waypoints)!==JSON.stringify(waypoints)||data.routes.some(route=>!Array.isArray(route.legs)||route.legs.length!==waypoints.length+1||route.legs.some(leg=>!Number.isFinite(leg.distanceMeters)||leg.distanceMeters<0||!Number.isFinite(leg.durationSeconds)||leg.durationSeconds<0))))throw new Error('route-waypoints');
      if(tripStopsFingerprint(stops)!==tripStopsFingerprint(getStops()))return 'cancelled';
      result=data;restoredUnverified=false;selectedId=data.routes.some(route=>route.id===preferredId)?preferredId:[...data.routes].sort((a,b)=>a.durationSeconds-b.durationSeconds)[0].id;
      map.setRoutes(data.routes,selectedId,{source:data.source,dataMode:data.dataMode});render();if(preferredId&&!data.routes.some(route=>route.id===preferredId))onFeedback(t('routeChangedSinceSave'));onReady('route');return 'success';
    } catch {
      recoveryReason='routeUnavailable';
      if(!recoverAtForm&&requestGeneration===generation&&!requestController.signal.aborted)onFeedback(t(recoveryReason));
      return requestController.signal.aborted?'cancelled':'failed';
    } finally {
      if(controller===requestController){
        controller=null;onBusy(false,'');
        if(recoverAtForm&&recoveryReason&&requestGeneration===generation&&!requestController.signal.aborted)onRouteRecovery(recoveryReason);
      }
    }
  }
  function freezeSnapshot(value){if(value&&typeof value==='object'&&!Object.isFrozen(value)){for(const child of Object.values(value))freezeSnapshot(child);Object.freeze(value);}return value;}
  // Only synchronous refreshes share this frozen detached projection. Ordinary
  // callers still copy. Private result data has no in-place writers: replace its
  // object if that changes. This memo never caches expiry or authority decisions.
  function withSnapshotBatch(callback){
    if(snapshotBatch)return callback();
    snapshotBatch=true;try{return callback();}finally{snapshotBatch=false;}
  }
  function snapshot() {
    if(!result||!chosenRoute())return null;
    const stops=normalizeTripStops(getStops()),key=JSON.stringify([generation,selectedId,restoredUnverified,points,stops]);
    if(snapshotBatch&&snapshotMemo?.source===result&&snapshotMemo.key===key)return snapshotMemo.value;
    const value={origin:structuredClone(points.origin),destination:structuredClone(points.destination),result:structuredClone(result),selectedRouteId:selectedId,stops,historical:restoredUnverified};
    if(snapshotBatch)snapshotMemo={source:result,key,value:freezeSnapshot(value)};
    return value;
  }
  function restore(draft,{fromFreshMemory=false}={}) {if(!validPoint(draft.origin)||!validPoint(draft.destination))throw new Error('draft');setPoint('origin',draft.origin,false);setPoint('destination',draft.destination,false);if(draft.result?.routes?.length){result=structuredClone(draft.result);restoredUnverified=!(fromFreshMemory&&freshMemoryRoad(draft,getStops()));selectedId=draft.selectedRouteId;map.setRoutes(result.routes,selectedId,{source:result.source,dataMode:result.dataMode,historical:restoredUnverified});render();}}
  function swap() {
    editing.clear();
    for(const key of ['origin','destination'])lookups[key]?.abort();
    stopPicking();[points.origin,points.destination]=[points.destination,points.origin];
    for(const key of ['origin','destination']){inputs[key].value=points[key]?.label??'';lists[key].replaceChildren();lists[key].hidden=true;renderPoint(key);}
    invalidate();map.setPoints(points.origin,points.destination);onFeedback('');onPointConfirmed();
  }
  return {isRateLimited:()=>retryUntil>Date.now(),focusStop:(id,options={})=>map.focusStop(id,options),clearStopSelection:()=>map.clearStopSelection(),setDiscoveries:(items,options)=>map.setDiscoveries(items,options),focusDiscovery:(id,options={})=>map.focusDiscovery(id,options),setDrivingState:value=>map.setDrivingState(value),focusDriving:()=>map.focusDriving(),setDrivingRoute:(route,context={})=>{map.setRoutes(route?[route]:result?.routes??[],route?.id??selectedId,route?context:{source:result?.source,dataMode:result?.dataMode,historical:restoredUnverified});},refreshStops:({invalidateRoad=true}={})=>{if(invalidateRoad)invalidate();map.setStops(plannedStopMapPoints(getStops()));if(!invalidateRoad)render();},setActive:active=>{if(!active)stopPicking();map.setActive(active);},swap,focusUserLocation:(point,accuracyMeters)=>map.focusUserLocation(point,accuracyMeters),setUserLocation:(point,accuracyMeters)=>map.setUserLocation(point,accuracyMeters),plan,render,snapshot,withSnapshotBatch,restore,getPoint:key=>points[key]?structuredClone(points[key]):null,setPoint,refresh:({fit=true}={})=>{renderPoint('origin');renderPoint('destination');render();map.refreshLabels();if(fit)map.fit();},cancel:()=>{onRouteRecovery(null);generation++;controller?.abort();},reset:()=>{editing.clear();stopPicking();map.setUserLocation(null);for(const key of ['origin','destination']){lookups[key]?.abort();points[key]=null;/** @type {HTMLInputElement} */(inputs[key]).value='';lists[key].hidden=true;renderPoint(key);}invalidate();map.setPoints(null,null);},fit:()=>map.fit()};
}
