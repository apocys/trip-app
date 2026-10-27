import {miloScene} from './milo-scenes.mjs';
import {icon} from './icons.mjs';
import {hydrateMilo,releaseMilo,setMiloState} from './motion.mjs';
import {retainItineraryHotelQuotes} from './itinerary-comparison-ui.mjs';
import {overnightHotelChoices,overnightStaySlots,prepareOvernightAlternatives} from './overnight-alternatives.mjs';
import {overnightAlternativesMessages} from './overnight-alternatives-i18n.mjs';

const clone=value=>structuredClone(value);
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const human=value=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').trim().slice(0,240):'';
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const precise=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;

/** Explicit, atomic preparation only. Comparison and application belong to the itinerary panel. */
export function createOvernightAlternatives({container,getLanguage,getCurrentPlan,getExistingPlans,onPreparedPlans,onFeedback=message=>{},route=null}) {
  let source=null,query=null,hotelRecords=[],selected=new Set(),stopId='',open=true,status='',contextKey='',sourceKey='',controller=null,generation=0,expiryTimer=null,destroyed=false;
  const language=()=>getLanguage()==='fr'?'fr':'en',t=key=>overnightAlternativesMessages[language()][key]??'',online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
  const current=()=>{try{return getCurrentPlan();}catch{return null;}};
  const existing=()=>{try{const value=getExistingPlans();return Array.isArray(value)?value:[];}catch{return [];}};
  const serialized=value=>{try{return JSON.stringify(value);}catch{return '';}};
  const currentKey=()=>serialized(current());
  const choices=()=>{try{return overnightHotelChoices(source,query);}catch{return [];}};
  const slots=()=>{try{return overnightStaySlots(current(),source,query);}catch{return [];}};
  const capacity=()=>Math.max(0,3-existing().length);
  const keyFor=(value,request)=>serialized([value?.quoteToken,request?.checkin,request?.checkout,request?.adults,request?.rooms,request?.children??request?.childAges,request?.guestNationality]);
  function sourceDeadlines(value=source){
    const deadlines=[instant(value?.quoteExpiresAt),instant(value?.fetchedAt)+600000];
    for(const field of ['roadExpiresAt','detailExpiresAt'])if(value?.[field]!==undefined)deadlines.push(instant(value[field]));
    const road=current()?.snapshot?.result;
    if(road)deadlines.push(instant(road.quoteExpiresAt),instant(road.fetchedAt)+900000);
    return deadlines;
  }
  const sourceFresh=()=>source?.status==='ready'&&source.sandbox===false&&source.environment==='production'&&Number.isFinite(instant(source.fetchedAt))&&instant(source.fetchedAt)<=Date.now()&&Math.min(...sourceDeadlines())>Date.now();
  function invalidate(){controller?.abort();controller=null;generation++;}
  function notify(key){status=Object.hasOwn(overnightAlternativesMessages.en,key)?key:'unavailable';onFeedback(t(status));}
  function scheduleExpiry(){
    clearTimeout(expiryTimer);
    const value=current(),expiries=[...sourceDeadlines(),...(source?.hotels??[]).map(row=>instant(row.pointExpiresAt)),...choices().map(row=>row.expiry),instant(value?.sourceExpiry),instant(value?.fuelExpiry),instant(value?.evExpiry),...existing().map(row=>row.expiry)].filter(value=>Number.isFinite(value)&&value>Date.now());
    if(expiries.length)expiryTimer=setTimeout(()=>{if(destroyed)return;render();},Math.min(2147483647,Math.max(1,Math.min(...expiries)-Date.now()+1)));
  }
  function checkCurrent(){
    const next=currentKey();
    if(contextKey&&next!==contextKey){invalidate();selected.clear();stopId='';status='changed';}
    contextKey=next;
    if(!online()){invalidate();selected.clear();status='offline';}
    if(source&&!sourceFresh()){invalidate();selected.clear();status='expired';}
    const value=current(),boundExpired=[value?.sourceExpiry,value?.fuelExpiry,value?.evExpiry,...existing().map(row=>row.expiry)].some(value=>value!==undefined&&Number.isFinite(instant(value))&&instant(value)<=Date.now());
    if(boundExpired){invalidate();selected.clear();status='expired';}
    const available=choices(),eligible=slots(),remainingSelected=new Set([...selected].filter(key=>available.some(row=>row.key===key)));
    if(remainingSelected.size!==selected.size){invalidate();status='expired';}
    selected=remainingSelected;
    if(!eligible.some(row=>row.id===stopId))stopId=eligible.length===1?eligible[0].id:'';
    scheduleExpiry();return {available,eligible};
  }
  function price(choice){
    const value=choice.price;
    if(value?.complete!==true||!Number.isSafeInteger(value.totalCents)||value.totalCents<0||!/^[A-Z]{3}$/.test(value.currency??''))return t('unknownPrice');
    try{return new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:value.currency}).format(value.totalCents/100);}catch{return t('unknownPrice');}
  }
  function date(value){try{return new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(`${value}T12:00:00Z`));}catch{return '';}}
  function render(){
    if(destroyed)return;
    const {available,eligible}=checkCurrent(),busy=Boolean(controller),remaining=capacity(),stay=eligible.find(row=>row.id===stopId),focused=typeof document==='undefined'?null:document.activeElement,focusKey=focused instanceof HTMLElement&&container.contains(focused)?focused.getAttribute('data-overnight-focus'):null;
    container.hidden=!sourceFresh();container.classList.add('overnight-alternatives');
    releaseMilo(container);
    if(container.hidden){container.replaceChildren();return;}
    const selectedHotels=new Set(available.filter(row=>selected.has(row.key)).map(row=>row.hotelId));
    const emptyReason=!available.length?'noChoices':!current()?'need':(current()?.snapshot?.stops??[]).some(row=>row.kind==='stay'&&row.reservation==='planned'&&row.checkin===query?.checkin&&row.checkout===query?.checkout)?'invalid':'noStay';
    container.innerHTML=`<details class="overnight-panel" data-overnight-panel ${open?'open':''}><summary>${icon('bed')}<span>${escape(t('title'))}<small>${escape(t('intro'))}</small></span>${icon('chevron')}</summary><div class="overnight-body">${eligible.length?`<label class="overnight-stay"><span>${icon('pin')}${escape(t('stay'))}</span><select data-overnight-stay data-overnight-focus="stay" ${busy?'disabled':''}><option value="">—</option>${eligible.map(row=>`<option value="${escape(row.id)}" ${row.id===stopId?'selected':''}>${escape(human(row.point.label))} · ${escape(date(row.checkin))} – ${escape(date(row.checkout))}</option>`).join('')}</select></label>`:`<p class="overnight-note" data-overnight-empty-stay>${escape(t(emptyReason))}</p>`}${stay?`<div class="overnight-party"><span>${icon('clock')}${escape(date(stay.checkin))} – ${escape(date(stay.checkout))}</span><span>${icon('users')}${stay.party.adults} ${escape(t('adults'))}${stay.party.children?' · '+stay.party.children+' '+escape(t('children')):''} · ${stay.party.rooms} ${escape(t('rooms'))}</span></div>`:''}${eligible.length?`<p class="overnight-note">${escape(t('select'))} ${remaining} ${escape(t('options'))} · ${selected.size} ${escape(t('selection').toLowerCase())}</p><div class="overnight-choices">${available.map(choice=>{const checked=selected.has(choice.key),disabled=busy||!checked&&(selected.size>=remaining||selectedHotels.has(choice.hotelId));return `<label class="overnight-choice ${checked?'is-selected':''} ${disabled?'is-disabled':''}"><input type="checkbox" data-overnight-choice="${escape(choice.key)}" data-overnight-focus="choice-${escape(choice.key)}" ${checked?'checked':''} ${disabled?'disabled':''}><span class="overnight-choice-content"><span class="overnight-choice-head"><strong>${escape(human(choice.name))}</strong><span class="overnight-price"><b>${escape(price(choice))}</b><small>${escape(t('wholeStay'))}</small></span></span><span class="overnight-place">${icon('pin')}<span>${escape(human(choice.address)||human(choice.point.label))}</span></span>${choice.room?`<span class="overnight-room">${escape(human(choice.room))}</span>`:''}</span></label>`;}).join('')}</div>${!available.length?`<p class="overnight-note" data-overnight-empty-choices>${escape(t('noChoices'))}</p>`:''}`:''}<div class="overnight-actions"><button type="button" class="overnight-button overnight-primary" data-overnight-prepare data-overnight-focus="prepare" ${busy||!online()||!stay||!selected.size||selected.size>remaining?'disabled':''}>${icon('route')}${escape(t('prepare'))}</button>${busy?`<button type="button" class="overnight-button" data-overnight-cancel data-overnight-focus="cancel">${escape(t('cancel'))}</button>`:''}</div>${busy?`<div class="overnight-loading" role="status">${miloScene('stay',44)}<span>${escape(t('loading'))}<progress aria-label="${escape(t('loading'))}"></progress></span></div>`:`<p class="overnight-status" role="status" aria-live="polite" data-overnight-status>${escape(t(status))}</p>`}<p class="overnight-note">${escape(t('scope'))}</p><p class="overnight-note">${escape(t('separate'))}</p></div></details>`;
    if(busy){hydrateMilo(container);setMiloState(container.querySelector('img[data-milo]'),'think');}
    if(focusKey){const node=[...container.querySelectorAll('[data-overnight-focus]')].find(node=>node.getAttribute('data-overnight-focus')===focusKey);if(node instanceof HTMLElement&&!node.hasAttribute('disabled'))node.focus({preventScroll:true});}
  }
  const requestRoad=route??(async(request,{signal})=>{
    const response=await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});
    if(!response.ok)throw new TypeError(response.status===429?'retry':'unavailable');return response.json();
  });
  async function prepare(){
    const {available,eligible}=checkCurrent(),picked=available.filter(row=>selected.has(row.key));
    if(!online()){notify('offline');render();return;}
    if(!eligible.some(row=>row.id===stopId)||!picked.length){notify('choose');render();return;}
    if(picked.length>capacity()){notify('limit');render();return;}
    invalidate();const active=new AbortController(),version=generation,key=contextKey,sourceIdentity=sourceKey,kept=existing(),keptKey=serialized(kept);controller=active;status='';
    const isCurrent=()=>!destroyed&&!active.signal.aborted&&version===generation&&key===currentKey()&&sourceIdentity===sourceKey&&sourceFresh()&&online()&&keptKey===serialized(existing());
    render();
    try{
      const plans=await prepareOvernightAlternatives(clone(current()),{stopId,choices:clone(picked),hotelRecords:clone(hotelRecords),existingPlans:clone(kept)},{route:requestRoad,signal:active.signal,isCurrent});
      if(!isCurrent())return;
      if(onPreparedPlans(plans)!==true){notify('changed');return;}
      selected.clear();notify('prepared');
    }catch(error){if(!active.signal.aborted&&version===generation)notify(error?.message==='cancelled'?'cancelled':error?.message);}
    finally{if(controller===active){controller=null;render();}}
  }
  function click(event){const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement)||button.disabled)return;if(button.hasAttribute('data-overnight-prepare'))void prepare();else if(button.hasAttribute('data-overnight-cancel')){invalidate();status='cancelled';render();}}
  function change(event){const input=event.target;if(input instanceof HTMLSelectElement&&input.hasAttribute('data-overnight-stay')){invalidate();stopId=input.value;status='';render();}else if(input instanceof HTMLInputElement&&input.hasAttribute('data-overnight-choice')){invalidate();const key=input.getAttribute('data-overnight-choice'),choice=choices().find(row=>row.key===key);if(!choice)return;if(input.checked){if(selected.size>=capacity())notify('limit');else if(choices().some(row=>selected.has(row.key)&&row.hotelId===choice.hotelId))notify('duplicate');else selected.add(key);}else selected.delete(key);render();}}
  function toggle(event){if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-overnight-panel'))open=event.target.open;}
  function clearWork(){invalidate();source=null;query=null;sourceKey='';stopId='';selected.clear();hotelRecords=hotelRecords.filter(row=>row.expiry>Date.now());status=online()?'cancelled':'offline';render();}
  function reset(){invalidate();source=null;query=null;hotelRecords=[];selected.clear();stopId='';status='';sourceKey='';contextKey='';render();}
  function setHotelQuotes(value,request){
    if(destroyed)return;
    hotelRecords=retainItineraryHotelQuotes(hotelRecords,value,request);
    const fetched=instant(value?.fetchedAt),deadline=Math.min(...sourceDeadlines(value));
    if(value?.status!=='ready'||value?.sandbox!==false||value?.environment!=='production'||!Number.isFinite(fetched)||fetched>Date.now()||!Number.isFinite(deadline)||deadline<=Date.now()){invalidate();source=null;query=null;selected.clear();stopId='';sourceKey='';status='';render();return;}
    const nextKey=keyFor(value,request);
    if(nextKey!==sourceKey){invalidate();source=clone(value);query=clone(request);selected.clear();stopId='';sourceKey=nextKey;status='';}
    else{
      // Same-ticket details may fill a missing point/contact. They never replace rates or extend expiry.
      const before=serialized(choices().filter(row=>selected.has(row.key))),deadline=Math.min(instant(source.quoteExpiresAt),instant(value.quoteExpiresAt));
      if(!Number.isFinite(deadline)){invalidate();source=null;selected.clear();render();return;}
      source.quoteExpiresAt=new Date(deadline).toISOString();
      for(const field of ['roadExpiresAt','detailExpiresAt'])if(value[field]!==undefined)source[field]=new Date(Math.min(instant(source[field]??source.quoteExpiresAt),instant(value[field]))).toISOString();
      for(const hotel of source.hotels??[]){
        const incoming=value.hotels?.find(row=>row.id===hotel.id);if(!incoming)continue;
        const missingPoint=!precise(hotel.coordinates),samePoint=precise(incoming.coordinates)&&serialized(hotel.coordinates)===serialized(incoming.coordinates),freshPoint=precise(incoming.coordinates)&&instant(incoming.pointExpiresAt??source.quoteExpiresAt)>Date.now();
        if(missingPoint&&freshPoint){hotel.coordinates=clone(incoming.coordinates);hotel.pointExpiresAt=incoming.pointExpiresAt??source.quoteExpiresAt;}
        else if(samePoint&&incoming.pointExpiresAt!==undefined){const pointExpiry=Math.min(instant(hotel.pointExpiresAt??source.quoteExpiresAt),instant(incoming.pointExpiresAt));hotel.pointExpiresAt=new Date(Number.isFinite(pointExpiry)?pointExpiry:Date.now()).toISOString();}
        // Contact and label details must describe the point actually retained, never a retargeted property.
        if(!freshPoint||!missingPoint&&!samePoint)continue;
        if(human(incoming.name))hotel.name=incoming.name;
        for(const field of ['address','phone','sourceUrl'])if(!hotel[field]&&incoming[field])hotel[field]=clone(incoming[field]);
      }
      if(serialized(choices().filter(row=>selected.has(row.key)))!==before)invalidate();
    }
    render();
  }
  container.addEventListener('click',click);container.addEventListener('change',change);container.addEventListener('toggle',toggle,true);globalThis.addEventListener?.('offline',clearWork);globalThis.addEventListener?.('pagehide',clearWork);render();
  return {setHotelQuotes,sync:render,syncAfterInput(){if(destroyed)return;if(!source&&!hotelRecords.length&&!selected.size&&!controller){container.hidden=true;return;}render();},render,revokeContext(){if(destroyed)return;invalidate();clearTimeout(expiryTimer);selected.clear();stopId='';status='changed';container.hidden=true;},reset,destroy(){destroyed=true;invalidate();clearTimeout(expiryTimer);releaseMilo(container);container.removeEventListener('click',click);container.removeEventListener('change',change);container.removeEventListener('toggle',toggle,true);globalThis.removeEventListener?.('offline',clearWork);globalThis.removeEventListener?.('pagehide',clearWork);container.replaceChildren();}};
}
