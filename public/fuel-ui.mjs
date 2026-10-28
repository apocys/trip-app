import {miloScene} from './milo-scenes.mjs';
import {fuelDiscoveryMarkers} from './discovery-results.mjs';
import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {hydrateMilo,setMiloState,releaseMilo} from './motion.mjs';
import {FUEL_GRADES,FUEL_SOURCE_URL,fuelSearchPoints,fuelSearchUrl,fuelStationPoint,canAddFuelStop,fuelCorridorRequest} from './fuel-search.mjs';
import {retainFuelEnergyResults} from './fuel-energy.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Explicit, cancellable reported-price lookup; no automatic paid routing or cost adoption. */
export function createFuelSearch({container,controls,button,t,getLanguage,getContext,onAddBreak,onFeedback,onCompareStation=id=>false,onResults=items=>{},onData=data=>{},onSearch=()=>{},onShowMap=id=>{}}) {
  let contextKey='',selected='destination',grade='E10',vehicle='',data=null,status='',controller=null,generation=0,searchLabel='',expiryTimer=null,evidenceTimer=null,publishedEmpty=false;
  const stamp=value=>{const date=new Date(value);return value&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{dateStyle:'short',timeStyle:'short'}).format(date):t('unknown');};
  const number=value=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:0}).format(value);
  const context=()=>{const current=getContext();return {...current,points:fuelSearchPoints(current),road:!current.sample?fuelCorridorRequest(current.snapshot,grade):null};};
  function cancel(){clearTimeout(evidenceTimer);generation++;controller?.abort();controller=null;button.disabled=false;}
  function invalidate(message=''){cancel();data=null;status=message;renderResults();}
  const rows=()=>data?(Array.isArray(data.stations)?data.stations:[]).slice(0,20).filter(station=>station&&station.fuel===grade):[];
  const eligible=(station,current)=>Boolean(station.freshness==='reported-within-24h'&&station.stockStatus!=='reported-shortage'&&Date.parse(station.observedAt)<=Date.now()&&Date.parse(station.observedAt)+86400000>Date.now()&&Date.parse(station.fetchedAt)<=Date.now()&&Date.parse(station.fetchedAt)+600000>Date.now()&&current.road&&data?.status==='ready'&&data.routeId===current.road.routeId&&/^[A-Za-z0-9_-]{32}$/.test(data.fuelToken??'')&&Date.parse(data.fuelExpiresAt)>Date.now()&&data.eligibleStationIds?.includes(station.id)&&canAddFuelStop(station,current.stops)&&((current.vehicle==='diesel')===(grade==='Gazole'))&&grade!=='GPLc');
  function scheduleEvidenceExpiry(){
    clearTimeout(evidenceTimer);if(data?.searchMode!=='corridor'||!data.fuelToken)return;
    const times=[Date.parse(data.fuelExpiresAt),...(data.stations??[]).filter(station=>data.eligibleStationIds?.includes(station.id)).flatMap(station=>[Date.parse(station.fetchedAt)+600000,Date.parse(station.observedAt)+86400000])].filter(Number.isFinite);
    if(times.length)evidenceTimer=setTimeout(()=>invalidate('fuelReportsExpired'),Math.max(1,Math.min(2147483647,Math.min(...times)-Date.now()+1)));
  }
  function areas(){
    if(!Array.isArray(data?.sampledAreas))return '';
    const labels={ready:'fuelAreaAvailable','no-data':'fuelAreaEmpty',unavailable:'fuelAreaUnavailable','stale-cache':'fuelAreaStale'};
    return `<ul class="fuel-area-coverage">${data.sampledAreas.slice(0,3).map(area=>`<li>${icon('pin')}${escape(t(labels[area.status]??'fuelAreaUnknown'))}${area.truncated===true?` · ${escape(t('fuelTruncated'))}`:''}</li>`).join('')}</ul>`;
  }
  function renderResults(){
    releaseMilo(container);
    const current=context(),markers=data&&!controller?fuelDiscoveryMarkers(data.stations,{grade,sample:current.sample,language:getLanguage(),status:data.status}):[];
    onResults(markers);
    // Keep first withdrawal and every result; repeated absence adds no source data.
    const result=data&&!controller&&!current.sample?data:null;
    if(result!==null||!publishedEmpty){publishedEmpty=result===null;onData(result);}
    button.disabled=Boolean(controller)||current.vehicle==='ev'||(!current.sample&&(selected==='corridor'?!current.road:!current.points.length));
    button.setAttribute('aria-busy',String(Boolean(controller)));
    if(current.vehicle==='ev'){container.innerHTML=`<p class="field-note">${escape(t('fuelNoEv'))}</p>`;return;}
    if(controller){container.innerHTML=`<div class="fuel-search-status" role="status">${miloScene('fuel',40)}<span>${escape(t('fuelLoading'))}</span><button type="button" class="text-button" data-fuel-cancel>${escape(t('fuelCancel'))}</button></div>`;hydrateMilo(container);setMiloState(container.querySelector('[data-milo]'),'think');return;}
    if(!data){container.innerHTML=status?`<p class="field-note" role="status">${escape(t(status))}</p>`:(!current.sample&&selected==='corridor'&&!current.road?`<p class="field-note">${escape(t('fuelRoadMissing'))}</p>`:!current.sample&&!current.points.length?`<p class="field-note">${escape(t('fuelPickPoint'))}</p>`:'');return;}
    const stations=rows(),corridor=data.searchMode==='corridor',format=new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-IE',{minimumFractionDigits:3,maximumFractionDigits:3});
    container.innerHTML=`<p class="fuel-area-label">${icon(corridor?'route':'pin')}${escape(corridor?t('fuelAlongRoad'):current.sample?t('fuelSampleArea'):`${t('fuelAround')} ${searchLabel}`)}</p>${corridor?`<p class="fuel-corridor-note">${icon('route')}${escape(t('fuelCorridorNote'))}</p>`:''}${data.status==='partial'?`<p class="inline-notice">${escape(t('fuelCorridorPartial'))}</p>`:''}${data.status==='stale-cache'?`<p class="inline-notice">${escape(t('fuelStale'))}</p>`:''}<div class="fuel-results">${stations.map((station,index)=>{
      const price=typeof station.pricePerLitre==='number'&&Number.isFinite(station.pricePerLitre)&&station.pricePerLitre>0&&station.pricePerLitre<10?`${format.format(station.pricePerLitre)} €/L`:t('unknown'),point=fuelStationPoint(station);
      const progress=corridor&&Number.isFinite(station.distanceAlongRouteMeters)&&station.distanceAlongRouteMeters>=0?`<span class="fuel-road-progress">${icon('route')}≈ ${number(station.distanceAlongRouteMeters/1000)} ${escape(t('fuelFromStart'))}</span>`:'';
      return `<article class="fuel-row" data-discovery-card="fuel:${index}"><div class="fuel-station-copy"><h4 tabindex="-1">${icon('fuel')}${escape(humanPlaceLabel(station.address||station.name,t('unknown')))}</h4><p>${escape(humanPlaceLabel(station.city,''))} · ${escape(grade)}</p>${progress}<p>${escape(t('observed'))}: ${escape(stamp(station.observedAt))}</p>${station.stockStatus==='reported-shortage'?`<p class="service-note">${escape(t('shortage'))}</p>`:''}${['older-than-24h','future-timestamp'].includes(station.freshness)?`<p class="service-note">${escape(t('olderPrice'))}</p>`:''}${!current.sample?`${markers.some(marker=>marker.id===`fuel:${index}`)?`<button type="button" class="secondary-button discovery-show" data-discovery-show="fuel:${index}">${icon('pin')}${escape(t('showOnMap'))}</button>`:''}${corridor?`<button type="button" class="secondary-button fuel-add" data-fuel-compare="${index}" ${eligible(station,current)?'':'disabled'}>${icon('route')}${escape(t('fuelCompareStation'))}</button>`:`<button type="button" class="secondary-button fuel-add" data-fuel-add="${index}" ${canAddFuelStop(station,current.stops)?'':'disabled'}>${icon('pin')}${escape(t('fuelAddBreak'))}</button>`}${!point?`<p class="field-note">${escape(t('fuelNoStationPoint'))}</p>`:''}`:''}</div><span class="fuel-price">${escape(price)}</span></article>`;
    }).join('')}</div>${!stations.length?`<p class="field-note">${escape(t('fuelEmpty'))}</p>`:''}<details class="fuel-source-details"><summary>${escape(t('routeSources'))}</summary><p>${escape(t(corridor?'fuelCorridorBounded':current.sample?'fuelSampleArea':'fuelBounded'))}</p>${corridor?areas():''}${data.truncated===true?`<p>${escape(t('fuelTruncated'))}</p>`:data.truncated!==false?`<p>${escape(t('fuelCompletenessUnknown'))}</p>`:''}<p>${escape(t('fetched'))}: ${escape(stamp(data.fetchedAt))}</p><a class="source-link" href="${FUEL_SOURCE_URL}" target="_blank" rel="noopener noreferrer">${escape(t('fuelSource'))}${icon('external')}</a></details>`;
  }
  function refreshContext(){
    const current=context(),next=JSON.stringify({points:current.points,vehicle:current.vehicle,sample:current.sample,road:current.road});
    if(vehicle!==current.vehicle){vehicle=current.vehicle;grade=vehicle==='diesel'?'Gazole':'E10';}
    if(next!==contextKey){const hadResults=Boolean(data||controller);contextKey=next;invalidate(status==='fuelRoadExpired'?'fuelRoadExpired':hadResults?'fuelPointChanged':'');}
    if(current.sample)selected='sample';else if(selected!=='corridor'&&!current.points.some(point=>point.id===selected))selected=current.points[0]?.id??'destination';
    clearTimeout(expiryTimer);
    if(current.road){const expiry=Math.min(Date.parse(current.snapshot.result.quoteExpiresAt),Date.parse(current.snapshot.result.fetchedAt)+900000);expiryTimer=setTimeout(()=>{if(selected==='corridor')invalidate('fuelRoadExpired');refreshContext();},Math.max(1,Math.min(2147483647,expiry-Date.now()+1)));}
    controls.innerHTML=`<label for="fuel-location">${escape(t('fuelSearchPoint'))}<select id="fuel-location" ${!current.sample&&!current.points.length&&!current.road?'disabled':''}>${current.sample?`<option value="sample">${escape(t('fuelSampleArea'))}</option>`:`<option value="corridor" ${selected==='corridor'?'selected':''} ${current.road?'':'disabled'}>${escape(t('fuelAlongRoad'))}</option>${current.points.map(item=>`<option value="${escape(item.id)}" ${selected===item.id?'selected':''}>${escape(t(item.id==='origin'?'chargingAtOrigin':item.id==='destination'?'chargingAtDestination':'fuelAround'))} · ${escape(item.point.label)}</option>`).join('')}`}</select></label><label for="fuel-grade">${escape(t('fuelGrade'))}<select id="fuel-grade" ${vehicle==='ev'?'disabled':''}>${FUEL_GRADES.map(item=>`<option value="${item}" ${grade===item?'selected':''}>${item}</option>`).join('')}</select></label>`;
    button.textContent=t('fuelSearchLabel');renderResults();
  }
  async function search(){
    refreshContext();const current=context(),point=current.points.find(item=>item.id===selected)?.point,request=selected==='corridor'?current.road:null;
    if(current.vehicle==='ev'||(!current.sample&&(selected==='corridor'?!request:!point)))return;
    cancel();data=null;status='';onSearch();const active=new AbortController(),version=generation,key=contextKey;controller=active;searchLabel=current.sample||request?'':point.label;renderResults();
    try{
      const response=request?await fetch('/api/fuel-corridor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:active.signal}):await fetch(fuelSearchUrl(point,grade,{sample:current.sample}),{signal:active.signal});
      const result=await response.json();
      if(active.signal.aborted||version!==generation||key!==contextKey)return;
      if(response.status===429&&['PLANNER_CAPACITY','RATE_LIMITED'].includes(result?.error?.code)){status=result.error.code==='PLANNER_CAPACITY'?'planningBusy':'planningRateLimited';return;}
      if(request){const live=fuelCorridorRequest(getContext().snapshot,grade);if(!live){status='fuelRoadExpired';return;}if(JSON.stringify(live)!==JSON.stringify(request)){status='fuelPointChanged';return;}}
      if(!response.ok||!(request?['ready','no-data','partial','stale-cache']:['ready','no-data','stale-cache']).includes(result.status))throw new Error('fuel-response');
      if(request&&(result.searchMode!=='corridor'||result.scope!=='sampled-road-areas'||result.coverageComplete!==false||result.routeId!==request.routeId||result.fuel!==grade||result.sourceUrl!==FUEL_SOURCE_URL||result.reportedPricesOnly!==true||!Array.isArray(result.stations)||result.stations.length>20))throw new Error('corridor-response');
      data=result;scheduleEvidenceExpiry();
    }catch{if(!active.signal.aborted&&version===generation)status='fuelUnavailable';}
    finally{if(controller===active){controller=null;renderResults();}}
  }
  controls.addEventListener('change',event=>{const node=event.target;if(!(node instanceof HTMLSelectElement))return;if(node.id==='fuel-location')selected=node.value;if(node.id==='fuel-grade')grade=node.value;invalidate();});
  container.addEventListener('click',event=>{
    const target=event.target instanceof Element?event.target.closest('button'):null;if(!(target instanceof HTMLButtonElement))return;
    if(target.dataset.discoveryShow){onShowMap(target.dataset.discoveryShow);return;}
    if(target.hasAttribute('data-fuel-cancel')){invalidate();return;}
    const current=context();
    if(target.dataset.fuelCompare!==undefined){const station=rows()[Number(target.dataset.fuelCompare)];if(!current.sample&&station&&eligible(station,current))onCompareStation(station.id);return;}
    if(target.dataset.fuelAdd!==undefined){const station=rows()[Number(target.dataset.fuelAdd)];if(current.sample||data?.searchMode==='corridor'||!station||!canAddFuelStop(station,current.stops))return;const point=fuelStationPoint(station);if(onAddBreak({point,sourceUrl:FUEL_SOURCE_URL})===true)onFeedback(t('fuelAdded'));}
  });
  button.addEventListener('click',()=>{void search();});window.addEventListener('pagehide',()=>{clearTimeout(expiryTimer);invalidate();});refreshContext();
  const compatibleGrade=(kind,value)=>FUEL_GRADES.includes(value)&&value!=='GPLc'&&(kind==='petrol'&&value!=='Gazole'||kind==='diesel'&&value==='Gazole');
  function getProfileDefaults(){return compatibleGrade(getContext().vehicle,grade)?{fuelGrade:grade}:{};}
  function applyProfileDefaults(value){
    if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new TypeError('Invalid fuel defaults.');
    if(!Object.hasOwn(value,'fuelGrade'))return;
    const next=value.fuelGrade;if(!compatibleGrade(getContext().vehicle,next))throw new TypeError('Fuel grade does not match the vehicle.');
    invalidate();refreshContext();grade=next;refreshContext();
  }
  function prepareResultAcceptance(value){
    const current=context();if(controller||current.sample||!current.road||value?.routeId!==current.road.routeId||value?.fuel!==grade||value?.searchMode!=='corridor'||value?.scope!=='sampled-road-areas'||value.coverageComplete!==false||value.sourceUrl!==FUEL_SOURCE_URL||!['ready','partial','stale-cache','no-data'].includes(value.status)||!Array.isArray(value.stations)||value.stations.length>20)return null;
    if(value.fuelToken&&!retainFuelEnergyResults([],value).length)return null;
    const detached=structuredClone(value);return ()=>{refreshContext();cancel();selected='corridor';data=detached;status='';scheduleEvidenceExpiry();refreshContext();};
  }

  return {revokeContext(){cancel();clearTimeout(expiryTimer);data=null;status='';container.textContent='';},getPreparationState:()=>({busy:Boolean(controller),contextKey,selected,grade,revision:generation}),prepareResultAcceptance,getProfileDefaults,applyProfileDefaults,refreshContext,ageMarkers:()=>{if(selected==='corridor'&&data&&!context().road){invalidate('fuelRoadExpired');refreshContext();}else onResults(data&&!controller?fuelDiscoveryMarkers(data.stations,{grade,sample:context().sample,language:getLanguage(),status:data.status}):[]);},cancel:()=>invalidate()};
}
