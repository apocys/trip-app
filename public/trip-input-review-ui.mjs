import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {tripInputReview,prepareTripInputReview,TRIP_REVIEW_ENERGY_FIELDS} from './trip-input-review.mjs';
import {tripInputReviewMessages} from './trip-input-review-i18n.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const key=value=>JSON.stringify(value);
const startFields=['initial','priorContinuous','priorDaily'];

/** Local declarations only. Each explicit opening captures its planning purpose.
 * Host controllers own readiness, requests, assessment, review cards and Apply. */
export function createTripInputReview({container,dialog,getLanguage,getInput,getAutomaticState=()=>({ready:false,reason:'road'}),getFreshState=()=>({ready:false,reason:'inputs'}),onFreshContinue=()=>{},getGuard=()=>/** @type {any} */(''),onSave,onFindOptions=()=>{},onEdit=(_panel,_path=null)=>{},onProfile=null}) {
 let captured=null,capturedKey='',guard='',values=null,errors=[],status='',vehicleOpen=false,expiryTimer=null,destroyed=false,returnFocus=null,purpose='retained',captureId=0,captureRevoked=false;
 const language=()=>getLanguage()==='fr'?'fr':'en',t=name=>tripInputReviewMessages[language()][name]??'',online=()=>globalThis.navigator?.onLine!==false;
 const read=()=>{try{return getInput();}catch{return null;}};
 const planningState=()=>{try{return (purpose==='fresh'?getFreshState():getAutomaticState())??{ready:false,reason:'inputs'};}catch{return {ready:false,reason:'inputs'};}};
 const review=input=>tripInputReview(input,{online:online()});
 function captureFields(){
  if(!values)return;
  for(const node of dialog.querySelectorAll('[data-trip-review-field]')){
   const name=node.getAttribute('data-trip-review-field');if(name==='departureTime')values.departureTime=node.value;else if(TRIP_REVIEW_ENERGY_FIELDS.includes(name))values.energy[name]=node.value;
  }
  vehicleOpen=dialog.querySelector('[data-trip-review-vehicle]')?.open??vehicleOpen;
 }
 function current(){return !captureRevoked&&captured&&key(read())===capturedKey&&key(getGuard())===guard;}
 function externalChecks(result){
  const checks=[];
  const timing=path=>path.startsWith('schedule.')||path.endsWith('.breakMinutes')||path.endsWith('.nextDepartureLocal');
  if(result.fields.some(timing))checks.push({panel:'timing',path:result.fields.find(timing)});
  if(result.fields.some(path=>!TRIP_REVIEW_ENERGY_FIELDS.includes(path)&&path!=='departureTime'&&path!=='tripBudget'&&path!=='joint'&&!timing(path)))checks.push({panel:'energy',path:result.fields.find(path=>path.startsWith('stop.')||path.startsWith('destinationWindow.'))});
  if(result.fields.includes('tripBudget'))checks.push({panel:'trip',path:'tripBudget'});
  return checks;
 }
 function render(){
  if(destroyed)return;
  const input=read();
  container.hidden=!input?.snapshot;container.classList.add('trip-input-checks');
  const entry=container.hidden?'':`<button type="button" class="trip-review-entry" data-trip-review-open>${icon('check')}<span><b>${escape(t('entry'))}</b><small>${escape(t('entryNote'))}</small></span>${icon('chevron')}</button>`;
  if(container.innerHTML!==entry)container.innerHTML=entry;
  if(!dialog.open||!captured)return;
  const result=review(input);
  const focused=/** @type {HTMLInputElement|null} */(dialog.contains(globalThis.document?.activeElement)?globalThis.document.activeElement:null),focusKey=focused?.getAttribute('data-trip-review-field'),selection=typeof focused?.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
  captureFields();
  const stale=!current(),blocked=stale||result.status==='blocked',automatic=planningState(),unit=t(captured.kind==='ev'?'kwh':'litres');
  const field=(name)=>{
   const time=name==='departureTime',value=time?values.departureTime:values.energy[name]??'',suffix=['initial','capacity','reserve','consumption','minimum'].includes(name)?unit:['priorContinuous','priorDaily'].includes(name)?t('minutes'):'';
   return `<label for="trip-review-${name}"><span>${escape(t(name))}${suffix?' · '+escape(suffix):''}</span><input id="trip-review-${name}" data-trip-review-field="${name}" type="${time?'time':'text'}" ${time?'step="60"':`inputmode="${['priorContinuous','priorDaily','minimumBreak','minimumOvernight','maxExtra'].includes(name)?'numeric':'decimal'}" maxlength="16"`} value="${escape(value)}" ${name==='maxExtra'?`placeholder="${escape(t('optional'))}"`:''} ${errors.includes(name)?'aria-invalid="true"':''} ${blocked?'disabled':''}></label>`;
  };
  const otherFields=TRIP_REVIEW_ENERGY_FIELDS.filter(name=>!startFields.includes(name)),needsVehicle=result.fields.some(path=>otherFields.includes(path));
  const remaining=externalChecks(result),autoReason=!automatic.ready&&!['inputs','ready'].includes(automatic.reason)?automatic.reason:'';
  if(autoReason&&!remaining.some(row=>row.panel===autoReason))remaining.push({panel:autoReason,path:null});
  const notice=status||(stale?'changed':result.status==='blocked'?result.reason==='offline'?'offline':'source':'');
  const date=captured.context?.departureDate??'',party=captured.context?.party,people=Number(party?.adults??0)+Number(party?.children??0);
  dialog.innerHTML=`<form data-trip-review-form novalidate><div class="trip-review-heading"><div>${icon(captured.kind==='ev'?'bolt':'car')}<h2 id="trip-input-review-title">${escape(t('title'))}</h2></div><button class="round-button" type="button" data-trip-review-close aria-label="${escape(t('close'))}">${icon('close')}</button></div><div class="trip-review-body"><p class="trip-review-intro">${escape(t('intro'))}</p><ul class="trip-review-route"><li>${icon('car')}<span>${escape(humanPlaceLabel(captured.snapshot?.origin?.label,''))}</span></li><li>${icon('pin')}<span>${escape(humanPlaceLabel(captured.snapshot?.destination?.label,''))}</span></li></ul><button type="button" class="trip-review-context" data-trip-review-edit="trip">${icon('clock')}<span>${escape(date)} · ${escape(captured.context?.schedule?.timeZone??'')} · ${icon('users')}${escape(people)}</span>${icon('chevron')}</button><fieldset class="trip-review-start"><legend>${icon('clock')}${escape(t('start'))}</legend><div class="trip-review-grid">${field('departureTime')}${startFields.map(field).join('')}</div></fieldset><details class="trip-review-vehicle" data-trip-review-vehicle ${vehicleOpen||needsVehicle?'open':''}><summary>${icon(captured.kind==='ev'?'bolt':'fuel')}<span>${escape(t('vehicle'))}</span>${icon('chevron')}</summary><div class="trip-review-grid">${otherFields.map(field).join('')}</div></details>${remaining.length?`<div class="trip-review-remaining" data-trip-review-remaining><b>${escape(t('remaining'))}</b>${remaining.map(row=>`<button type="button" class="secondary-button" data-trip-review-edit="${escape(row.panel)}" ${row.path?`data-trip-review-path="${escape(row.path)}"`:''}>${icon(['fuel','charging'].includes(row.panel)?row.panel==='fuel'?'fuel':'bolt':row.panel==='nights'?'bed':row.panel==='timing'?'clock':'settings')}${escape(t(row.panel))}${icon('chevron')}</button>`).join('')}</div>`:''}${typeof onProfile==='function'?`<button class="text-button" type="button" data-trip-review-profile>${icon('users')}${escape(t('useProfile'))}</button>`:''}<p class="trip-review-note">${escape(t('noSearch'))}</p></div><footer class="trip-review-footer"><p role="status" aria-live="polite" data-trip-review-status>${escape(notice?t(notice):result.status==='reviewable'?t('ready'):'')}</p><button type="submit" class="primary-button" data-trip-review-submit ${blocked||automatic.busy?'disabled':''}>${icon('route')}${escape(t(purpose==='fresh'?'freshContinue':'continue'))}</button><div class="trip-review-secondary"><button type="button" class="text-button" data-trip-review-edit="energy">${icon('settings')}${escape(t('customize'))}</button><button type="button" class="text-button" data-trip-review-close>${escape(t('cancel'))}</button></div><p class="trip-review-note">${escape(t('scope'))}</p></footer></form>`;
  if(focusKey){const node=dialog.querySelector(`[data-trip-review-field="${focusKey}"]`);node?.focus({preventScroll:true});if(selection&&node?.type!=='time')node?.setSelectionRange?.(...selection);}
  clearTimeout(expiryTimer);if(!blocked&&Number.isFinite(result.expiry))expiryTimer=setTimeout(()=>render(),Math.max(1,Math.min(2147483647,result.expiry-Date.now()+1)));
 }
 function close(){captureId++;purpose='retained';clearTimeout(expiryTimer);dialog.close();captured=null;values=null;errors=[];status='';(returnFocus?.isConnected?returnFocus:container.querySelector('[data-trip-review-open]'))?.focus?.({preventScroll:true});returnFocus=null;}
 function open({purpose:requestedPurpose='retained'}={}){
  if(destroyed)return;captured=read();if(!captured)return;captureRevoked=false;
  captureId++;purpose=requestedPurpose==='fresh'?'fresh':'retained';
  captured=structuredClone(captured);capturedKey=key(captured);guard=key(getGuard());values={energy:Object.fromEntries(TRIP_REVIEW_ENERGY_FIELDS.map(name=>[name,captured.draft?.[name]??''])),departureTime:captured.context?.schedule?.departureTime??''};errors=[];status='';vehicleOpen=false;
  returnFocus=globalThis.document?.activeElement;dialog.replaceChildren();dialog.showModal();render();dialog.querySelector('[data-trip-review-field="departureTime"]')?.focus();
 }
 function submit(event){
  event.preventDefault();captureFields();
  const submittedId=captureId,submittedPurpose=purpose;
  if(!current()){status='changed';render();return;}
  let prepared;
  try{prepared=prepareTripInputReview(captured,values,{online:online()});}
  catch(error){errors=Array.isArray(error.fields)?error.fields:[];status=error.message==='offline'?'offline':error.message==='source'?'source':'invalid';render();dialog.querySelector('[aria-invalid="true"]')?.focus();return;}
  if(!current()){status='changed';render();return;}
  if(!Number.isFinite(prepared.review.expiry)||prepared.review.expiry<=Date.now()){status='source';render();return;}
  if(onSave(prepared,structuredClone(captured))!==true){status='changed';render();return;}
  if(submittedId!==captureId||!dialog.open)return;
  captured=structuredClone(read());capturedKey=key(captured);guard=key(getGuard());values={energy:Object.fromEntries(TRIP_REVIEW_ENERGY_FIELDS.map(name=>[name,captured.draft[name]??''])),departureTime:captured.context.schedule.departureTime??''};errors=[];
  const automatic=planningState();
  if(submittedId!==captureId||!dialog.open)return;
  if(!current()){status='changed';render();return;}
  if(!online()){status='offline';render();return;}
  const result=review(captured);
  if(result.status==='blocked'||!Number.isFinite(result.expiry)||result.expiry<=Date.now()){status=result.reason==='offline'?'offline':'source';render();return;}
  if(result.status==='reviewable'&&automatic.ready===true&&automatic.busy!==true){close();if(submittedPurpose==='fresh')onFreshContinue();else onFindOptions();return;}
  status='saved';render();dialog.querySelector('[data-trip-review-remaining] button')?.focus();
 }
 function click(event){
  const button=event.target instanceof Element?event.target.closest('button'):null;if(!button||button.disabled)return;
  if(button.hasAttribute('data-trip-review-open'))open();
  else if(button.hasAttribute('data-trip-review-close'))close();
  else if(button.hasAttribute('data-trip-review-profile')){const requestedPurpose=purpose;close();onProfile?.({purpose:requestedPurpose});}
  else if(button.hasAttribute('data-trip-review-edit')){const panel=button.getAttribute('data-trip-review-edit'),path=button.getAttribute('data-trip-review-path');close();onEdit(panel,path);}
 }
 const input=event=>{const field=event.target;if(field?.hasAttribute('data-trip-review-field')){field.removeAttribute('aria-invalid');errors=errors.filter(name=>name!==field.getAttribute('data-trip-review-field'));status='';}};
 const cancel=event=>{event.preventDefault();close();},boundary=()=>{if(dialog.open)render();};
 container.addEventListener('click',click);dialog.addEventListener('click',click);dialog.addEventListener('submit',submit);dialog.addEventListener('input',input);dialog.addEventListener('cancel',cancel);globalThis.addEventListener?.('offline',boundary);globalThis.addEventListener?.('online',boundary);render();
 return {open,render,revokeContext(){if(destroyed||!captured)return;captureRevoked=true;captureId++;status='changed';clearTimeout(expiryTimer);const submit=dialog.querySelector('[data-trip-review-submit]');if(submit)submit.disabled=true;},destroy(){destroyed=true;captureId++;purpose='retained';clearTimeout(expiryTimer);container.removeEventListener('click',click);dialog.removeEventListener('click',click);dialog.removeEventListener('submit',submit);dialog.removeEventListener('input',input);dialog.removeEventListener('cancel',cancel);globalThis.removeEventListener?.('offline',boundary);globalThis.removeEventListener?.('online',boundary);dialog.close();container.replaceChildren();}};
}
