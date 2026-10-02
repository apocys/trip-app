import {icon} from './icons.mjs';
import {breakReminderMessages} from './break-reminder-i18n.mjs';

const presets=[15,30,60,90];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/** Accept whole user-entered minutes, never round or interpret scientific notation. */
export function parseBreakReminderMinutes(value){
 const raw=String(value??'').trim();
 if(!/^\d+$/.test(raw))return null;
 const minutes=Number(raw);
 return Number.isSafeInteger(minutes)&&minutes>=1&&minutes<=1440?minutes:null;
}

/** Local OS work starts only from the form's deliberate submit event. */
export function createBreakReminder({dialog,getLanguage,schedule,onScheduled=result=>{},canSchedule=()=>true}){
 let draft='30',status='',pending=false,externalBusy=false,destroyed=false,opening=0,opener=null;
 const document=dialog.ownerDocument??globalThis.document;
 const lifecycle=document?.defaultView??globalThis;
 const t=key=>breakReminderMessages[getLanguage()==='fr'?'fr':'en'][key];
 const locked=()=>pending||externalBusy;
 function validate(input){
  const valid=parseBreakReminderMinutes(draft)!==null;
  input?.setCustomValidity(valid?'':t('invalid'));
  input?.setAttribute('aria-invalid',String(!valid));
  return valid;
 }
 function render(){
  if(destroyed)return;
  const focused=document?.activeElement;
  const focusKey=focused&&dialog.contains(focused)?focused.getAttribute('data-break-reminder-focus'):null;
  dialog.classList.add('break-reminder');
  dialog.setAttribute('aria-labelledby','break-reminder-title');
  dialog.setAttribute('aria-describedby','break-reminder-hint');
  dialog.innerHTML=`<form data-break-reminder-form><header class="break-reminder-heading"><span class="break-reminder-symbol">${icon('coffee')}</span><div><small>Miloroute</small><h2 id="break-reminder-title">${escape(t('title'))}</h2></div><button type="button" class="break-reminder-close" data-break-reminder-cancel data-break-reminder-focus="close" aria-label="${escape(t('cancel'))}">${icon('close')}</button></header><fieldset ${locked()?'disabled':''}><legend>${escape(t('in'))}</legend><div class="break-reminder-presets">${presets.map(minutes=>`<button type="button" data-break-reminder-preset="${minutes}" data-break-reminder-focus="preset-${minutes}" aria-pressed="${parseBreakReminderMinutes(draft)===minutes}">${minutes}<span> min</span></button>`).join('')}</div><label class="break-reminder-custom" for="break-reminder-minutes"><span>${icon('clock')}${escape(t('minutes'))}</span><input id="break-reminder-minutes" type="number" inputmode="numeric" min="1" max="1440" step="1" required value="${escape(draft)}" data-break-reminder-minutes data-break-reminder-focus="minutes" aria-describedby="break-reminder-status"></label></fieldset><p id="break-reminder-hint" class="break-reminder-hint">${escape(t('hint'))}</p><p id="break-reminder-status" class="break-reminder-status" role="status" aria-live="polite">${escape(status?t(status):'')}</p><footer class="break-reminder-actions"><button type="button" data-break-reminder-cancel data-break-reminder-focus="cancel">${escape(t('cancel'))}</button><button type="submit" class="break-reminder-submit" data-break-reminder-focus="submit" ${locked()?'disabled':''}>${icon('bell')}${escape(t(locked()?'pending':'submit'))}</button></footer></form>`;
  validate(dialog.querySelector('[data-break-reminder-minutes]'));
  if(focusKey&&!locked())dialog.querySelector(`[data-break-reminder-focus="${focusKey}"]`)?.focus({preventScroll:true});
 }
 function close(restoreFocus=true){
  if(destroyed)return;
  opening++;
  const previous=opener;opener=null;
  if(dialog.open)dialog.close();
  const visible=previous&&!previous.hidden&&previous.isConnected!==false&&(!previous.getClientRects||previous.getClientRects().length>0);
  if(restoreFocus&&visible)previous.focus({preventScroll:true});
 }
 function open(){
  if(destroyed||dialog.open)return;
  opening++;status='';opener=document?.activeElement??null;
  render();dialog.showModal();
  dialog.querySelector('[data-break-reminder-minutes]')?.focus({preventScroll:true});
 }
 function onInput(event){
  if(locked()||!event.target?.hasAttribute?.('data-break-reminder-minutes'))return;
  draft=event.target.value;status='';validate(event.target);
  const statusNode=dialog.querySelector('#break-reminder-status');if(statusNode)statusNode.textContent='';
  for(const button of dialog.querySelectorAll('[data-break-reminder-preset]'))button.setAttribute('aria-pressed',String(parseBreakReminderMinutes(draft)===Number(button.getAttribute('data-break-reminder-preset'))));
 }
 function onClick(event){
  const button=event.target?.closest?.('button');if(!button||!dialog.contains(button))return;
  if(button.hasAttribute('data-break-reminder-cancel')){close();return;}
  if(locked()||!button.hasAttribute('data-break-reminder-preset'))return;
  const minutes=Number(button.getAttribute('data-break-reminder-preset'));
  if(!presets.includes(minutes))return;
  draft=String(minutes);status='';render();
  dialog.querySelector(`[data-break-reminder-preset="${minutes}"]`)?.focus({preventScroll:true});
 }
 function finish(result,token){
  pending=false;
  if(destroyed)return;
  const outcome=result?.status;
  if(outcome==='scheduled'){
   if(token===opening&&dialog.open)close();
   else if(dialog.open)render();
   onScheduled(result);
  }else if(token===opening&&dialog.open){
   status=['denied','unsupported','busy','cancelled','invalid'].includes(outcome)?outcome:'failed';render();
  }else if(dialog.open)render();
 }
 function onSubmit(event){
  event.preventDefault();
  if(destroyed||!dialog.open||locked())return;
  const input=dialog.querySelector('[data-break-reminder-minutes]');
  if(!validate(input)){status='invalid';render();dialog.querySelector('[data-break-reminder-minutes]')?.reportValidity();return;}
  if(!canSchedule()){status='unsupported';render();return;}
  const token=opening,delaySeconds=parseBreakReminderMinutes(draft)*60;
  pending=true;status='pending';
  let result;
  try{result=schedule({title:'Miloroute',body:t('body'),delaySeconds});}catch{result={status:'failed'};}
  render();
  Promise.resolve(result).then(value=>finish(value,token),()=>finish({status:'failed'},token));
 }
 const onCancel=event=>{event.preventDefault();close();};
 const onClose=()=>{if(!dialog.open){opening++;opener=null;}};
 const onPageHide=()=>close(false);
 dialog.addEventListener('input',onInput);dialog.addEventListener('click',onClick);dialog.addEventListener('submit',onSubmit);dialog.addEventListener('cancel',onCancel);dialog.addEventListener('close',onClose);
 lifecycle.addEventListener?.('pagehide',onPageHide);
 render();
 return {open,render,close,setBusy(value){externalBusy=Boolean(value);render();},destroy(){close(false);destroyed=true;dialog.removeEventListener('input',onInput);dialog.removeEventListener('click',onClick);dialog.removeEventListener('submit',onSubmit);dialog.removeEventListener('cancel',onCancel);dialog.removeEventListener('close',onClose);lifecycle.removeEventListener?.('pagehide',onPageHide);}};
}
