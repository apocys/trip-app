import {PERSONAL_STOPS_LIMIT,readPersonalStops,savePersonalStops,clearPersonalStops,personalStopPlace,personalStopKey,personalStopEntry,comparePersonalStops} from './personal-stops.mjs';

const words={
 en:{title:'My preference',favourite:'Favourite',avoid:'Prefer to avoid',neutral:'No preference',rating:'My rating',rate:'My rating: {n} out of 5',clearRating:'Clear my rating',remove:'Forget this place',manage:'My saved stop preferences',empty:'No saved stop preferences.',local:'Only on this device. Your ratings are separate from Google ratings.',recheck:'Preferences influence suggestions; access, opening hours and suitability still need rechecking.',avoided:'Less preferred; may still appear when alternatives are limited.',clear:'Delete all stop preferences',error:'Could not save on this device. Changes apply only until this page closes; previously saved preferences may return.',limit:'You have saved 100 places. Forget a place before saving another.',updated:'Updated',session:'Session only'},
 fr:{title:'Ma préférence',favourite:'Favori',avoid:'À éviter si possible',neutral:'Sans préférence',rating:'Ma note',rate:'Ma note : {n} sur 5',clearRating:'Effacer ma note',remove:'Oublier ce lieu',manage:'Mes préférences d’arrêt',empty:'Aucune préférence d’arrêt enregistrée.',local:'Sur cet appareil uniquement. Vos notes sont distinctes des notes Google.',recheck:'Les préférences influencent les suggestions ; accès, ouverture et adéquation restent à vérifier.',avoided:'Moins apprécié ; peut rester proposé si les alternatives sont limitées.',clear:'Effacer toutes les préférences d’arrêt',error:'Enregistrement impossible sur cet appareil. Les modifications ne valent que pour cette page ; les préférences enregistrées auparavant peuvent réapparaître.',limit:'Vous avez enregistré 100 lieux. Oubliez un lieu avant d’en ajouter un.',updated:'Mis à jour',session:'Pour cette session'}
};
const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));

/** Inline controls; never opens a modal or fetches a provider. */
export function createPersonalStops({container,getLanguage,onChange=()=>{},storage=undefined,now=()=>Date.now()}){
 let entries=readPersonalStops(storage),message='',sessionOnly=false,destroyed=false,pendingFocus=null;
 const expanded=new Set();let managerOpen=false;
 const places=new Map(),language=()=>getLanguage()==='fr'?'fr':'en',t=key=>words[language()][key]??key;
 const token=place=>encodeURIComponent(personalStopKey(place));
 function notify(){
  const focused=pendingFocus;pendingFocus=null;onChange();if(!focused)return;
  const exact=focused.key?`[data-personal-key="${focused.key}"][${focused.attribute}${focused.value===null?'':`="${focused.value}"`}]`:'[data-personal-clear-all]';
  const fallback=focused.key?`[data-personal-panel="${focused.key}"] > summary`:'[data-personal-manager] > summary';
  const target=/** @type {HTMLElement|null} */ (container.querySelector?.(exact)??container.querySelector?.(fallback)??container.querySelector?.('[data-personal-manager] > summary')??null);target?.focus?.({preventScroll:true});
 }
 // Saved and discovery controls can coexist. Re-read persisted declarations before use;
 // unavailable-storage edits remain in this session rather than being wiped by a read.
 function sync(){if(!sessionOnly)entries=readPersonalStops(storage);}
 function get(input){sync();return personalStopEntry(entries,input);}
 function label(input){const entry=get(input);return entry?.preference==='favourite'?t('favourite'):entry?.preference==='avoid'?t('avoid'):entry?.rating!==null&&entry?.rating!==undefined?`${t('rating')} ${entry.rating}/5`:t('title');}
 function html(input){
  let place;try{place=personalStopPlace(input);}catch{return '';}
  const key=token(place);places.set(key,place);if(places.size>1000)places.delete(places.keys().next().value);
  const entry=get(place),rating=entry?.rating??null,preference=entry?.preference??'neutral';
  return `<details class="personal-stop" data-personal-panel="${escape(key)}" ${expanded.has(key)?'open':''}><summary><span aria-hidden="true">${preference==='favourite'?'♥':preference==='avoid'?'⊘':'♡'}</span> ${escape(label(place))}</summary><div class="personal-stop-body"><p class="personal-stop-note">${escape(t('local'))}</p><div class="personal-stop-actions"><button type="button" data-personal-key="${escape(key)}" data-personal-preference="favourite" aria-pressed="${preference==='favourite'}"><span aria-hidden="true">♥</span> ${escape(t('favourite'))}</button><button type="button" data-personal-key="${escape(key)}" data-personal-preference="avoid" aria-pressed="${preference==='avoid'}"><span aria-hidden="true">⊘</span> ${escape(t('avoid'))}</button></div><div class="personal-stop-stars" role="group" aria-label="${escape(t('rating'))}">${[1,2,3,4,5].map(value=>`<button type="button" data-personal-key="${escape(key)}" data-personal-rating="${value}" aria-label="${escape(t('rate').replace('{n}',String(value)))}" aria-pressed="${rating===value}" class="${rating!==null&&value<=rating?'is-rated':''}"><span aria-hidden="true">★</span></button>`).join('')}<span class="personal-stop-score">${escape(t('rating'))}${rating===null?'':` ${rating}/5`}</span></div>${rating!==null?`<button type="button" data-personal-key="${escape(key)}" data-personal-clear-rating>${escape(t('clearRating'))}</button>`:''}${entry?`<button type="button" data-personal-key="${escape(key)}" data-personal-remove>${escape(t('remove'))}</button>`:''}${preference==='avoid'?`<p class="personal-stop-note">${escape(t('avoided'))}</p>`:''}<p class="personal-stop-note">${escape(t('recheck'))}</p>${message?`<p class="personal-stop-status" role="status">${escape(t(message))}</p>`:''}${sessionOnly?`<p class="personal-stop-note">${escape(t('session'))}</p>`:''}</div></details>`;
 }
 function managerHtml(){sync();return `<details class="personal-stops-manager" data-personal-manager ${managerOpen?'open':''}><summary>${escape(t('manage'))} (${entries.length})</summary><p class="personal-stop-note">${escape(t('local'))}</p>${entries.length?entries.map(entry=>`<article class="personal-stop-saved"><strong>${escape(entry.place.name)}</strong><p class="personal-stop-note">${escape(t('updated'))}: ${escape(new Date(entry.updatedAt).toLocaleDateString(language()==='fr'?'fr-FR':'en-GB'))}</p>${html(entry.place)}</article>`).join(''):`<p>${escape(t('empty'))}</p>`}${entries.length?`<button type="button" data-personal-clear-all>${escape(t('clear'))}</button>`:''}${message?`<p class="personal-stop-status" role="status">${escape(t(message))}</p>`:''}</details>`;}
 function update(place,change){
  const key=personalStopKey(place),previous=get(place),next={place,preference:previous?.preference??'neutral',rating:previous?.rating??null,...change,updatedAt:new Date(now()).toISOString()},others=entries.filter(entry=>personalStopKey(entry.place)!==key);
  if(next.preference==='neutral'&&next.rating===null)entries=others;
  else{if(others.length>=PERSONAL_STOPS_LIMIT){message='limit';notify();return;}entries=[...others,next];}
  const persisted=savePersonalStops(entries,storage);sessionOnly=!persisted;message=persisted?'':'error';notify();
 }
 function clear(){if(destroyed)return false;entries=[];const persisted=clearPersonalStops(storage);sessionOnly=!persisted;message=persisted?'':'error';notify();return persisted;}
 function click(event){
  const button=event.target instanceof Element?event.target.closest('button'):null;if(!button||destroyed)return;
  if(button.hasAttribute('data-personal-clear-all')){pendingFocus={key:null,attribute:'data-personal-clear-all',value:null};clear();return;}
  const key=button.getAttribute('data-personal-key'),place=places.get(key);if(!place)return;expanded.add(key);
  if(button.hasAttribute('data-personal-remove')){pendingFocus={key,attribute:'data-personal-remove',value:null};update(place,{preference:'neutral',rating:null});return;}
  if(button.hasAttribute('data-personal-clear-rating')){pendingFocus={key,attribute:'data-personal-clear-rating',value:null};update(place,{rating:null});return;}
  const preference=button.getAttribute('data-personal-preference');if(['favourite','avoid'].includes(preference)){pendingFocus={key,attribute:'data-personal-preference',value:preference};update(place,{preference:get(place)?.preference===preference?'neutral':preference});return;}
  const raw=button.getAttribute('data-personal-rating');if(/^[1-5]$/.test(raw??'')){pendingFocus={key,attribute:'data-personal-rating',value:raw};update(place,{rating:Number(raw)});}
 }
 function toggle(event){const target=event.target;if(!(target instanceof Element))return;const panel=/** @type {HTMLDetailsElement} */(target);if(target.hasAttribute('data-personal-manager'))managerOpen=Boolean(panel.open);const key=target.getAttribute('data-personal-panel');if(key){if(panel.open)expanded.add(key);else expanded.delete(key);}}
 container.addEventListener('click',click);container.addEventListener('toggle',toggle,true);
 return {get,label,html,managerHtml,sync,compare:(a,b)=>{sync();return comparePersonalStops(entries,a,b);},clear,destroy(){destroyed=true;places.clear();expanded.clear();container.removeEventListener('click',click);container.removeEventListener('toggle',toggle,true);}};
}
