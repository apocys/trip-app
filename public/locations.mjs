import { createRouteMap } from './map.mjs';
import { icon } from './icons.mjs';

/** @typedef {{label:string,coordinates:[number,number],source?:{name:string,url:string}}} Point */
/** Coordinate entry is latitude first for humans; provider APIs use longitude first. */
export function parseCoordinateInput(text) {
  const match=String(text).trim().match(/^([+-]?\d{1,3}(?:\.\d+)?)\s*[,;]\s*([+-]?\d{1,3}(?:\.\d+)?)$/);
  if (!match) return null;
  const latitude=Number(match[1]),longitude=Number(match[2]);
  return Math.abs(latitude)<=90 && Math.abs(longitude)<=180 ? [longitude,latitude] : null;
}
export function validPoint(point) {return Boolean(point && typeof point.label==='string' && point.label.trim() && point.label.length<=240 && Array.isArray(point.coordinates) && point.coordinates.length===2 && point.coordinates.every(Number.isFinite) && Math.abs(point.coordinates[0])<=180 && Math.abs(point.coordinates[1])<=90);}
const escaped=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const https=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password?url.href:null;}catch{return null;}};

export function createPrecisePlanner({t,getLanguage,getPreferences,onBusy,onChange,onFeedback,onReady}) {
  const inputs={origin:document.getElementById('location-origin'),destination:document.getElementById('location-destination')};
  const lists={origin:document.getElementById('origin-matches'),destination:document.getElementById('destination-matches')};
  const notes={origin:document.getElementById('origin-confirmed'),destination:document.getElementById('destination-confirmed')};
  const output=document.getElementById('road-options'),details=document.getElementById('road-details');
  /** @type {{origin:Point|null,destination:Point|null}} */
  const points={origin:null,destination:null};
  const lookups={origin:null,destination:null};
  let generation=0,controller=null,result=null,selectedId='',pickTarget=null,restoredUnverified=false;
  const map=createRouteMap(document.getElementById('road-map'),{getLabel:t,onPointSelected:point=>{
    if(!pickTarget)return;
    setPoint(pickTarget,{label:`${t('mapPin')} · ${point.coordinates[1].toFixed(6)}, ${point.coordinates[0].toFixed(6)}`,coordinates:point.coordinates});
    pickTarget=null;map.setPickTarget(null);renderPickButtons();
  }});
  function invalidate() {generation++;controller?.abort();result=null;selectedId='';restoredUnverified=false;output.innerHTML='';details.innerHTML='';map.setRoutes([],null);onChange(null);}
  function renderPoint(key) {
    const point=points[key];
    notes[key].innerHTML=point?`${icon('check')}<span>${escaped(t('locationConfirmed'))} · ${point.coordinates[1].toFixed(6)}, ${point.coordinates[0].toFixed(6)}</span>`:'';
    notes[key].hidden=!point;
    /** @type {HTMLInputElement} */(inputs[key]).setAttribute('aria-expanded','false');
  }
  function setPoint(key,point) {
    if(!validPoint(point))return;
    lookups[key]?.abort();points[key]=structuredClone(point);/** @type {HTMLInputElement} */(inputs[key]).value=point.label;
    lists[key].replaceChildren();lists[key].hidden=true;invalidate();renderPoint(key);map.setPoints(points.origin,points.destination);onFeedback('');
  }
  function renderPickButtons() {document.querySelectorAll('[data-pick-point]').forEach(button=>button.setAttribute('aria-pressed',String(/** @type {HTMLElement} */(button).dataset.pickPoint===pickTarget)));}
  async function lookup(key) {
    const input=/** @type {HTMLInputElement} */(inputs[key]);
    const coordinates=parseCoordinateInput(input.value);
    if(coordinates){setPoint(key,{label:input.value.trim(),coordinates:/** @type {[number,number]} */(coordinates)});return;}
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
      box.innerHTML=`<p class="match-heading">${escaped(t('chooseLocation'))}</p>`;
      candidates.forEach(candidate=>{
        const button=document.createElement('button');button.type='button';button.className='location-match';
        button.innerHTML=`${icon('pin')}<span>${escaped(candidate.label)}<small>${candidate.coordinates[1].toFixed(5)}, ${candidate.coordinates[0].toFixed(5)} · IGN</small></span>${icon('arrow')}`;
        button.addEventListener('click',()=>setPoint(key,candidate));box.append(button);
      });
    } catch {if(!lookupController.signal.aborted)box.textContent=t('locationUnavailable');}
    finally {if(lookups[key]===lookupController)lookups[key]=null;}
  }
  Object.entries(inputs).forEach(([key,node])=>{
    node.addEventListener('input',()=>{lookups[key]?.abort();points[key]=null;lists[key].hidden=true;renderPoint(key);invalidate();map.setPoints(points.origin,points.destination);onFeedback(t('locationChanged'));});
    node.addEventListener('keydown',event=>{if(/** @type {KeyboardEvent} */(event).key==='Enter'){event.preventDefault();void lookup(key);}});
  });
  document.querySelectorAll('[data-lookup-point]').forEach(button=>button.addEventListener('click',()=>{void lookup(/** @type {HTMLElement} */(button).dataset.lookupPoint);}));
  document.querySelectorAll('[data-pick-point]').forEach(button=>button.addEventListener('click',()=>{pickTarget=pickTarget===/** @type {HTMLElement} */(button).dataset.pickPoint?null:/** @type {HTMLElement} */(button).dataset.pickPoint;map.setPickTarget(pickTarget);renderPickButtons();document.getElementById('road-map').scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}));

  function chosenRoute() {return result?.routes.find(route=>route.id===selectedId)??result?.routes[0]??null;}
  function render() {
    if(!result?.routes?.length)return;
    const preferences=getPreferences();const selected=chosenRoute();
    const recommended=[...result.routes].sort((a,b)=>a.durationSeconds-b.durationSeconds)[0];
    const time=seconds=>{const minutes=Math.round(seconds/60);return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}m`;};
    const number=value=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:1}).format(value);
    output.innerHTML=result.routes.map((route,index)=>`<article class="road-option ${route.id===selectedId?'selected':''}"><button type="button" data-road-id="${escaped(route.id)}" aria-pressed="${route.id===selectedId}"><span class="road-option-name">${icon('route')}${escaped(t('routeOption'))} ${index+1}</span><strong>${time(route.durationSeconds)}</strong><span>${number(route.distanceMeters/1000)} km · ${escaped(t('routeDriving'))}</span><small>${route.id===recommended.id?escaped(t('routeRecommended')):escaped(t('choose'))}</small></button><div class="road-unknown">${icon('lock')}${escaped(t('routeUnknownCosts'))}</div></article>`).join('');
    const days=Math.max(1,Math.ceil(selected.durationSeconds/(Number(preferences.maxDailyDrivingHours)*3600)));
    details.innerHTML=`${restoredUnverified?`<p class="inline-notice saved-road-warning">${escaped(t('savedRoadHistory'))}</p>`:''}<div class="trip-summary"><img data-milo src="/assets/mascot/idle.png" alt="" width="64" height="64"><div><strong>${escaped(t('routeDetails'))}</strong><p>${days} ${escaped(t('routeDays'))} · ${escaped(t('routeDayNote'))}</p></div></div><div class="route-facts"><div>${icon('route')}<span>${escaped(t('routeDistance'))}<strong>${number(selected.distanceMeters/1000)} km</strong></span></div><div>${icon('clock')}<span>${escaped(t('routeDriving'))}<strong>${time(selected.durationSeconds)}</strong></span></div><div>${icon('bed')}<span>${escaped(t('accommodation'))}<strong>${escaped(t('unknown'))}</strong></span></div><div>${icon('fuel')}<span>${escaped(t('tolls'))} / ${escaped(t('energy'))}<strong>${escaped(t('unknown'))}</strong></span></div></div><p class="field-note">${escaped(t('routeUnplanned'))}</p>${result.snappedPoints?.some(point=>point?.distanceMeters>20)?`<p class="field-note">${escaped(t('routeSnapped'))}</p>`:''}<p class="source-link route-source">${escaped(t('providerFresh'))}: ${escaped(result.fetchedAt??t('unknown'))} · <a href="${escaped(https(result.source?.url)??'https://routing.openstreetmap.de/about.html')}" target="_blank" rel="noopener noreferrer">OSRM / OpenStreetMap ↗</a></p>`;
    map.selectRoute(selected.id);onChange(snapshot());
  }
  output.addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-road-id]'):null;if(button instanceof HTMLButtonElement){selectedId=button.dataset.roadId;render();onReady('choice');}});
  async function plan({preferredId=''}={}) {
    for(const key of ['origin','destination']) {
      if(!points[key]){const coordinates=parseCoordinateInput(/** @type {HTMLInputElement} */(inputs[key]).value);if(coordinates)setPoint(key,{label:/** @type {HTMLInputElement} */(inputs[key]).value.trim(),coordinates:/** @type {[number,number]} */(coordinates)});}
    }
    if(!validPoint(points.origin)||!validPoint(points.destination)){onFeedback(t('locationMissing'));return 'failed';}
    controller?.abort();const requestController=new AbortController();controller=requestController;const requestGeneration=++generation;
    onFeedback('');onBusy(true,points.destination.label);
    try {
      const response=await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({origin:{label:points.origin.label,coordinates:points.origin.coordinates},destination:{label:points.destination.label,coordinates:points.destination.coordinates}}),signal:requestController.signal});
      const data=await response.json();
      if(requestGeneration!==generation||requestController.signal.aborted)return 'cancelled';
      if(!response.ok||!['ready','no-route','busy','unavailable','disabled'].includes(data.status))throw new Error('route');
      if(data.status!=='ready'){onFeedback(t(data.status==='no-route'?'routeNoRoute':data.status==='busy'?'locationBusy':data.status==='disabled'?'locationDisabled':'routeUnavailable'));return 'failed';}
      if(!Array.isArray(data.routes)||!data.routes.length||data.routes.length>3||data.routes.some(route=>typeof route.id!=='string'||!Number.isFinite(route.distanceMeters)||!Number.isFinite(route.durationSeconds)||route.geometry?.type!=='LineString'||!Array.isArray(route.geometry.coordinates)||route.geometry.coordinates.length<2||route.geometry.coordinates.length>20000||!route.geometry.coordinates.every(coordinates=>validPoint({label:'route',coordinates}))))throw new Error('route-format');
      result=data;restoredUnverified=false;selectedId=data.routes.some(route=>route.id===preferredId)?preferredId:[...data.routes].sort((a,b)=>a.durationSeconds-b.durationSeconds)[0].id;
      map.setRoutes(data.routes,selectedId);render();if(preferredId&&!data.routes.some(route=>route.id===preferredId))onFeedback(t('routeChangedSinceSave'));onReady('route');return 'success';
    } catch {if(requestGeneration===generation&&!requestController.signal.aborted)onFeedback(t('routeUnavailable'));return requestController.signal.aborted?'cancelled':'failed';}
    finally {if(controller===requestController){controller=null;onBusy(false,'');}}
  }
  function snapshot() {return result&&chosenRoute()?{origin:structuredClone(points.origin),destination:structuredClone(points.destination),result:structuredClone(result),selectedRouteId:selectedId}:null;}
  function restore(draft) {if(!validPoint(draft.origin)||!validPoint(draft.destination))throw new Error('draft');setPoint('origin',draft.origin);setPoint('destination',draft.destination);if(draft.result?.routes?.length){result=structuredClone(draft.result);restoredUnverified=true;selectedId=draft.selectedRouteId;map.setRoutes(result.routes,selectedId);render();}}
  return {plan,render,snapshot,restore,getPoint:key=>points[key]?structuredClone(points[key]):null,setPoint,refresh:()=>{renderPoint('origin');renderPoint('destination');render();map.fit();},cancel:()=>{generation++;controller?.abort();},reset:()=>{for(const key of ['origin','destination']){lookups[key]?.abort();points[key]=null;/** @type {HTMLInputElement} */(inputs[key]).value='';lists[key].hidden=true;renderPoint(key);}invalidate();map.setPoints(null,null);},fit:()=>map.fit()};
}
