import {icon} from './icons.mjs';
import {travellerProfileMessages} from './traveller-profile-i18n.mjs';
import {normalizeTravellerProfile,readTravellerProfile,saveTravellerProfile,clearTravellerProfile} from './traveller-profiles.mjs';
import {defaultMealPreferences} from './meal-agenda.mjs';
import {CHARGING_CONNECTORS,CHARGING_POWER_FILTERS} from './charging-search.mjs';
const fields=['capacity','reserve','consumption','minimum','timeValue','maxExtra'];
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** One deliberate local profile; opening, saving and reuse never discover providers. */
export function createTravellerProfile({buttons,dialog,getLanguage,getCurrent,onApply,onEditOptions,onFeedback,isVehicleConfirmed=()=>true,getDraftContext=()=>''}){
 let retainedCandidate=null,retainedContext=null,vehicleReviewed=true;
 let saved=readTravellerProfile(),candidate=null,statusKey='',onApplied=null,generation=0,destroyed=false;
 const clearContinuation=()=>{onApplied=null;generation++;};
 const retain=()=>{capture();if(candidate)retainedCandidate=structuredClone(candidate);};
 const close=()=>{retain();clearContinuation();dialog.close();};
 const t=key=>travellerProfileMessages[getLanguage()==='fr'?'fr':'en'][key];
 const money=cents=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-IE',{style:'currency',currency:'EUR',maximumFractionDigits:2}).format(cents/100);
 function capture(){
  if(!candidate)return;
  const kind=dialog.querySelector('[data-profile-kind]'),changedVehicle=Boolean(kind?.value&&kind.value!==candidate.vehicle.kind);if(kind?.value){vehicleReviewed=true;if(changedVehicle)candidate.vehicle={kind:kind.value,energy:{}};}
  const name=dialog.querySelector('[data-profile-name]');if(name)candidate.name=name.value;
  for(const key of changedVehicle?[]:fields){const field=dialog.querySelector(`[data-profile-energy="${key}"]`);if(field){candidate.vehicle.energy??={};candidate.vehicle.energy[key]=field.value;}}
  for(const {key,path,initial}of [{key:'meals',path:'mealPreferences',initial:()=>defaultMealPreferences()},{key:'rest',path:'driverRest',initial:()=>({minimumBreakMinutes:null,minimumOvernightRestMinutes:null})},{key:'charging',path:'charging',initial:()=>({connector:'any',minPowerKw:0})}]){
   const toggle=dialog.querySelector(`[data-profile-default-enabled="${key}"]`),owner=key==='charging'?candidate.vehicle:candidate;
   if(toggle&&!(changedVehicle&&key==='charging')){if(toggle.checked){owner[path]??=initial();}else delete owner[path];}
  }
  const read=key=>dialog.querySelector(`[data-profile-default="${key}"]`)?.value;
  const grade=read('fuelGrade');if(grade!==undefined&&!changedVehicle){if(grade)candidate.vehicle.fuelGrade=grade;else delete candidate.vehicle.fuelGrade;}
  const meals=candidate.mealPreferences;
  if(meals){const minimum=read('meal.minimumMinutes');if(minimum!==undefined)meals.minimumMinutes=/^\d{1,3}$/.test(minimum)?Number(minimum):NaN;for(const meal of ['lunch','dinner'])for(const key of ['mode','start','end']){const value=read(`meal.${meal}.${key}`);if(value!==undefined)meals[meal][key]=value;}}
  if(candidate.vehicle.charging){const connector=read('charging.connector'),power=read('charging.minPowerKw');if(connector!==undefined)candidate.vehicle.charging.connector=connector;if(power!==undefined)candidate.vehicle.charging.minPowerKw=Number(power);}
  if(candidate.driverRest)for(const key of ['minimumBreakMinutes','minimumOvernightRestMinutes']){const raw=read(`rest.${key}`);if(raw!==undefined){const value=raw.trim();candidate.driverRest[key]=value===''?null:/^\d{1,4}$/.test(value)?Number(value):NaN;}}
 }
 function summary(profile,unknownVehicle=false){
  const {party,vehicle,preferences:p}=profile;
  return `<div class="profile-facts"><span>${icon('users')}${escape(party.adults+party.children)} ${escape(t('travellers'))} · ${escape(party.rooms)} ${escape(t('rooms'))}</span><span>${icon(vehicle.kind==='ev'?'bolt':'car')}${escape(t(unknownVehicle?'unknown':vehicle.kind))} · ${escape(p.maxDailyDrivingHours)} ${escape(t('daily'))}</span><span>${icon('wallet')}${escape(p.totalBudgetCents===null?t('noLimit'):t('tripBudget')+' · '+money(p.totalBudgetCents))}</span><span>${icon('bed')}${escape(t('night'))} · ${escape(money(p.overnightBudgetCents))}</span><span>${icon('food')}${escape(t(p.foodPreferences[0]??'any'))}</span>${p.requiredAmenities.length||p.requireEvCharging?`<span>${icon('check')}${escape([...p.requiredAmenities.map(key=>t(key)),...(p.requireEvCharging?[t('hotelCharging')]:[])].join(' · '))}</span>`:''}</div>`;
 }
 function energyReview(profile,open){
  const values=profile.vehicle.energy??{},unit=t(profile.vehicle.kind==='ev'?'kwh':'litres');
  if(!fields.some(key=>values[key]))return `<p class="field-note">${escape(t('energyMissing'))}</p>`;
  return `<details class="profile-energy-panel" data-profile-saved-energy ${open?'open':''}><summary>${icon(profile.vehicle.kind==='ev'?'bolt':'fuel')}<span>${escape(t('energy'))}</span>${icon('chevron')}</summary><dl class="profile-energy-review">${fields.filter(key=>values[key]).map(key=>`<div><dt>${escape(t(key))}</dt><dd>${escape(values[key])}${['capacity','reserve','consumption','minimum'].includes(key)?' '+escape(unit):key==='timeValue'?' €/h':' min'}</dd></div>`).join('')}</dl><p class="field-note">${escape(t('energyNote'))}</p></details>`;
 }
 function defaultsReview(profile,open){
  const rows=[],line=(key,value)=>rows.push(`<div><dt>${escape(t(key))}</dt><dd>${escape(value)}</dd></div>`),minutes=value=>value===null?t('unknown'):`${value} ${t('minutes')}`;
  if(profile.vehicle.fuelGrade)line('fuelGrade',profile.vehicle.fuelGrade);
  if(profile.vehicle.charging){line('connector',t('connector-'+profile.vehicle.charging.connector));line('power',profile.vehicle.charging.minPowerKw?`≥ ${profile.vehicle.charging.minPowerKw} kW`:t('anyPower'));}
  if(profile.mealPreferences){for(const key of ['lunch','dinner']){const meal=profile.mealPreferences[key];line(key,meal.mode==='skip'?t('mode-skip'):`${meal.start}–${meal.end} · ${t('mode-'+meal.mode)}`);}line('mealMinimum',minutes(profile.mealPreferences.minimumMinutes));}
  if(profile.driverRest)for(const key of ['minimumBreakMinutes','minimumOvernightRestMinutes'])line(key,minutes(profile.driverRest[key]));
  return rows.length?`<details class="profile-energy-panel profile-defaults-panel" data-profile-saved-defaults ${open?'open':''}><summary>${icon('settings')}<span>${escape(t('defaults'))}</span>${icon('chevron')}</summary><dl class="profile-energy-review profile-defaults-review">${rows.join('')}</dl><p class="field-note">${escape(t('defaultsNote'))}</p></details>`:'';
 }
 function defaultsEditor(profile,open){
  const meals=profile.mealPreferences??defaultMealPreferences(),rest=profile.driverRest??{minimumBreakMinutes:null,minimumOvernightRestMinutes:null},charging=profile.vehicle.charging??{connector:'any',minPowerKw:0};
  const toggle=(key,label,checked)=>`<label class="profile-default-toggle"><input type="checkbox" data-profile-default-enabled="${key}" ${checked?'checked':''}><span>${escape(t(label))}</span></label>`;
  const input=(path,key,value,type='text',disabled=false,attributes='')=>`<label for="profile-default-${path}"><span>${escape(t(key))}</span><input id="profile-default-${path}" data-profile-default="${path}" type="${type}" value="${escape(value)}" ${disabled?'disabled':''} ${attributes}></label>`;
  const select=(path,key,value,options,disabled=false)=>`<label for="profile-default-${path}"><span>${escape(t(key))}</span><select id="profile-default-${path}" data-profile-default="${path}" ${disabled?'disabled':''}>${options.map(([id,label])=>`<option value="${escape(id)}" ${String(value)===String(id)?'selected':''}>${escape(label)}</option>`).join('')}</select></label>`;
  const fuel=profile.vehicle.kind==='ev'?'':`<div class="profile-default-grid">${select('fuelGrade','fuelGrade',profile.vehicle.fuelGrade??'',[['',t('notSaved')],...(profile.vehicle.kind==='diesel'?['Gazole']:['E10','E85','SP95','SP98']).map(grade=>[grade,grade])])}</div>`;
  const ev=profile.vehicle.kind!=='ev'?'':`${toggle('charging','saveCharging',Boolean(profile.vehicle.charging))}<div class="profile-default-grid">${select('charging.connector','connector',charging.connector,CHARGING_CONNECTORS.map(key=>[key,t('connector-'+key)]),!profile.vehicle.charging)}${select('charging.minPowerKw','power',charging.minPowerKw,CHARGING_POWER_FILTERS.map(power=>[power,power?`≥ ${power} kW`:t('anyPower')]),!profile.vehicle.charging)}</div>`;
  const mealFields=['lunch','dinner'].map(key=>`<fieldset class="profile-default-group"><legend>${escape(t(key))}</legend><div class="profile-default-grid">${select(`meal.${key}.mode`,'mealMode',meals[key].mode,['suggest','packed','skip'].map(mode=>[mode,t('mode-'+mode)]),!profile.mealPreferences)}${input(`meal.${key}.start`,'windowStart',meals[key].start,'time',!profile.mealPreferences,'step="60"')}${input(`meal.${key}.end`,'windowEnd',meals[key].end,'time',!profile.mealPreferences,'step="60"')}</div></fieldset>`).join('');
  return `<details class="profile-energy-panel profile-defaults-panel" data-profile-defaults-panel ${open?'open':''}><summary>${icon('settings')}<span>${escape(t('defaults'))}</span>${icon('chevron')}</summary>${fuel}${ev}${toggle('meals','saveMeals',Boolean(profile.mealPreferences))}${mealFields}<div class="profile-default-grid">${input('meal.minimumMinutes','mealMinimum',meals.minimumMinutes,'text',!profile.mealPreferences,'inputmode="numeric" maxlength="3"')}</div>${toggle('rest','saveRest',Boolean(profile.driverRest))}<div class="profile-default-grid">${['minimumBreakMinutes','minimumOvernightRestMinutes'].map(key=>input(`rest.${key}`,key,rest[key]??'','text',!profile.driverRest,'inputmode="numeric" maxlength="4"')).join('')}</div><p class="field-note">${escape(t('optional'))}. ${escape(t('defaultsNote'))}</p></details>`;
 }
 function render(skipCapture=false){
  const focusAttributes=['data-profile-energy','data-profile-default','data-profile-default-enabled','data-profile-name'];
  const focused=dialog.contains(document.activeElement)?focusAttributes.find(key=>document.activeElement?.hasAttribute(key)):null,focusValue=focused?document.activeElement.getAttribute(focused):null;
  if(dialog.open&&!skipCapture)capture();
  for(const button of buttons){button.innerHTML=button.hasAttribute('data-profile-compact')?icon('users'):`${icon('users')}<span>${escape(saved?t('title')+' · '+saved.name:t('empty'))}</span>${icon('chevron')}`;button.title=saved?t('title')+' · '+saved.name:t('empty');
  button.setAttribute('aria-label',saved?t('title')+' · '+saved.name:t('empty'));}
  if(!candidate&&!saved)return;
  const savedEnergyOpen=dialog.querySelector('[data-profile-saved-energy]')?.open??false,energyOpen=dialog.querySelector('[data-profile-energy-panel]')?.open??false,saveOpen=dialog.querySelector('[data-profile-save-panel]')?.open??!saved,savedDefaultsOpen=dialog.querySelector('[data-profile-saved-defaults]')?.open??false,defaultsOpen=dialog.querySelector('[data-profile-defaults-panel]')?.open??false;
  dialog.innerHTML=`<div class="panel-heading"><h2 id="traveller-profile-title">${escape(t('title'))}</h2><button type="button" class="round-button" data-profile-close aria-label="${escape(t('close'))}">${icon('close')}</button></div>${saved?`<article class="profile-saved"><div class="profile-identity">${icon(saved.vehicle.kind==='ev'?'bolt':'car')}<div><strong>${escape(saved.name)}</strong><small>${escape(t('local'))}</small></div></div>${summary(saved)}${energyReview(saved,savedEnergyOpen)}${defaultsReview(saved,savedDefaultsOpen)}<p class="field-note">${escape(t('review'))}</p><div class="profile-actions"><button type="button" class="primary-button" data-profile-use>${icon('check')}${escape(t('use'))}</button><button type="button" class="text-button" data-profile-delete>${icon('close')}${escape(t('remove'))}</button></div></article>`:''}${candidate?`<details class="profile-save-panel" data-profile-save-panel ${saveOpen?'open':''}><summary>${icon('save')}<span>${escape(t('current'))}</span>${icon('chevron')}</summary><form data-profile-form>${!vehicleReviewed?`<label for="profile-kind">${getLanguage()==='fr'?'Véhicule · requis pour enregistrer le profil':'Vehicle · required only to save the profile'}</label><select id="profile-kind" data-profile-kind required><option value="">${getLanguage()==='fr'?'Choisir plus tard':'Choose later'}</option>${['petrol','diesel','ev'].map(kind=>`<option value="${kind}">${escape(t(kind))}</option>`).join('')}</select>`:''}<label for="traveller-profile-name">${escape(t('name'))}</label><input id="traveller-profile-name" data-profile-name type="text" maxlength="50" required autocomplete="off" value="${escape(candidate.name)}" placeholder="${escape(t('nameHint'))}">${summary(candidate,!vehicleReviewed)}<button type="button" class="secondary-button" data-profile-options>${icon('settings')}${escape(t('options'))}</button><details class="profile-energy-panel" data-profile-energy-panel ${energyOpen?'open':''}><summary>${icon(candidate.vehicle.kind==='ev'?'bolt':'fuel')}<span>${escape(t('energy'))}</span>${icon('chevron')}</summary><p class="field-note">${escape(t('optional'))}</p><div class="profile-energy-grid">${fields.map(key=>`<label for="profile-energy-${key}"><span>${escape(t(key))}${['capacity','reserve','consumption','minimum'].includes(key)?' · '+escape(t(candidate.vehicle.kind==='ev'?'kwh':'litres')):''}</span><input id="profile-energy-${key}" type="text" maxlength="14" inputmode="${key==='maxExtra'?'numeric':'decimal'}" data-profile-energy="${key}" value="${escape(candidate.vehicle.energy?.[key]??'')}"></label>`).join('')}</div></details><p class="field-note">${escape(t('energyNote'))}</p>${defaultsEditor(candidate,defaultsOpen)}<button type="submit" class="primary-button" data-profile-save>${icon('save')}${escape(t('save'))}</button></form></details>`:`<button type="button" class="secondary-button" data-profile-options>${icon('settings')}${escape(t('options'))}</button>`}<p class="field-note profile-privacy">${icon('lock')}${escape(t('scope'))}</p><p data-profile-status role="status" aria-live="polite">${escape(statusKey?t(statusKey):'')}</p>`;
  if(focused)dialog.querySelector(focused==='data-profile-name'?'[data-profile-name]':`[${focused}="${escape(focusValue)}"]`)?.focus({preventScroll:true});
 }
 function open(options={}){if(destroyed)return;clearContinuation();onApplied=typeof options?.onApplied==='function'?options.onApplied:null;saved=readTravellerProfile();statusKey='';try{const current=getCurrent(),context=JSON.stringify([current,getDraftContext()]);if(retainedContext!==context)retainedCandidate=null;if(!retainedCandidate)vehicleReviewed=isVehicleConfirmed();retainedContext=context;candidate=retainedCandidate?structuredClone(retainedCandidate):current;}catch{candidate=null;statusKey='invalid';if(!saved){clearContinuation();onEditOptions();onFeedback(t('invalid'));return;}}if(candidate&&!retainedCandidate)candidate.name=saved?.name??'';dialog.replaceChildren();render();dialog.showModal();dialog.querySelector(saved?'[data-profile-use]':'[data-profile-name]')?.focus();}
 function submit(event){if(!event.target.matches('[data-profile-form]'))return;event.preventDefault();capture();if(!vehicleReviewed){statusKey='invalid';render();return;}let normalized;
  try{normalized=normalizeTravellerProfile(candidate);}catch{statusKey='invalid';render();return;}
  if(!saveTravellerProfile(normalized)){statusKey='storage';render();return;}
  saved=normalized;candidate=normalized;statusKey='';close();retainedCandidate=null;render();onFeedback(t('saved'));
 }
 function click(event){const node=event.target instanceof Element?event.target.closest('button'):null;if(!node)return;
  if(node.hasAttribute('data-profile-close'))close();
  else if(node.hasAttribute('data-profile-options')){close();retainedCandidate=null;onEditOptions();}
  else if(node.hasAttribute('data-profile-use')){
   const current=readTravellerProfile();if(current&&JSON.stringify(current)!==JSON.stringify(saved)){saved=current;statusKey='changed';render();return;}
   const appliedGeneration=generation;
   if(!current||onApply(current)!==true){if(generation===appliedGeneration){statusKey='applyFailed';render();}return;}
   if(destroyed||generation!==appliedGeneration)return;
   const continuation=onApplied;onApplied=null;saved=current;retainedCandidate=null;dialog.close();render();onFeedback(t('applied'));
   if(!destroyed&&generation===appliedGeneration&&!dialog.open)continuation?.();
  }else if(node.hasAttribute('data-profile-delete')){
   const current=readTravellerProfile();if(current&&JSON.stringify(current)!==JSON.stringify(saved)){saved=current;statusKey='changed';render();return;}if(!clearTravellerProfile()){statusKey='deleteFailed';render();return;}saved=null;statusKey='';close();retainedCandidate=null;retainedContext=null;candidate=null;render();onFeedback(t('deleted'));
  }
 }
 // Native close events may arrive after a new session has already opened.
 const nativeClose=()=>{if(!dialog.open&&onApplied)clearContinuation();};
 const cancel=()=>{retain();clearContinuation();};
 const change=event=>{if(event.target?.hasAttribute('data-profile-kind')&&event.target.value){capture();candidate.vehicle={kind:event.target.value,energy:{}};vehicleReviewed=true;render(true);return;}if(event.target?.hasAttribute('data-profile-default-enabled')){capture();render();}};
 for(const button of buttons)button.addEventListener('click',open);dialog.addEventListener('change',change);dialog.addEventListener('submit',submit);dialog.addEventListener('click',click);dialog.addEventListener('cancel',cancel);dialog.addEventListener('close',nativeClose);render();
 return {open,render,destroy(){destroyed=true;clearContinuation();for(const button of buttons)button.removeEventListener('click',open);dialog.removeEventListener('change',change);dialog.removeEventListener('submit',submit);dialog.removeEventListener('click',click);dialog.removeEventListener('cancel',cancel);dialog.removeEventListener('close',nativeClose);dialog.close();}};
}
