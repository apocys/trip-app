import {miloScene} from './milo-scenes.mjs';
import {icon} from './icons.mjs';
import {hydrateMilo,releaseMilo,setMiloState} from './motion.mjs';
import {retainFuelEnergyResults,fuelEnergySourceExpiry} from './fuel-energy.mjs';
import {parseEnergyDecimal} from './energy-plan-ui.mjs';
import {prepareFuelJourneys} from './fuel-journeys.mjs';
import {fuelJourneysMessages} from './fuel-journeys-i18n.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const human=value=>String(value??'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').trim().slice(0,240);
const serialized=value=>{try{return JSON.stringify(value);}catch{return '';}};
const clone=value=>structuredClone(value);
const time=value=>typeof value==='number'?value:Date.parse(value??'');
const defaults=()=>({purchaseLitres:'',extraFees:'',serviceMinutes:'',breakMinutes:'',insertion:'__origin'});

/** Explicit source-bound proposals. Only the comparison panel owns applying a trip. */
export function createFuelJourneys({container,getLanguage,getCurrentPlan,getSnapshot,getKind,getExistingPlans,getHotelOptions=()=>[],onPreparedPlans,onSelectionChange=()=>{},onEditProfile=()=>{},onFeedback=message=>{},route=null,planFuelPurchases=null}){
 let mode='one-stop',record=null,selected=new Set(),draft=defaults(),compatible=false,status='',open=false,baseKey='',contextKey='',controller=null,generation=0,expiryTimer=null,destroyed=false,automaticSelectionLost=false,presentationPaused=false;
 const language=()=>getLanguage()==='fr'?'fr':'en',t=key=>fuelJourneysMessages[language()][key]??'';
 const online=()=>globalThis.navigator?.onLine!==false;
 const current=()=>{try{return getCurrentPlan();}catch{return null;}};
 const snapshot=()=>{try{return getSnapshot();}catch{return null;}};
 const existing=()=>{try{const rows=getExistingPlans();return Array.isArray(rows)?rows:[];}catch{return [];}};
 const hotels=()=>{try{const rows=getHotelOptions();return Array.isArray(rows)?rows:[];}catch{return [];}};
 const capacity=()=>Math.max(0,3-existing().length);
 const pair=()=>mode==='two-stop';
 const splitLimit=()=>Math.max(0,8-(snapshot()?.stops??[]).length);
 const slots=()=>pair()?(selected.size?1:0):selected.size;
 const baseContext=()=>{const s=snapshot();return serialized({kind:getKind(),quote:s?.result?.quoteToken,route:s?.selectedRouteId,origin:s?.origin,destination:s?.destination,stops:s?.stops});};
 const fullContext=()=>serialized({current:current(),plans:existing(),hotels:hotels()});
 const requestRoad=route??(async(request,{signal})=>{const response=await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});if(!response.ok)throw new TypeError('unavailable');return response.json();});
 const requestPurchases=planFuelPurchases??(async(request,{signal})=>{const response=await fetch('/api/fuel-purchase-plan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal});if(!response.ok)throw new TypeError('unavailable');return response.json();});
 const invalidate=()=>{generation++;controller?.abort();controller=null;};
 const notify=key=>{status=Object.hasOwn(fuelJourneysMessages.en,key)?key:'unavailable';onFeedback(t(status));};
 const choices=()=>record?.sources?.filter(source=>{try{fuelEnergySourceExpiry(source);return getKind()==='diesel'?source.fuel==='Gazole':getKind()==='petrol'&&source.fuel!=='Gazole';}catch{return false;}})??[];
 const readyRoad=()=>{const s=snapshot();return !s?.historical&&s?.result?.status==='ready'&&s.result.dataMode==='provider-reference'&&time(s.result.quoteExpiresAt)>Date.now()&&s.result.routes?.some(row=>row.id===s.selectedRouteId)&&(s.stops??[]).length<8;};
 const readyProfile=value=>Boolean(value&&value.mode!=='roads-stays'&&value.energyDraft?.joint===true&&value.journey?.energy?.vehicle?.kind===getKind()&&value.journey?.context&&value.snapshot?.result?.quoteToken===snapshot()?.result?.quoteToken);
 function capture(){container.querySelectorAll('[data-fuel-journeys-input]').forEach(node=>{draft[node.getAttribute('data-fuel-journeys-input')]=node.value;});}
 function declarations(){
  const purchaseMilliUnits=pair()||draft.purchaseLitres.trim()===''?null:parseEnergyDecimal(draft.purchaseLitres,3,1000000000);
  const extraCostCents=draft.extraFees.trim()===''?null:parseEnergyDecimal(draft.extraFees,2,1000000000);
  const serviceMinutes=parseEnergyDecimal(draft.serviceMinutes,0,60),breakMinutes=parseEnergyDecimal(draft.breakMinutes,0,1440);
  const insertionAfterStop=draft.insertion==='__origin'?null:draft.insertion;
  if(!pair()&&draft.purchaseLitres.trim()!==''&&(purchaseMilliUnits===null||purchaseMilliUnits<=0)||draft.extraFees.trim()!==''&&extraCostCents===null||serviceMinutes===null||breakMinutes===null||!compatible||draft.insertion!=='__origin'&&!(snapshot()?.stops??[]).some(stop=>stop.id===insertionAfterStop))return null;
  return {serviceMinutes,breakMinutes,insertionAfterStop,compatible:true,extraCostCents,purchaseMode:pair()?'multi-stop-split':purchaseMilliUnits===null?'minimum-terminal':'finite-declared',purchaseMilliUnits};
 }
 function minimumSupported(value){return value?.energyDraft?.mode==='equal-inventory'&&(value.energyDraft.stops??[]).every(row=>!row.offers?.length);}
 function canBuild(value=current()){return online()&&readyRoad()&&readyProfile(value)&&declarations()!==null&&selected.size>0&&selected.size<=(pair()?splitLimit():3)&&slots()<=capacity()&&[...selected].every(id=>choices().some(source=>source.stationId===id))&&(pair()?selected.size>=2&&minimumSupported(value):draft.purchaseLitres.trim()!==''||minimumSupported(value));}
 function scheduleExpiry(){
  clearTimeout(expiryTimer);
  const times=[time(snapshot()?.result?.quoteExpiresAt),time(current()?.sourceExpiry),...(record?.sources??[]).map(source=>source.expiresAt),...existing().map(row=>row.expiry)].filter(n=>Number.isFinite(n)&&n>Date.now());
  if(times.length)expiryTimer=setTimeout(()=>{if(!destroyed)render();},Math.min(2147483647,Math.max(1,Math.min(...times)-Date.now()+1)));
 }
 function checkCurrent(){
  if(!record&&!selected.size&&!controller){baseKey='';contextKey='';clearTimeout(expiryTimer);return current();}
  const nextBase=baseContext(),nextContext=fullContext();
  if(baseKey&&nextBase!==baseKey){automaticSelectionLost ||= selected.size>0;invalidate();record=null;selected.clear();compatible=false;draft.insertion='__origin';status='changed';}
  else if(contextKey&&nextContext!==contextKey){invalidate();status='changed';}
  baseKey=nextBase;contextKey=nextContext;
  const stations=choices(),validIds=new Set(stations.map(source=>source.stationId));
  if(record&&(record.expiry<=Date.now()||!stations.length)){automaticSelectionLost ||= selected.size>0;invalidate();record=null;selected.clear();compatible=false;status='expired';}
  else if([...selected].some(id=>!validIds.has(id))){automaticSelectionLost=true;invalidate();selected=new Set([...selected].filter(id=>validIds.has(id)));status='expired';}
  if(!readyRoad()&&controller){invalidate();status='expired';}
  if(!online()&&controller){invalidate();status='offline';}
  if(slots()>capacity()&&controller){invalidate();status='limit';}
  scheduleExpiry();return current();
 }
 function field(name,label,unit,hint=''){
  return `<label class="fuel-journeys-field" for="fuel-journeys-${name}"><span>${escape(t(label))}${pair()?` <small>${escape(t('perStation'))}</small>`:''}</span><span class="fuel-journeys-unit"><input id="fuel-journeys-${name}" data-fuel-journeys-input="${name}" data-fuel-journeys-focus="${name}" type="text" inputmode="${['serviceMinutes','breakMinutes'].includes(name)?'numeric':'decimal'}" value="${escape(draft[name])}" ${['serviceMinutes','breakMinutes'].includes(name)?'required':''} ${controller?'disabled':''} aria-describedby="fuel-journeys-${name}-hint"><small>${escape(unit)}</small></span>${hint?`<small id="fuel-journeys-${name}-hint">${escape(t(hint))}</small>`:`<small id="fuel-journeys-${name}-hint"></small>`}</label>`;
 }
 function render({captureInputs=true}={}){
  if(presentationPaused){presentationPaused=false;container.hidden=false;}
  if(destroyed)return;const panel=container.querySelector('[data-fuel-journeys-panel]');if(panel)open=panel.open;if(captureInputs)capture();
  const focused=globalThis.document?.activeElement,focusKey=focused&&container.contains(focused)?focused.getAttribute('data-fuel-journeys-focus'):null,selection=focused instanceof HTMLInputElement&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
  const value=checkCurrent(),stations=choices(),busy=Boolean(controller),kind=getKind(),roadReady=readyRoad(),profileReady=readyProfile(value);
  releaseMilo(container);container.classList.add('fuel-journeys');
  const reason=!['petrol','diesel'].includes(kind)?'ev':!roadReady?'need':!profileReady?'profile':!stations.length?'needSource':'';
  const price=source=>new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{minimumFractionDigits:3,maximumFractionDigits:3}).format(source.priceMilliEurosPerLitre/1000);
  container.innerHTML=`<details class="fuel-journeys-panel" data-fuel-journeys-panel ${open?'open':''}><summary>${icon('fuel')}<span>${escape(t('title'))}<small>${escape(t('intro'))}</small></span>${icon('chevron')}</summary><div class="fuel-journeys-body">${reason?`<p class="fuel-journeys-note">${escape(t(reason))}</p>`:''}${roadReady&&!profileReady&&['petrol','diesel'].includes(kind)?`<button class="fuel-journeys-button" type="button" data-fuel-journeys-profile>${icon('car')}${escape(t('editProfile'))}</button>`:''}${stations.length?`<label class="fuel-journeys-field fuel-journeys-mode" for="fuel-journeys-mode"><span>${icon('route')}${escape(t('mode'))}</span><select id="fuel-journeys-mode" data-fuel-journeys-mode data-fuel-journeys-focus="mode"><option value="one-stop" ${!pair()?'selected':''}>${escape(t('oneStop'))}</option><option value="two-stop" ${pair()?'selected':''}>${escape(t('twoStops'))}</option></select></label><fieldset class="fuel-journeys-stations"><legend>${escape(t('choose'))} · ${selected.size} ${escape(t('selected'))}</legend><div class="fuel-journeys-station-scroll">${stations.map(source=>`<label class="fuel-journeys-station">${pair()&&selected.has(source.stationId)?`<i class="fuel-journeys-order" data-fuel-journeys-order="${[...selected].indexOf(source.stationId)+1}" aria-label="${escape(t('stop'))} ${[...selected].indexOf(source.stationId)+1}">${[...selected].indexOf(source.stationId)+1}</i>`:''}<input type="checkbox" data-fuel-journeys-station="${escape(source.stationId)}" data-fuel-journeys-focus="station-${escape(source.stationId)}" ${selected.has(source.stationId)?'checked':''} ${busy?'disabled':''}><span><b>${escape(human(source.point.label))}</b><small>${escape(source.fuel)} · ${escape(t('source'))}</small></span><strong>${escape(price(source))} €/L</strong></label>`).join('')}</div></fieldset>${pair()&&selected.size>=2?`<button type="button" class="fuel-journeys-button" data-fuel-journeys-swap data-fuel-journeys-focus="swap" ${busy?'disabled':''}>${icon('route')}${escape(t('swap'))}</button>`:''}${pair()?`<p class="fuel-journeys-note">${escape(t('pairScope'))}</p>`:''}<p class="fuel-journeys-note">${escape(t('automaticPool'))}</p><div class="fuel-journeys-grid">${pair()?'':field('purchaseLitres','purchase','L','minimum')}${field('extraFees','fees','€','unknown')}${field('serviceMinutes','service','min')}${field('breakMinutes','rest','min')}<label class="fuel-journeys-field fuel-journeys-wide" for="fuel-journeys-insertion"><span>${icon('pin')}${escape(t('position'))}</span><select id="fuel-journeys-insertion" data-fuel-journeys-input="insertion" data-fuel-journeys-focus="insertion" ${busy?'disabled':''}><option value="__origin" ${draft.insertion==='__origin'?'selected':''}>${escape(t('origin'))} · ${escape(human(snapshot()?.origin?.label))}</option>${(snapshot()?.stops??[]).map(stop=>`<option value="${escape(stop.id)}" ${draft.insertion===stop.id?'selected':''}>${escape(human(stop.point.label))}</option>`).join('')}</select></label></div><p class="fuel-journeys-note">${escape(t('timing'))}</p><label class="fuel-journeys-compatibility"><input type="checkbox" data-fuel-journeys-compatible data-fuel-journeys-focus="compatible" ${compatible?'checked':''} ${busy?'disabled':''}><span>${escape(t('compatible'))} · ${escape(stations[0].fuel)}</span></label>${profileReady&&(pair()&&!minimumSupported(value)||!pair()&&draft.purchaseLitres.trim()===''&&!minimumSupported(value))?`<p class="fuel-journeys-note">${escape(t(pair()?'pairUnsupported':'unsupported'))}</p>`:''}`:''}<div class="fuel-journeys-actions"><button class="fuel-journeys-button fuel-journeys-primary" type="button" data-fuel-journeys-build data-fuel-journeys-focus="build" ${busy||!canBuild(value)?'disabled':''}>${icon('route')}${escape(t('build'))}</button>${busy?`<button class="fuel-journeys-button" type="button" data-fuel-journeys-cancel data-fuel-journeys-focus="cancel">${escape(t('cancel'))}</button>`:''}</div>${busy?`<div class="fuel-journeys-loading" role="status">${miloScene('fuel',44)}<span>${escape(t('loading'))}</span></div>`:`<p class="fuel-journeys-status" data-fuel-journeys-status role="status" aria-live="polite">${escape(t(status||(!online()?'offline':!capacity()?'limit':'')))}</p>`}<p class="fuel-journeys-note">${escape(t('scope'))}</p></div></details>`;
  if(busy){hydrateMilo(container);const mascot=container.querySelector('[data-milo]');if(mascot)setMiloState(mascot,'think');}
  if(focusKey){const next=container.querySelector(`[data-fuel-journeys-focus="${focusKey.replace(/["\\]/g,'\\$&')}"]`);if(next){next.focus({preventScroll:true});if(selection&&typeof next.setSelectionRange==='function')next.setSelectionRange(...selection);}}
  onSelectionChange();
 }
 function getSelection(){
  if(destroyed||controller||!pair()||!selected.size)return null;capture();checkCurrent();if(controller||!canBuild())return null;
  return clone({fuelRecord:record,stationIds:[...selected],...declarations(),hotelOptions:hotels(),existingPlans:existing()});
 }
 function getAutomaticSelection(){
  if(destroyed||controller||!online())return {status:'unavailable',reason:'fuel-pool-invalid'};
  if(!record&&!selected.size)return automaticSelectionLost?{status:'unavailable',reason:'expired'}:{status:'ready',selection:null};
  capture();const value=checkCurrent();if(automaticSelectionLost)return {status:'unavailable',reason:'expired'};
  if(!selected.size)return {status:'ready',selection:null};
  if(selected.size>2)return {status:'unavailable',reason:'fuel-pool-limit'};
  const assumptions=declarations();if(!readyRoad()||!readyProfile(value)||!minimumSupported(value)||!assumptions||[...selected].some(id=>!choices().some(source=>source.stationId===id)))return {status:'unavailable',reason:'fuel-pool-invalid'};
  return {status:'ready',selection:clone({fuelRecord:record,stationIds:[...selected],...assumptions,purchaseMode:selected.size===1?'single-stop-source':'two-stop-split',purchaseMilliUnits:null,hotelOptions:hotels(),existingPlans:[]})};
 }
 async function build(){
  capture();checkCurrent();if(controller)return;
  const value=current();if(!canBuild(value)){notify(!online()?'offline':!readyProfile(value)?'profile':slots()>capacity()?'limit':pair()&&selected.size<2?'pairChoose':pair()&&selected.size>splitLimit()?'stopLimit':'invalid');render();return;}
  const assumptions=declarations(),batch={fuelRecord:clone(record),stationIds:[...selected],...assumptions,hotelOptions:clone(hotels()),existingPlans:clone(existing())};
  invalidate();const active=new AbortController(),version=generation,key=fullContext(),base=baseContext();controller=active;status='';render();
  const isCurrent=()=>!destroyed&&!active.signal.aborted&&version===generation&&key===fullContext()&&base===baseContext()&&online()&&readyRoad()&&canBuild();
  try{
   const plans=await prepareFuelJourneys(clone(value),batch,{route:requestRoad,planFuelPurchases:requestPurchases,signal:active.signal,now:()=>Date.now(),isCurrent});
   if(!isCurrent())return;
   if(onPreparedPlans(plans)!==true){notify('unavailable');return;}
   selected.clear();compatible=false;contextKey=fullContext();notify('ready');
  }catch(error){if(isCurrent())notify(error?.message==='fuel-source'?'expired':Object.hasOwn(fuelJourneysMessages.en,error?.message)?error.message:'unavailable');}
  finally{if(controller===active){controller=null;render();}}
 }
 function setFuelResult(data){
  if(destroyed)return;capture();checkCurrent();invalidate();
  const detached=data?clone(data):null,same=Boolean(record&&detached?.fuelToken===record.fuelToken);
  const rows=retainFuelEnergyResults(same?[record]:[],detached);record=rows.at(-1)??null;
  if(!same){selected.clear();compatible=false;}automaticSelectionLost=false;status='';scheduleExpiry();render();
 }
 const onInput=event=>{const node=event.target;if(!(node instanceof HTMLInputElement)||!node.hasAttribute('data-fuel-journeys-input'))return;draft[node.getAttribute('data-fuel-journeys-input')]=node.value;invalidate();status='';render({captureInputs:false});};
 const onChange=event=>{
  const node=event.target;if(!(node instanceof Element))return;capture();checkCurrent();invalidate();status='';
  if(node instanceof HTMLInputElement&&node.hasAttribute('data-fuel-journeys-station')){automaticSelectionLost=false;const id=node.getAttribute('data-fuel-journeys-station');if(!choices().some(source=>source.stationId===id))return;if(node.checked&&!selected.has(id)&&(selected.size>=(pair()?splitLimit():3)||(!pair()&&selected.size>=capacity())||!capacity())){node.checked=false;notify(!capacity()?'limit':pair()?'stopLimit':'tooMany');}else if(node.checked)selected.add(id);else selected.delete(id);}
  else if(node instanceof HTMLInputElement&&node.hasAttribute('data-fuel-journeys-compatible'))compatible=node.checked;
  else if(node instanceof HTMLSelectElement&&node.hasAttribute('data-fuel-journeys-mode')){if(!['one-stop','two-stop'].includes(node.value))return;mode=node.value;if(!pair()&&selected.size>3){selected.clear();notify('tooMany');}}
  else if(node instanceof HTMLSelectElement&&node.hasAttribute('data-fuel-journeys-input'))draft[node.getAttribute('data-fuel-journeys-input')]=node.value;
  else return;render({captureInputs:false});
 };
 const onClick=event=>{const node=event.target instanceof Element?event.target.closest('button'):null;if(!(node instanceof HTMLButtonElement))return;if(node.hasAttribute('data-fuel-journeys-build'))void build();else if(node.hasAttribute('data-fuel-journeys-cancel')){capture();invalidate();notify('cancelled');render();}else if(node.hasAttribute('data-fuel-journeys-swap')){capture();checkCurrent();if(pair()&&selected.size>=2){invalidate();selected=new Set([...selected].reverse());status='';render();}}else if(node.hasAttribute('data-fuel-journeys-profile'))onEditProfile();};
 const onToggle=event=>{if(event.target===container.querySelector('[data-fuel-journeys-panel]')&&event.target?.hasAttribute?.('data-fuel-journeys-panel'))open=event.target.open;};
 const onOffline=()=>{capture();invalidate();notify('offline');render();};
 const onOnline=()=>{if(status==='offline')status='';render();};
 const onPageHide=()=>{automaticSelectionLost ||= selected.size>0;invalidate();clearTimeout(expiryTimer);record=null;selected.clear();compatible=false;notify('cancelled');render();};
 container.addEventListener('input',onInput);container.addEventListener('change',onChange);container.addEventListener('click',onClick);container.addEventListener('toggle',onToggle,true);
 globalThis.addEventListener?.('offline',onOffline);globalThis.addEventListener?.('online',onOnline);globalThis.addEventListener?.('pagehide',onPageHide);
 function reset(){automaticSelectionLost=false;invalidate();clearTimeout(expiryTimer);record=null;selected.clear();compatible=false;draft=defaults();mode='one-stop';status='';baseKey='';contextKey='';render({captureInputs:false});}
 function destroy(){destroyed=true;invalidate();clearTimeout(expiryTimer);releaseMilo(container);container.removeEventListener('input',onInput);container.removeEventListener('change',onChange);container.removeEventListener('click',onClick);container.removeEventListener('toggle',onToggle,true);globalThis.removeEventListener?.('offline',onOffline);globalThis.removeEventListener?.('online',onOnline);globalThis.removeEventListener?.('pagehide',onPageHide);}
 function getReviewKey(){capture();if(record||selected.size||controller)checkCurrent();return serialized({mode,record,selected:[...selected],draft,compatible,lost:automaticSelectionLost,busy:Boolean(controller),destroyed});}
 render();return {render,sync:()=>render(),revokeContext(){if(destroyed)return;invalidate();clearTimeout(expiryTimer);status='changed';presentationPaused=true;container.hidden=true;},getSelection,getAutomaticSelection,getReviewKey,isBusy:()=>Boolean(controller),setFuelResult,reset,destroy};
}
