import {icon} from './icons.mjs';
import {captureEvArrival,validateEvArrival} from './ev-arrival-preview.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const safeUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&url.href.length<=1000?url.href:null;}catch{return null;}};
const numeric=(value,maximum)=>typeof value==='number'&&Number.isFinite(value)&&value>=0&&value<=maximum;

/** Quotes are explicit, memory-only requests for the current discovered stations. */
export function createEvQuotes({container,t,getLanguage,onData=data=>{},onBusy=value=>{},getArrivalInput=()=>null}) {
 let stations=[],stationToken='',controller=null,generation=0,result=null,status='',busy=false,destroyed=false;
 let arrivalController=null,arrivalGeneration=0,arrivalCapture=null,arrivalValues=null,arrivalStatus='',arrivalTimer=null,contextBusyChanged=false;
 let vehicles=[],catalogStatus='idle',catalogAttempted=false,catalogController=null;
 let values={stationId:'',vehicleId:'',socStart:'20',socEnd:'80',startTime:'',tariffIds:'',maxMonthlyFees:'0'};
 const selected=key=>container.querySelector(`[data-ev-input="${key}"]`);
 function readInputs(){for(const key of Object.keys(values)){const input=selected(key);if(input)values[key]=input.value;}}
 function notifyBusy(){onBusy(busy||Boolean(arrivalController));}
 function arrivalInput(){try{return getArrivalInput();}catch{return null;}}
 function captureArrival(){const matches=stations.filter(station=>station.id===values.stationId);return matches.length===1?captureEvArrival(arrivalInput(),matches[0]):null;}
 function arrivalIdentity(capture){return capture?JSON.stringify([capture.fingerprint,capture.stationFingerprint,values.stationId,values.vehicleId,stationToken]):'';}
 function clearArrival({clearFields=false,preserveKey='',notify=true}={}){arrivalGeneration++;arrivalController?.abort();arrivalController=null;clearTimeout(arrivalTimer);arrivalTimer=null;if(clearFields&&arrivalValues){for(const key of ['socStart','startTime'])if(key!==preserveKey){values[key]='';const input=selected(key);if(input)input.value='';}}arrivalCapture=null;arrivalValues=null;arrivalStatus='';if(notify)notifyBusy();}
 function sync(){if(destroyed)return;if(contextBusyChanged){contextBusyChanged=false;notifyBusy();renderResult();}readInputs();if(arrivalCapture){const next=captureArrival();if(!next||arrivalCapture.identity!==arrivalIdentity(next)||arrivalCapture.expiresAt<=Date.now()||arrivalValues?.expiresAt<=Date.now()){clearArrival({clearFields:true});invalidate();arrivalStatus='changed';renderResult();}}}
 function invalidate(notify=true){generation++;controller?.abort();controller=null;result=null;status='';if(busy){busy=false;if(notify)notifyBusy();}}
 const money=value=>Number.isInteger(value)&&value>=0?new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(value/100):t('evQuoteUnknownValue');
 const number=value=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:1}).format(value);
 function label(key,translation,type='text',attributes=''){
  return `<label class="field-group"><span>${escape(t(translation))}</span><input data-ev-input="${key}" type="${type}" value="${escape(values[key])}" ${attributes}></label>`;
 }
 function offerMarkup(offer){
  const eligibility=offer.eligibility==='selected-tariff-needs-confirmation'?'evQuoteSelected':offer.eligibility==='reported-direct-payment'?'evQuoteDirect':'evQuoteMembership';
  const points=Array.isArray(offer.pointEstimates)?offer.pointEstimates.slice(0,20):[];
  const source=safeUrl(offer.sourceUrl);
  return `<article class="service-card"><h4>${escape(offer.provider||t('evQuoteTariff'))}${offer.name?` · ${escape(offer.name)}`:''}</h4>${points.map(point=>{
   const known=point.isAveragePrice===false&&Number.isInteger(point.sessionCents)&&point.sessionCents>=0&&numeric(point.energyKwh,500)&&point.energyKwh>0&&numeric(point.durationMinutes,1440)&&point.durationMinutes>0;
   return `<p>${icon('bolt')} ${escape(point.plug||'')} ${numeric(point.powerKw,1500)?`${number(point.powerKw)} kW`:''} · <strong>${known?`${escape(t('evQuoteSession'))}: ${escape(money(point.sessionCents))}`:escape(t(point.isAveragePrice===true?'evQuoteAverage':'evQuoteUnknown'))}</strong>${known?`<small> · ${number(point.energyKwh)} kWh · ${number(point.durationMinutes)} ${escape(t('evQuoteMinutes'))}</small>`:''}</p>`;
  }).join('')}<p class="field-note">${escape(t('evQuoteMonthly'))}: ${escape(money(offer.monthlyFeeCents))} · ${escape(t('evQuoteMinimum'))}: ${escape(money(offer.monthlyMinSpendCents))}</p><p class="field-note">${escape(t(eligibility))}${offer.providerCustomerOnly===true?` · ${escape(t('evQuoteCustomer'))}`:''}</p>${Array.isArray(offer.tags)?offer.tags.slice(0,12).filter(tag=>typeof tag?.text==='string'&&tag.text.trim()).map(tag=>`<p class="field-note">${icon(['lock','alert'].includes(tag.kind)?'lock':'info')}${escape(tag.text)}</p>`).join(''):''}<p class="field-note">${escape(t('evQuoteExtraFees'))}</p>${source?`<a class="source-link" href="${escape(source)}" target="_blank" rel="noopener noreferrer">${escape(t('evQuoteSource'))} ↗</a>`:''}</article>`;
 }
 function renderResult(){
  const output=container.querySelector('[data-ev-results]');if(!output)return;
  const messages={capacity:'planningBusy','rate-limit':'planningRateLimited',disabled:'evQuoteDisabled','not-configured':'evQuoteDisabled','commercial-approval-required':'evQuoteDisabled','mapping-approval-required':'evQuoteUnmapped',unmapped:'evQuoteUnmapped',unavailable:'evQuoteOffline',busy:'evQuoteBusy','budget-exhausted':'evQuoteBudget','needs-input':'evQuoteInvalid','no-data':'evQuoteEmpty',unknown:'evQuoteUnknown','station-expired':'evQuoteRefresh','invalid':'evQuoteInvalid'};
  output.innerHTML=busy?`<p class="field-note">${escape(t('evQuoteLoading'))}</p>`:status&&status!=='ready'?`<p class="field-note">${escape(t(messages[status]??'evQuoteOffline'))}</p>`:'';
  if(result&&['ready','unknown'].includes(status)&&Array.isArray(result.offers))output.innerHTML+=result.offers.slice(0,40).map(offerMarkup).join('');
  if(result&&['ready','unknown'].includes(status))output.innerHTML+=`<p class="field-note">${escape(t('evQuoteDisclosure'))}</p>${typeof result.observedAt==='string'&&Number.isFinite(Date.parse(result.observedAt))?`<p class="source-link">${escape(t('evQuoteObserved'))}: ${escape(new Intl.DateTimeFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{dateStyle:'short',timeStyle:'short'}).format(new Date(result.observedAt)))}</p>`:''}`;
  const arrivalButton=container.querySelector('[data-ev-arrival]');if(arrivalButton){arrivalButton.disabled=busy||Boolean(arrivalController);arrivalButton.setAttribute('aria-busy',String(Boolean(arrivalController)));}
  const arrivalOutput=container.querySelector('[data-ev-arrival-status]');if(arrivalOutput)arrivalOutput.textContent=arrivalStatus?t(({capacity:'planningBusy','rate-limit':'planningRateLimited',loading:'evArrivalLoading',ready:'evArrivalReady',need:'evArrivalNeed',changed:'evArrivalChanged',unknown:'evArrivalUnknown',offline:'evArrivalOffline'})[arrivalStatus]??'evArrivalUnknown'):'';
  const assumption=container.querySelector('[data-ev-assumption]');if(assumption)assumption.textContent=arrivalValues?`${t('evArrivalEstimate')} · ${arrivalValues.localDate} · ${arrivalValues.timeZone}`:t('evQuoteBatteryAssumption');
  const button=container.querySelector('[data-ev-submit]');if(button){button.disabled=busy||Boolean(arrivalController)||catalogStatus!=='ready'||!vehicles.length;button.setAttribute('aria-busy',String(busy));}
 }
 async function useArrival(event){
  event.preventDefault();readInputs();sync();invalidate();clearArrival({clearFields:true});
  const capture=captureArrival();if(!capture){arrivalStatus='need';renderResult();return;}
  const requestController=new AbortController(),requestGeneration=arrivalGeneration;arrivalController=requestController;arrivalCapture={...capture,identity:arrivalIdentity(capture)};arrivalStatus='loading';notifyBusy();renderResult();
  try{
   const response=await fetch('/api/ev/arrival-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(capture.request),signal:requestController.signal});
   const data=await response.json();
   if(destroyed||requestController.signal.aborted||arrivalGeneration!==requestGeneration)return;
   readInputs();const next=captureArrival();
   if(!next||arrivalCapture.identity!==arrivalIdentity(next)){clearArrival({clearFields:true});arrivalStatus='changed';renderResult();return;}
   if(response.status===429&&['PLANNER_CAPACITY','RATE_LIMITED'].includes(data?.error?.code)){arrivalCapture=null;arrivalStatus=data.error.code==='PLANNER_CAPACITY'?'capacity':'rate-limit';return;}
   const validated=response.ok?validateEvArrival(data,capture):null;
   if(!validated){arrivalCapture=null;arrivalStatus=response.ok?'unknown':'offline';return;}
   arrivalValues=validated;values.socStart=validated.socStart;values.startTime=validated.startTime;
   for(const key of ['socStart','startTime']){const input=selected(key);if(input)input.value=values[key];}
   arrivalStatus='ready';arrivalTimer=setTimeout(()=>sync(),Math.min(validated.expiresAt-Date.now()+5,2147483647));
  }catch{if(!requestController.signal.aborted&&arrivalGeneration===requestGeneration){arrivalCapture=null;arrivalStatus='offline';}}
  finally{if(!destroyed&&arrivalGeneration===requestGeneration&&arrivalController===requestController){arrivalController=null;notifyBusy();renderResult();}}
 }
 async function submit(event){
  event.preventDefault();readInputs();sync();if(arrivalController){clearArrival();arrivalStatus='changed';renderResult();return;}invalidate();
  const quoteArrivalIdentity=arrivalCapture?.identity??null;
  const tariffIds=values.tariffIds.trim()?values.tariffIds.split(',').map(id=>id.trim()):[];
  const socStart=Number(values.socStart),socEnd=Number(values.socEnd),maxMonthlyFees=Number(values.maxMonthlyFees);
  const time=values.startTime.match(/^(\d{2}):(\d{2})$/);
  if(!stationToken||!stations.some(station=>station.id===values.stationId)||!vehicles.some(vehicle=>vehicle.id===values.vehicleId)||!values.socStart.trim()||!values.socEnd.trim()||!numeric(socStart,100)||!numeric(socEnd,100)||socStart>=socEnd||!time||Number(time[1])>23||Number(time[2])>59||!values.maxMonthlyFees.trim()||!numeric(maxMonthlyFees,1000)||tariffIds.length>20||new Set(tariffIds).size!==tariffIds.length||tariffIds.some(id=>!UUID.test(id))){status='invalid';renderResult();return;}
  const request={stationToken,stationId:values.stationId,vehicleId:values.vehicleId.trim(),socStart,socEnd,startTimeMinutes:Number(time[1])*60+Number(time[2]),tariffIds,maxMonthlyFees,language:getLanguage()==='fr'?'fr':'en'};
  const requestController=new AbortController(),requestGeneration=generation;controller=requestController;busy=true;notifyBusy();renderResult();
  try{
   const response=await fetch('/api/ev/session-estimates',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:requestController.signal});
   const data=await response.json();
   if(destroyed||requestController.signal.aborted||generation!==requestGeneration)return;
   sync();if(quoteArrivalIdentity!==(arrivalCapture?.identity??null))return;
   if(!response.ok){status=response.status===429&&data?.error?.code==='PLANNER_CAPACITY'?'capacity':response.status===429&&data?.error?.code==='RATE_LIMITED'?'rate-limit':response.status===400||response.status===409?'station-expired':'unavailable';result=null;}
   else{result=data;status=typeof data?.status==='string'?data.status:'unavailable';if(status==='ready')onData(data);}
  }catch{if(!requestController.signal.aborted&&generation===requestGeneration){status='unavailable';result=null;}}
  finally{if(!destroyed&&generation===requestGeneration&&controller===requestController){controller=null;busy=false;notifyBusy();renderResult();}}
 }
 async function loadVehicles(){
  if(destroyed||catalogAttempted)return;
  catalogAttempted=true;catalogStatus='loading';const requestController=new AbortController();catalogController=requestController;render();
  try{
   const response=await fetch('/api/ev/vehicles',{signal:requestController.signal});
   const data=await response.json();
   if(destroyed||requestController.signal.aborted||catalogController!==requestController)return;
   const seen=new Set();
   vehicles=response.ok&&data?.status==='ready'&&Array.isArray(data.vehicles)?data.vehicles.slice(0,5000).filter(vehicle=>{
    if(!vehicle||typeof vehicle.id!=='string'||!UUID.test(vehicle.id)||typeof vehicle.label!=='string'||!vehicle.label.trim()||vehicle.label.length>300||seen.has(vehicle.id))return false;
    seen.add(vehicle.id);return true;
   }).map(vehicle=>({id:vehicle.id,label:vehicle.label.trim()})):[];
   catalogStatus=vehicles.length?'ready':'unavailable';
  }catch{if(!requestController.signal.aborted)catalogStatus='unavailable';}
  finally{if(!destroyed&&catalogController===requestController){catalogController=null;render();}}
 }
 function vehicleMarkup(){
  return `<label class="field-group"><span>${escape(t('evQuoteVehicle'))}</span><select data-ev-input="vehicleId" required ${catalogStatus==='ready'?'':'disabled'}><option value="">${escape(t('evQuoteChooseVehicle'))}</option>${vehicles.map(vehicle=>`<option value="${escape(vehicle.id)}" ${vehicle.id===values.vehicleId?'selected':''}>${escape(vehicle.label)}</option>`).join('')}</select></label>${catalogStatus!=='ready'?`<p class="field-note" aria-live="polite">${escape(t(catalogStatus==='loading'?'evQuoteVehiclesLoading':'evQuoteVehiclesUnavailable'))}</p>`:''}`;
 }
 function render(){
  if(destroyed)return;
  readInputs();sync();if(arrivalController){clearArrival();arrivalStatus='changed';}const open=container.querySelector('details')?.open??false,advanced=container.querySelector('[data-ev-advanced]')?.open??false;
  generation++;controller?.abort();controller=null;busy=false;notifyBusy();
  container.innerHTML=`<details class="live-planner source-details ev-quote-widget" ${open?'open':''}><summary>${icon('bolt')}${escape(t('evQuoteTitle'))}</summary>${stations.length&&stationToken?`<p class="field-note">${escape(t('evQuoteNote'))}</p><form data-ev-form><label class="field-group"><span>${escape(t('evQuoteStation'))}</span><select data-ev-input="stationId" required><option value="">${escape(t('evQuoteChoose'))}</option>${stations.map(station=>`<option value="${escape(station.id)}" ${station.id===values.stationId?'selected':''}>${escape(station.name||t('evQuoteStation'))}</option>`).join('')}</select></label>${vehicleMarkup()}<div class="form-grid">${label('socStart','evQuoteBatteryStart','number','min="0" max="100" step="any" required')}${label('socEnd','evQuoteBatteryEnd','number','min="1" max="100" step="1" required')}</div><p class="field-note" data-ev-assumption>${escape(t('evQuoteBatteryAssumption'))}</p>${label('startTime','evQuoteStartTime','time','required')}<button class="secondary-button" type="button" data-ev-arrival style="min-height:44px">${icon('clock')}${escape(t('evArrivalUse'))}</button><p class="field-note" data-ev-arrival-status role="status" aria-live="polite"></p><details class="source-details" data-ev-advanced ${advanced?'open':''}><summary>${escape(t('evQuoteAdvanced'))}</summary>${label('tariffIds','evQuoteMemberships','text','maxlength="739" autocomplete="off" spellcheck="false"')}<p class="field-note">${escape(t('evQuoteMembershipsHelp'))}</p>${label('maxMonthlyFees','evQuoteMonthlyCap','number','min="0" max="1000" step="0.01" required')}<p class="field-note">${escape(t('evQuoteMonthlyHelp'))}</p></details><button class="secondary-button" type="submit" data-ev-submit>${icon('bolt')}${escape(t('evQuoteSubmit'))}</button><div data-ev-results aria-live="polite"></div></form>`:`<p class="field-note">${escape(t('evQuoteNoStations'))}</p>`}</details>`;
  container.querySelector('.ev-quote-widget').addEventListener('toggle',event=>{if(event.target.open)void loadVehicles();});
  const form=container.querySelector('[data-ev-form]');
  if(form){container.querySelector('[data-ev-arrival]').addEventListener('click',useArrival);form.addEventListener('submit',submit);const edited=event=>{readInputs();const key=event.target?.getAttribute('data-ev-input');if(arrivalController)clearArrival();else if(['stationId','vehicleId','socStart','startTime'].includes(key))clearArrival({clearFields:true,preserveKey:key});invalidate();renderResult();};form.addEventListener('input',edited);form.addEventListener('change',edited);form.addEventListener('invalid',()=>{container.querySelector('[data-ev-advanced]').open=true;},true);}
  renderResult();
 }
 const lostContext=()=>{clearArrival({clearFields:true});invalidate();arrivalStatus='changed';renderResult();};
 globalThis.addEventListener?.('offline',lostContext);globalThis.addEventListener?.('pagehide',lostContext);
 return {getVehicleOptions(){readInputs();return {vehicleId:values.vehicleId,vehicles:structuredClone(vehicles)};},sync,revokeContext(){if(destroyed||!arrivalCapture&&!arrivalController)return;clearArrival({clearFields:true,notify:false});invalidate(false);arrivalStatus='changed';contextBusyChanged=true;const output=container.querySelector('[data-ev-results]');if(output)output.textContent='';const button=container.querySelector('[data-ev-submit]');if(button)button.disabled=true;},setStations(nextStations,token=''){readInputs();clearArrival({clearFields:true});invalidate();stationToken=typeof token==='string'?token:'';stations=Array.isArray(nextStations)?nextStations.filter(station=>station&&typeof station.id==='string'&&typeof station.name==='string').slice(0,50):[];if(!stations.some(station=>station.id===values.stationId))values.stationId='';render();},render,destroy(){destroyed=true;catalogController?.abort();clearArrival();invalidate();globalThis.removeEventListener?.('offline',lostContext);globalThis.removeEventListener?.('pagehide',lostContext);container.replaceChildren();}};
}
