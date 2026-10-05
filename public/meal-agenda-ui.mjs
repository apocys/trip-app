import {buildDiningWalkingHandoffs} from './navigation.mjs';
import {icon} from './icons.mjs';
import {humanPlaceLabel} from './map.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {googleReviewSearchLink} from './google-reviews.mjs';
import {defaultMealPreferences,normalizeMealPreferences,assessMealAgenda} from './meal-agenda.mjs';
import {mealAgendaMessages} from './meal-agenda-i18n.mjs';
import {emptyTripMeals,mealsForStops,assessTripMeals,tripMealCount} from './trip-meals.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const modes=['suggest','packed','skip'];
/** Local timing suggestions, never restaurant inventory or concurrent charging/rest. */
export function createMealAgenda({container,getLanguage,getFoodPreferences=()=>[],onShowMap=_id=>{},onFindRestaurants=_id=>{},onFindAlongRoad=_id=>{},onExploreWindow=_id=>{},onPreferencesChange=()=>{},onBrowseFood=()=>{},onEditTiming=()=>{},onEditMealStop=_id=>{}}) {
 let context=null,draft=defaultMealPreferences(),signature='',expiryTimer=null,visibleCount=6,needsReview=false;
 const language=()=>getLanguage()==='fr'?'fr':'en';
 const t=key=>mealAgendaMessages[language()][key]??key;
 const query=selector=>container.querySelector(selector);
 const preferences=()=>({...draft,minimumMinutes:/^\d{1,3}$/.test(String(draft.minimumMinutes))?Number(draft.minimumMinutes):NaN});
 const fresh=()=>context&&(typeof navigator==='undefined'||navigator.onLine!==false)&&freshMemoryRoad(context.snapshot,context.stops);
 const clock=instant=>new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:context.settings.timeZone}).format(new Date(instant));
 const date=value=>new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${value}T12:00:00Z`));
 function searchLink(stop){
  const terms={vegetarian:{en:'vegetarian restaurants',fr:'restaurants végétariens'},vegan:{en:'vegan restaurants',fr:'restaurants végétaliens'},halal:{en:'halal restaurants',fr:'restaurants halal'},glutenFree:{en:'gluten free restaurants',fr:'restaurants sans gluten'}};
  const food=getFoodPreferences(),term=Array.isArray(food)&&food.length===1?terms[food[0]]?.[language()]:null;
  return googleReviewSearchLink({name:term??'restaurants',coords:stop.point.coordinates});
 }
 function assessment(){
  if(!fresh())return null;
  const route=context.snapshot.result.routes.find(row=>row.id===context.snapshot.selectedRouteId);
  return assessMealAgenda(route,context.stops,context.settings,{departureDate:context.departureDate,preferences:preferences(),assessment:context.assessment??null});
 }
 function optionCard(option,recommended,packed){
  const stop=context.stops.find(row=>row.id===option.stopId);if(!stop)return '';
  const link=packed?null:searchLink(stop);
  return `<div class="meal-stop ${recommended?'meal-stop--recommended':''}" data-meal-option="${escape(stop.id)}"><span class="meal-stop-badge">${icon(recommended?'check':'coffee')}${escape(t(packed?'packedFit':recommended?'pause':'alternatives'))}</span><strong>${escape(humanPlaceLabel(stop.point.label,t('browse')))}</strong><span class="meal-stop-time">${icon('clock')}${escape(clock(option.overlapStartInstant))}–${escape(clock(option.overlapEndInstant))} · ${Math.floor(option.overlapSeconds/60)} min</span><div class="meal-actions"><button type="button" data-meal-map="${escape(stop.id)}">${icon('pin')}${escape(t('map'))}</button>${!packed?`<button type="button" data-meal-find="${escape(stop.id)}">${icon('food')}${escape(t('find'))}</button>`:''}${link?`<a data-meal-search="${escape(stop.id)}" href="${escape(link)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escape(t('reviews'))}</a>`:''}</div></div>`;
 }
 function plannedAssessment(){
  let notes;try{notes=mealsForStops(context?.meals??emptyTripMeals(),context?.stops??[]);}catch{return {rows:[]};}
  if(!tripMealCount(notes))return {rows:[]};
  const route=fresh()?context.snapshot.result.routes.find(row=>row.id===context.snapshot.selectedRouteId):null;
  return assessTripMeals(route,context.stops,context.settings,notes,{departureDate:context.departureDate,assessment:fresh()?context.assessment??null:null});
 }
 function plannedMarkup(rows,result){
  if(!rows.length)return '';
  return `<div class="meal-windows" data-meal-planned-list>${rows.map(row=>{const host=context.meals?.stayDining?.find(host=>host.hostStopId===row.hostStopId),event=host?.events.find(event=>event.id===row.stopId),stop=context.stops.find(item=>item.id===row.stopId),intent=row.intent,status=fresh()?row.status:'unknown';
   if(host&&event){const links=buildDiningWalkingHandoffs(host.hostPoint,event.point),fr=language()==='fr';return `<article class="meal-stop" data-meal-planned="${escape(event.id)}"><span class="meal-stop-badge">${icon('food')}${escape(t(intent.meal))} · ${escape(date(intent.localDate))}</span><strong>${escape(humanPlaceLabel(event.point.label,t('browse')))}</strong><span class="meal-stop-time">${escape(event.mealStartLocal.replace('T',' · '))} · ${escape(intent.timeZone)}</span><span class="meal-note" data-meal-planned-status="${escape(event.id)}" data-status="${escape(status)}">${escape(t('selected-'+status))}</span><p class="meal-note">${fr?'Votre estimation de marche':'Your walking estimate'} · ${event.outboundMinutes} + ${event.returnMinutes} min · ${fr?'Accès et horaires à confirmer':'Access and hours unconfirmed'}</p><div class="meal-actions"><a href="${escape(links.outbound.google)}" target="_blank" rel="noopener noreferrer">${icon('external')}${fr?'Aller à pied au restaurant':'Walk to restaurant'}</a><a href="${escape(links.return.google)}" target="_blank" rel="noopener noreferrer">${icon('external')}${fr?'Retour à pied à l’hôtel':'Walk back to hotel'}</a>${event.source.phone?`<a href="tel:${escape(event.source.phone)}">${icon('phone')}${fr?'Appeler':'Call'}</a>`:''}${event.source.sourceUrl?`<a href="${escape(event.source.sourceUrl)}" target="_blank" rel="noopener noreferrer">${icon('external')}${fr?'Source':'Source'}</a>`:''}</div></article>`;}if(!stop)return '';
   const mealClock=instant=>instant?new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:intent.timeZone}).format(new Date(instant)):t('selectedUnknown');
   const window=result?.windows.find(window=>window.id===`${intent.localDate}:${intent.meal}`&&window.mode==='suggest'&&window.roadLegIndices.length);
   return `<article class="meal-stop ${status==='fits'?'meal-stop--recommended':''}" data-meal-planned="${escape(row.stopId)}"><span class="meal-stop-badge">${icon('food')}${escape(t(intent.meal))} · ${escape(date(intent.localDate))}</span><strong>${escape(humanPlaceLabel(stop.point.label,t('browse')))}</strong><span class="meal-stop-time">${icon('clock')}${escape(intent.start)}–${escape(intent.end)} · ${escape(intent.timeZone)}</span><span class="meal-note" data-meal-planned-status="${escape(row.stopId)}" data-status="${escape(status)}">${icon(status==='fits'?'check':'info')}${escape(t('selected-'+status))}</span>${fresh()&&row.startInstant?`<span class="meal-stop-time" data-meal-actual>${escape(mealClock(row.startInstant))} → ${escape(mealClock(row.endInstant))}</span>`:''}<div class="meal-actions"><button type="button" data-meal-edit-stop="${escape(row.stopId)}">${icon('clock')}${escape(t('editPause'))}</button><button type="button" data-meal-map="${escape(row.stopId)}" ${fresh()?'':'disabled'}>${icon('pin')}${escape(t('map'))}</button>${window?`<button type="button" data-meal-explore="${escape(window.id)}">${icon('search')}${escape(t('mealAlternatives'))}</button>`:''}</div><p class="meal-note">${escape(t('selectedScope'))}</p></article>`;
  }).join('')}</div>`;
 }
 function renderResults(){
  const notice=query('[data-meal-review]');if(notice)notice.hidden=!needsReview;
  const confirmation=query('[data-meal-review-confirm]');if(confirmation){try{normalizeMealPreferences(preferences());confirmation.disabled=false;}catch{confirmation.disabled=true;}}
  const output=query('[data-meal-results]');if(!output)return;
  const result=assessment(),summary=query('[data-meal-summary]'),selected=plannedAssessment(),rows=selected?.rows??[],planned=plannedMarkup(rows,result);
  const fulfilled=window=>window.mode==='suggest'&&rows.some(row=>row.status==='fits'&&row.intent.localDate===window.localDate&&row.intent.meal===window.meal&&row.intent.timeZone===result.timeZone&&row.intent.start===draft[window.meal].start&&row.intent.end===draft[window.meal].end&&window.stopOptions.some(option=>option.stopId===row.stopId&&option.meetsMinimum));
  const message=!fresh()?'stale':result?.status==='invalid-preferences'?'invalid':!result||result.status==='unknown'?'unknown':!result.windows.length?(result.status==='partial'?(result.issues.includes('invalid-window-time')?'invalidWindow':'partial'):'none'):null;
  if(summary)summary.textContent=message?t(message):`${result.windows.length}${result.truncated?'+':''} · ${context.settings.timeZone}`;
  if(message){output.innerHTML=`${planned}<p class="meal-note" role="status">${icon('info')}${escape(t(message))}</p>${['unknown','partial'].includes(message)?`<button class="meal-timing-button" type="button" data-meal-timing>${icon('clock')}${escape(t('editTiming'))}</button>`:message==='invalidWindow'?`<button class="meal-timing-button" type="button" data-meal-edit>${icon('settings')}${escape(t('settings'))}</button>`:''}`;return;}
  output.innerHTML=`${planned}<p class="meal-note">${escape(t('zone'))} <b>${escape(result.timeZone)}</b></p>${result.status==='partial'?`<p class="meal-note" role="status">${icon('info')}${escape(t(result.issues.includes('invalid-window-time')?'invalidWindow':'partial'))}</p>`:''}<div class="meal-windows">${result.windows.slice(0,visibleCount).filter(window=>!fulfilled(window)).map(window=>{
   const options=window.stopOptions.filter(option=>option.meetsMinimum),recommended=window.recommendationStopId;
   return `<article class="meal-window" data-meal-window="${escape(window.id)}"><div class="meal-window-heading" tabindex="-1">${icon('food')}<div><strong>${escape(t(window.meal))}</strong><span>${escape(date(window.localDate))} · ${escape(clock(window.startInstant))}–${escape(clock(window.endInstant))}</span></div>${window.mode==='packed'?`<span class="meal-mode-badge">${icon('coffee')}${escape(t('packed'))}</span>`:''}</div>${options.length?options.map(option=>optionCard(option,option.stopId===recommended,window.mode==='packed')).join(''):`<p class="meal-note">${escape(t(window.mode==='packed'?'packedNote':'needsStop'))}</p>`}${window.mode==='suggest'&&window.roadLegIndices.length?`<button type="button" class="meal-browse" data-meal-road="${escape(window.id)}">${icon('route')}${escape(t('findRoad'))}</button><button type="button" class="meal-browse" data-meal-explore="${escape(window.id)}">${icon('clock')}${escape(t('exploreWindow'))}</button>`:''}<button type="button" class="meal-browse" data-meal-browse>${icon('food')}${escape(t('browse'))}</button></article>`;
  }).join('')}</div>${result.windows.length>visibleCount?`<button type="button" class="meal-more" data-meal-more>${icon('chevron')}${escape(language()==='fr'?'Voir les jours suivants':'Show more days')}</button>`:''}${result.truncated?`<p class="meal-note">${escape(t('truncated'))}</p>`:''}<p class="meal-note meal-scope">${icon('info')}${escape(t('scope'))}</p>${result.windows.some(window=>window.mode==='suggest'&&window.stopOptions.some(option=>option.meetsMinimum))?`<p class="meal-note">${escape(t('external'))}</p>`:''}`;
 }
 function render(){
  container.hidden=!context?.snapshot;if(container.hidden)return;
  if(signature!==language()||!query('[data-meal-panel]')){
   const open=query('[data-meal-panel]')?.open??true,settingsOpen=query('[data-meal-settings]')?.open??false;signature=language();
   container.innerHTML=`<details class="meal-agenda" data-meal-panel ${open?'open':''}><summary>${icon('food')}<span>${escape(t('title'))}<small data-meal-summary></small></span>${icon('chevron')}</summary><div class="meal-body"><div data-meal-review ${needsReview?'':'hidden'}><p class="meal-note" role="status">${icon('info')}${escape(t('savedDefaultsReview'))}</p><button type="button" class="meal-timing-button" data-meal-review-confirm>${icon('check')}${escape(t('confirmSettings'))}</button></div><details class="meal-settings" data-meal-settings ${settingsOpen?'open':''}><summary>${icon('settings')}${escape(t('settings'))}${icon('chevron')}</summary><div class="meal-settings-body">${['lunch','dinner'].map(meal=>`<fieldset><legend>${icon('food')}${escape(t(meal))}</legend><label class="meal-mode"><span>${escape(t(meal))}</span><select aria-label="${escape(t(meal))}" data-meal-config="${meal}.mode">${modes.map(mode=>`<option value="${mode}" ${draft[meal].mode===mode?'selected':''}>${escape(t(mode))}</option>`).join('')}</select></label><div class="meal-times">${['start','end'].map((field,index)=>`<label>${escape(t(index?'until':'from'))}<input type="time" step="60" data-meal-config="${meal}.${field}" value="${escape(draft[meal][field])}"></label>`).join('')}</div></fieldset>`).join('')}<label>${escape(t('minutes'))}<input type="text" inputmode="numeric" maxlength="3" pattern="[0-9]{2,3}" data-meal-config="minimumMinutes" value="${escape(draft.minimumMinutes)}"></label></div></details><div data-meal-results aria-live="polite"></div></div></details>`;
  }
  renderResults();
 }
 container.addEventListener('input',event=>{
  const target=event.target;if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement))return;
  const key=target.dataset.mealConfig;if(!key)return;
  if(key==='minimumMinutes')draft.minimumMinutes=/** @type {any} */(target.value);
  else {const [meal,field]=key.split('.');if(['lunch','dinner'].includes(meal)&&['mode','start','end'].includes(field))draft[meal][field]=target.value;else return;}
  try{normalizeMealPreferences(preferences());needsReview=false;}catch{/* Keep default-policy review while edits are invalid. */}
  visibleCount=6;renderResults();onPreferencesChange();
 });
 container.addEventListener('click',event=>{
  const target=event.target instanceof Element?event.target.closest('[data-meal-review-confirm],[data-meal-edit-stop],[data-meal-map],[data-meal-search],[data-meal-find],[data-meal-road],[data-meal-explore],[data-meal-browse],[data-meal-timing],[data-meal-edit],[data-meal-more]'):null;if(!(target instanceof HTMLElement))return;
  if(target.dataset.mealEditStop){if(context?.stops.some(stop=>stop.id===target.dataset.mealEditStop&&stop.kind==='break'))onEditMealStop(target.dataset.mealEditStop);return;}
  if(target.hasAttribute('data-meal-review-confirm')){try{normalizeMealPreferences(preferences());}catch{return;}needsReview=false;renderResults();onPreferencesChange();return;}
  if(target.hasAttribute('data-meal-timing')){onEditTiming();return;}
  if(target.hasAttribute('data-meal-edit')){const settings=query('[data-meal-settings]');if(settings)settings.open=true;query('[data-meal-config="lunch.start"]')?.focus();return;}
  if(!fresh()){event.preventDefault();renderResults();return;}
  if(target.dataset.mealSearch){const result=assessment();if(!result?.windows.some(window=>window.mode==='suggest'&&window.stopOptions.some(option=>option.meetsMinimum&&option.stopId===target.dataset.mealSearch)))event.preventDefault();return;}
  if(target.dataset.mealExplore){const result=assessment();if(!result?.windows.some(window=>window.id===target.dataset.mealExplore&&window.mode==='suggest'&&window.roadLegIndices.length))return;onExploreWindow(target.dataset.mealExplore);}
  else if(target.dataset.mealRoad){const result=assessment();if(!result?.windows.some(window=>window.id===target.dataset.mealRoad&&window.mode==='suggest'&&window.roadLegIndices.length))return;onFindAlongRoad(target.dataset.mealRoad);}
  else if(target.dataset.mealFind){const result=assessment();if(!result?.windows.some(window=>window.mode==='suggest'&&window.stopOptions.some(option=>option.meetsMinimum&&option.stopId===target.dataset.mealFind)))return;onFindRestaurants(target.dataset.mealFind);}
  else if(target.dataset.mealMap){const result=assessment();if(!result?.windows.some(window=>window.stopOptions.some(option=>option.meetsMinimum&&option.stopId===target.dataset.mealMap))&&!context.meals?.meals.some(row=>row.stopId===target.dataset.mealMap))return;onShowMap(target.dataset.mealMap);}
  else if(target.hasAttribute('data-meal-browse'))onBrowseFood();
  else if(target.hasAttribute('data-meal-more')){const firstNew=container.querySelectorAll('[data-meal-window]').length;visibleCount+=6;renderResults();const heading=container.querySelectorAll('[data-meal-window]')[firstNew]?.querySelector('.meal-window-heading');if(heading instanceof HTMLElement){heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest',behavior:'auto'});}}
 });
 return {
  getPreferences(){return structuredClone(preferences());},
  setPreferences(value){const next=normalizeMealPreferences(value);draft=next;needsReview=false;signature='';visibleCount=6;render();onPreferencesChange();},
  restorePreferences(value){let next;try{next=normalizeMealPreferences(value);needsReview=false;}catch{next=defaultMealPreferences();needsReview=true;}draft=next;signature='';visibleCount=6;render();onPreferencesChange();return {status:needsReview?'review':'restored',preferences:structuredClone(next)};},
  requiresReview(){return needsReview;},
  setContext(value){context=value;clearTimeout(expiryTimer);render();if(context?.snapshot){const result=context.snapshot.result,expires=Math.min(Date.parse(result?.quoteExpiresAt??''),Date.parse(result?.fetchedAt??'')+900000);if(Number.isFinite(expires)&&expires>Date.now())expiryTimer=setTimeout(renderResults,Math.min(2147483647,expires-Date.now()+1));}},
  reset(){draft=defaultMealPreferences();needsReview=false;signature='';visibleCount=6;render();onPreferencesChange();},
  destroy(){clearTimeout(expiryTimer);},
 };
}
