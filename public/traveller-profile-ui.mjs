import {icon} from './icons.mjs';
import {travellerProfileMessages} from './traveller-profile-i18n.mjs';
import {normalizeTravellerProfile,readTravellerProfile,saveTravellerProfile,clearTravellerProfile} from './traveller-profiles.mjs';
const fields=['capacity','reserve','consumption','minimum','timeValue','maxExtra'];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** One deliberate local profile; opening, saving and reuse never discover providers. */
export function createTravellerProfile({buttons,dialog,getLanguage,getCurrent,onApply,onEditOptions,onFeedback}){
 let saved=readTravellerProfile(),candidate=null,statusKey='';
 const t=key=>travellerProfileMessages[getLanguage()==='fr'?'fr':'en'][key];
 const money=cents=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-IE',{style:'currency',currency:'EUR',maximumFractionDigits:2}).format(cents/100);
 function capture(){
  if(!candidate)return;
  const name=dialog.querySelector('[data-profile-name]');if(name)candidate.name=name.value;
  for(const key of fields){const field=dialog.querySelector(`[data-profile-energy="${key}"]`);if(field)candidate.vehicle.energy[key]=field.value;}
 }
 function summary(profile){
  const {party,vehicle,preferences:p}=profile;
  return `<div class="profile-facts"><span>${icon('users')}${escape(party.adults+party.children)} ${escape(t('travellers'))} · ${escape(party.rooms)} ${escape(t('rooms'))}</span><span>${icon(vehicle.kind==='ev'?'bolt':'car')}${escape(t(vehicle.kind))} · ${escape(p.maxDailyDrivingHours)} ${escape(t('daily'))}</span><span>${icon('wallet')}${escape(p.totalBudgetCents===null?t('noLimit'):t('tripBudget')+' · '+money(p.totalBudgetCents))}</span><span>${icon('bed')}${escape(t('night'))} · ${escape(money(p.overnightBudgetCents))}</span><span>${icon('food')}${escape(t(p.foodPreferences[0]??'any'))}</span>${p.requiredAmenities.length||p.requireEvCharging?`<span>${icon('check')}${escape([...p.requiredAmenities.map(key=>t(key)),...(p.requireEvCharging?[t('hotelCharging')]:[])].join(' · '))}</span>`:''}</div>`;
 }
 function energyReview(profile,open){
  const values=profile.vehicle.energy??{},unit=t(profile.vehicle.kind==='ev'?'kwh':'litres');
  if(!fields.some(key=>values[key]))return `<p class="field-note">${escape(t('energyMissing'))}</p>`;
  return `<details class="profile-energy-panel" data-profile-saved-energy ${open?'open':''}><summary>${icon(profile.vehicle.kind==='ev'?'bolt':'fuel')}<span>${escape(t('energy'))}</span>${icon('chevron')}</summary><dl class="profile-energy-review">${fields.filter(key=>values[key]).map(key=>`<div><dt>${escape(t(key))}</dt><dd>${escape(values[key])}${['capacity','reserve','consumption','minimum'].includes(key)?' '+escape(unit):key==='timeValue'?' €/h':' min'}</dd></div>`).join('')}</dl><p class="field-note">${escape(t('energyNote'))}</p></details>`;
 }
 function render(){
  const focused=dialog.contains(document.activeElement)?document.activeElement?.getAttribute('data-profile-energy')??(document.activeElement?.hasAttribute('data-profile-name')?'name':null):null;
  if(dialog.open)capture();
  for(const button of buttons){button.innerHTML=button.hasAttribute('data-profile-compact')?icon('users'):`${icon('users')}<span>${escape(saved?t('title')+' · '+saved.name:t('empty'))}</span>${icon('chevron')}`;button.title=saved?t('title')+' · '+saved.name:t('empty');
  button.setAttribute('aria-label',saved?t('title')+' · '+saved.name:t('empty'));}
  if(!candidate&&!saved)return;
  const savedEnergyOpen=dialog.querySelector('[data-profile-saved-energy]')?.open??false,energyOpen=dialog.querySelector('[data-profile-energy-panel]')?.open??false,saveOpen=dialog.querySelector('[data-profile-save-panel]')?.open??!saved;
  dialog.innerHTML=`<div class="panel-heading"><h2 id="traveller-profile-title">${escape(t('title'))}</h2><button type="button" class="round-button" data-profile-close aria-label="${escape(t('close'))}">${icon('close')}</button></div>${saved?`<article class="profile-saved"><div class="profile-identity">${icon(saved.vehicle.kind==='ev'?'bolt':'car')}<div><strong>${escape(saved.name)}</strong><small>${escape(t('local'))}</small></div></div>${summary(saved)}${energyReview(saved,savedEnergyOpen)}<p class="field-note">${escape(t('review'))}</p><div class="profile-actions"><button type="button" class="primary-button" data-profile-use>${icon('check')}${escape(t('use'))}</button><button type="button" class="text-button" data-profile-delete>${icon('close')}${escape(t('remove'))}</button></div></article>`:''}${candidate?`<details class="profile-save-panel" data-profile-save-panel ${saveOpen?'open':''}><summary>${icon('save')}<span>${escape(t('current'))}</span>${icon('chevron')}</summary><form data-profile-form><label for="traveller-profile-name">${escape(t('name'))}</label><input id="traveller-profile-name" data-profile-name type="text" maxlength="50" required autocomplete="off" value="${escape(candidate.name)}" placeholder="${escape(t('nameHint'))}">${summary(candidate)}<button type="button" class="secondary-button" data-profile-options>${icon('settings')}${escape(t('options'))}</button><details class="profile-energy-panel" data-profile-energy-panel ${energyOpen?'open':''}><summary>${icon(candidate.vehicle.kind==='ev'?'bolt':'fuel')}<span>${escape(t('energy'))}</span>${icon('chevron')}</summary><p class="field-note">${escape(t('optional'))}</p><div class="profile-energy-grid">${fields.map(key=>`<label for="profile-energy-${key}"><span>${escape(t(key))}${['capacity','reserve','consumption','minimum'].includes(key)?' · '+escape(t(candidate.vehicle.kind==='ev'?'kwh':'litres')):''}</span><input id="profile-energy-${key}" type="text" maxlength="14" inputmode="${key==='maxExtra'?'numeric':'decimal'}" data-profile-energy="${key}" value="${escape(candidate.vehicle.energy[key]??'')}"></label>`).join('')}</div></details><p class="field-note">${escape(t('energyNote'))}</p><button type="submit" class="primary-button" data-profile-save>${icon('save')}${escape(t('save'))}</button></form></details>`:`<button type="button" class="secondary-button" data-profile-options>${icon('settings')}${escape(t('options'))}</button>`}<p class="field-note profile-privacy">${icon('lock')}${escape(t('scope'))}</p><p data-profile-status role="status" aria-live="polite">${escape(statusKey?t(statusKey):'')}</p>`;
  if(focused)dialog.querySelector(focused==='name'?'[data-profile-name]':`[data-profile-energy="${focused}"]`)?.focus({preventScroll:true});
 }
 function open(){saved=readTravellerProfile();statusKey='';try{candidate=getCurrent();}catch{candidate=null;statusKey='invalid';if(!saved){onEditOptions();onFeedback(t('invalid'));return;}}if(candidate)candidate.name=saved?.name??'';dialog.replaceChildren();render();dialog.showModal();dialog.querySelector(saved?'[data-profile-use]':'[data-profile-name]')?.focus();}
 function submit(event){if(!event.target.matches('[data-profile-form]'))return;event.preventDefault();capture();let normalized;
  try{normalized=normalizeTravellerProfile(candidate);}catch{statusKey='invalid';render();return;}
  if(!saveTravellerProfile(normalized)){statusKey='storage';render();return;}
  saved=normalized;candidate=normalized;statusKey='';dialog.close();render();onFeedback(t('saved'));
 }
 function click(event){const node=event.target instanceof Element?event.target.closest('button'):null;if(!node)return;
  if(node.hasAttribute('data-profile-close'))dialog.close();
  else if(node.hasAttribute('data-profile-options')){dialog.close();onEditOptions();}
  else if(node.hasAttribute('data-profile-use')){
   const current=readTravellerProfile();if(current&&JSON.stringify(current)!==JSON.stringify(saved)){saved=current;statusKey='changed';render();return;}if(!current||onApply(current)!==true){statusKey='applyFailed';render();return;}
   saved=current;dialog.close();render();onFeedback(t('applied'));
  }else if(node.hasAttribute('data-profile-delete')){
   const current=readTravellerProfile();if(current&&JSON.stringify(current)!==JSON.stringify(saved)){saved=current;statusKey='changed';render();return;}if(!clearTravellerProfile()){statusKey='deleteFailed';render();return;}saved=null;statusKey='';dialog.close();render();onFeedback(t('deleted'));
  }
 }
 for(const button of buttons)button.addEventListener('click',open);dialog.addEventListener('submit',submit);dialog.addEventListener('click',click);render();
 return {render,destroy(){for(const button of buttons)button.removeEventListener('click',open);dialog.removeEventListener('submit',submit);dialog.removeEventListener('click',click);dialog.close();}};
}
