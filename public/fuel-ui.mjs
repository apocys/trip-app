import {fuelDiscoveryMarkers} from './discovery-results.mjs';
import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {FUEL_GRADES,FUEL_SOURCE_URL,fuelSearchPoints,fuelSearchUrl,fuelStationPoint,canAddFuelStop} from './fuel-search.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Explicit, cancellable reported-price lookup; no automatic paid routing or cost adoption. */
export function createFuelSearch({container,controls,button,t,getLanguage,getContext,onAddBreak,onFeedback,onResults=items=>{},onData=data=>{},onSearch=()=>{},onShowMap=id=>{}}) {
  let contextKey='',selected='destination',grade='E10',vehicle='',data=null,status='',controller=null,generation=0,searchLabel='';
  const stamp=value=>{const date=new Date(value);return value&&Number.isFinite(date.getTime())?new Intl.DateTimeFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{dateStyle:'short',timeStyle:'short'}).format(date):t('unknown');};
  const context=()=>{const current=getContext();return {...current,points:fuelSearchPoints(current)};};
  function cancel(){generation++;controller?.abort();controller=null;button.disabled=false;}
  function invalidate(message=''){cancel();data=null;status=message;renderResults();}
  function renderResults(){
    const current=context(),markers=data&&!controller?fuelDiscoveryMarkers(data.stations,{grade,sample:current.sample,language:getLanguage(),status:data.status}):[];onResults(markers);onData(data&&!controller&&!current.sample?data:null);button.disabled=Boolean(controller)||current.vehicle==='ev'||(!current.sample&&!current.points.length);
    button.setAttribute('aria-busy',String(Boolean(controller)));
    if(current.vehicle==='ev'){container.innerHTML=`<p class="field-note">${escape(t('fuelNoEv'))}</p>`;return;}
    if(controller){container.innerHTML=`<div class="fuel-search-status" role="status">${icon('fuel')}<span>${escape(t('fuelLoading'))}</span><button type="button" class="text-button" data-fuel-cancel>${escape(t('fuelCancel'))}</button></div>`;return;}
    if(!data){container.innerHTML=status?`<p class="field-note" role="status">${escape(t(status))}</p>`:(!current.sample&&!current.points.length?`<p class="field-note">${escape(t('fuelPickPoint'))}</p>`:'');return;}
    const stations=(Array.isArray(data.stations)?data.stations:[]).slice(0,20).filter(station=>station&&station.fuel===grade),format=new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-IE',{minimumFractionDigits:3,maximumFractionDigits:3});
    container.innerHTML=`<p class="fuel-area-label">${icon('pin')}${escape(current.sample?t('fuelSampleArea'):`${t('fuelAround')} ${searchLabel}`)}</p>${data.status==='stale-cache'?`<p class="inline-notice">${escape(t('fuelStale'))}</p>`:''}<div class="fuel-results">${stations.map((station,index)=>{
      const price=typeof station.pricePerLitre==='number'&&Number.isFinite(station.pricePerLitre)&&station.pricePerLitre>0&&station.pricePerLitre<10?`${format.format(station.pricePerLitre)} €/L`:t('unknown'),point=fuelStationPoint(station);
      return `<article class="fuel-row" data-discovery-card="fuel:${index}"><div class="fuel-station-copy"><h4 tabindex="-1">${icon('fuel')}${escape(humanPlaceLabel(station.address||station.name,t('unknown')))}</h4><p>${escape(humanPlaceLabel(station.city,''))} · ${escape(grade)}</p><p>${escape(t('observed'))}: ${escape(stamp(station.observedAt))}</p>${station.stockStatus==='reported-shortage'?`<p class="service-note">${escape(t('shortage'))}</p>`:''}${['older-than-24h','future-timestamp'].includes(station.freshness)?`<p class="service-note">${escape(t('olderPrice'))}</p>`:''}${!current.sample?`${markers.some(marker=>marker.id===`fuel:${index}`)?`<button type="button" class="secondary-button discovery-show" data-discovery-show="fuel:${index}">${icon('pin')}${escape(t('showOnMap'))}</button>`:''}<button type="button" class="secondary-button fuel-add" data-fuel-add="${index}" ${canAddFuelStop(station,current.stops)?'':'disabled'}>${icon('pin')}${escape(t('fuelAddBreak'))}</button>${!point?`<p class="field-note">${escape(t('fuelNoStationPoint'))}</p>`:''}`:''}</div><span class="fuel-price">${escape(price)}</span></article>`;
    }).join('')}</div>${!stations.length?`<p class="field-note">${escape(t('fuelEmpty'))}</p>`:''}<details class="fuel-source-details"><summary>${escape(t('routeSources'))}</summary><p>${escape(t(current.sample?'fuelSampleArea':'fuelBounded'))}</p>${data.truncated===true?`<p>${escape(t('fuelTruncated'))}</p>`:data.truncated!==false?`<p>${escape(t('fuelCompletenessUnknown'))}</p>`:''}<p>${escape(t('fetched'))}: ${escape(stamp(data.fetchedAt))}</p><a class="source-link" href="${FUEL_SOURCE_URL}" target="_blank" rel="noopener noreferrer">${escape(t('fuelSource'))}${icon('external')}</a></details>`;
  }
  function refreshContext(){
    const current=context(),next=JSON.stringify({points:current.points,vehicle:current.vehicle,sample:current.sample});
    if(vehicle!==current.vehicle){vehicle=current.vehicle;grade=vehicle==='diesel'?'Gazole':'E10';}
    if(next!==contextKey){const hadResults=Boolean(data||controller);contextKey=next;invalidate(hadResults?'fuelPointChanged':'');}
    if(current.sample)selected='sample';else if(!current.points.some(point=>point.id===selected))selected=current.points[0]?.id??'destination';
    controls.innerHTML=`<label for="fuel-location">${escape(t('fuelSearchPoint'))}<select id="fuel-location" ${!current.sample&&!current.points.length?'disabled':''}>${current.sample?`<option value="sample">${escape(t('fuelSampleArea'))}</option>`:current.points.map(item=>`<option value="${escape(item.id)}" ${selected===item.id?'selected':''}>${escape(t(item.id==='origin'?'chargingAtOrigin':item.id==='destination'?'chargingAtDestination':'fuelAround'))} · ${escape(item.point.label)}</option>`).join('')}</select></label><label for="fuel-grade">${escape(t('fuelGrade'))}<select id="fuel-grade" ${vehicle==='ev'?'disabled':''}>${FUEL_GRADES.map(item=>`<option value="${item}" ${grade===item?'selected':''}>${item}</option>`).join('')}</select></label>`;
    button.textContent=t('fuelSearchLabel');renderResults();
  }
  async function search(){
    refreshContext();const current=context(),point=current.points.find(item=>item.id===selected)?.point;
    if(current.vehicle==='ev'||(!current.sample&&!point))return;
    cancel();data=null;status='';onSearch();const active=new AbortController(),version=generation,key=contextKey;controller=active;searchLabel=current.sample?'':point.label;renderResults();
    try{const response=await fetch(fuelSearchUrl(point,grade,{sample:current.sample}),{signal:active.signal});const result=await response.json();if(active.signal.aborted||version!==generation||key!==contextKey)return;if(!response.ok||!['ready','no-data','stale-cache'].includes(result.status))throw new Error('fuel-response');data=result;}
    catch{if(!active.signal.aborted&&version===generation)status='fuelUnavailable';}
    finally{if(controller===active){controller=null;renderResults();}}
  }
  controls.addEventListener('change',event=>{const node=event.target;if(!(node instanceof HTMLSelectElement))return;if(node.id==='fuel-location')selected=node.value;if(node.id==='fuel-grade')grade=node.value;invalidate();});
  container.addEventListener('click',event=>{const target=event.target instanceof Element?event.target.closest('button'):null;if(!(target instanceof HTMLButtonElement))return;if(target.dataset.discoveryShow){onShowMap(target.dataset.discoveryShow);return;}if(target.hasAttribute('data-fuel-cancel')){invalidate();return;}if(target.dataset.fuelAdd!==undefined){const current=context(),station=(data?.stations??[]).slice(0,20).filter(station=>station&&station.fuel===grade)[Number(target.dataset.fuelAdd)];if(current.sample||!station||!canAddFuelStop(station,current.stops))return;const point=fuelStationPoint(station);if(onAddBreak({point,sourceUrl:FUEL_SOURCE_URL})===true)onFeedback(t('fuelAdded'));}});
  button.addEventListener('click',()=>{void search();});window.addEventListener('pagehide',()=>invalidate());refreshContext();
  return {refreshContext,ageMarkers:()=>onResults(data&&!controller?fuelDiscoveryMarkers(data.stations,{grade,sample:context().sample,language:getLanguage(),status:data.status}):[]),cancel:()=>invalidate()};
}
