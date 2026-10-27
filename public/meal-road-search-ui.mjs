import {miloScene} from './milo-scenes.mjs';
import {readPlannerResponse,plannerResponseError} from './planner-response.mjs';
import {icon} from './icons.mjs';
import {restaurantCards} from './restaurant-cards.mjs';
import {restaurantBreakCandidate} from './restaurant-search.mjs';
import {mealIntentFromArea} from './trip-meals.mjs';
import {mealRoadContext,mealAreaReplyValid,mealRestaurantsReplyValid,mealCorridorReplyValid} from './meal-road-search.mjs';
import {MAX_MEAL_SOURCE_WINDOWS} from './meal-source-preparation.mjs';
import {mealRoadSearchMessages} from './meal-road-search-i18n.mjs';
import {hydrateMilo,setMiloState,releaseMilo} from './motion.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Deliberate timed-area discovery; reviewed place access and detour remain separate. */
export function createMealRoadSearch({container,getLanguage,getSnapshot,getSchedule,getDepartureDate,getMealPreferences,getFoodPreferences=()=>[],onChoose=_candidate=>{},onShowMap=_id=>{},onDiscoveries=_items=>{},onPreparationChange=()=>{}}){
 let windowId='',radiusMeters=1000,captured=null,areaReply=null,result=null,controller=null,generation=0,expiryTimer=null,status='',phase='',signature='',selectedId='',open=true,corridor=null,activeAreaIndex=0,preparedWindows=[],preparedExpiry=null,destroyed=false;
 const language=()=>getLanguage()==='fr'?'fr':'en',t=key=>mealRoadSearchMessages[language()][key]??key,q=selector=>container.querySelector(selector);
 const current=()=>destroyed?null:mealRoadContext(getSnapshot(),{departureDate:getDepartureDate(),schedule:getSchedule(),mealPreferences:getMealPreferences(),foodPreferences:getFoodPreferences(),online:globalThis.navigator?.onLine!==false});
 let discoveryClearPending=false;
 function clear(message='',notify=true){generation++;controller?.abort();controller=null;captured=null;areaReply=null;result=null;corridor=null;activeAreaIndex=0;selectedId='';phase='';status=message;preparedWindows=[];preparedExpiry=null;clearTimeout(expiryTimer);if(notify){onDiscoveries([]);onPreparationChange();}}
 function freshArea(){const context=current();return context&&captured?.identity===context.identity&&mealAreaReplyValid(areaReply,context,windowId);}
 function preparedValid(context=current()){return !preparedWindows.length||context&&preparedExpiry>Date.now()&&preparedWindows.every(row=>mealCorridorReplyValid(row.result,context,row.windowId,radiusMeters));}
 function corridorValid(){const context=current();return context&&captured?.identity===context.identity&&preparedValid(context)&&mealCorridorReplyValid(corridor,context,windowId,radiusMeters);}
 function valid(){const context=current();return corridor?corridorValid():freshArea()&&mealRestaurantsReplyValid(result,context,areaReply.area,radiusMeters);}
 function activeResult(){if(!valid())return null;const reply=corridor?corridor.results[activeAreaIndex]:result;return ['ready','no-data'].includes(reply?.status)?reply:null;}
 function publish(){onDiscoveries((activeResult()?.candidates??[]).map(item=>({id:`meal-food:${item.id}`,kind:'food',label:item.name,coordinates:item.coordinates,badge:''})));}
 function clock(instant,timeZone=areaReply?.area.timeZone){return new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone}).format(new Date(instant));}
 function areaMarkup(){
  const area=corridorValid()?corridor.areas[activeAreaIndex]:freshArea()?areaReply.area:null;if(!area)return '';
  const date=new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${area.localDate}T12:00:00Z`));
  return `<div class="restaurant-card" data-meal-road-area><div class="restaurant-heading">${icon('route')}<div><h4 tabindex="-1">${escape(t(area.meal))} · ${escape(date)}</h4><span>${escape(clock(area.windowStartInstant,area.timeZone))}–${escape(clock(area.windowEndInstant,area.timeZone))} · ${escape(area.timeZone)}</span></div></div><p class="restaurant-basis">${icon('clock')}${escape(t('estimated'))} · ${escape(clock(area.searchInstant,area.timeZone))}</p><p class="restaurant-address">${icon('pin')}${escape(t('areaLabel'))}</p><p class="restaurant-note">${escape(t('minimum'))} · ${area.minimumMinutes} ${escape(t('minutes'))} · ${escape(t('approximate'))}</p></div>`;
 }
 function corridorMarkup(){
  if(!corridorValid())return '';
  const row=corridor.results[activeAreaIndex],message=['ready','no-data'].includes(row.status)?`${row.candidates.length} · ${t('options')}`:t(row.status==='not-searched'?'notSearched':sourceStatus(row));
  return `<div class="restaurant-actions" role="group" aria-label="${escape(t('areas'))}" data-meal-road-areas>${corridor.areas.map((area,index)=>({area,index})).sort((a,b)=>Date.parse(a.area.searchInstant)-Date.parse(b.area.searchInstant)||a.index-b.index).map(({area,index})=>{const source=corridor.results[index],count=['ready','no-data'].includes(source.status)?String(source.candidates.length):t(source.status==='not-searched'?'notSearched':sourceStatus(source));return `<button type="button" data-meal-road-area-tab="${index}" aria-pressed="${index===activeAreaIndex}">${icon('clock')}${escape(clock(area.searchInstant,area.timeZone))} · ${escape(count)}</button>`;}).join('')}</div><p class="restaurant-note" data-meal-road-area-status>${escape(message)}</p><p class="restaurant-note">${escape(t('corridorCoverage'))}${corridor.status==='partial'?' · '+escape(t('partial')):''}</p>`;
 }
 function windowsMarkup(){
  if(!preparedWindows.length||!corridorValid())return '';
  return `<div class="restaurant-actions" role="group" aria-label="${escape(t('windows'))}" data-meal-road-window-tabs>${preparedWindows.map((row,index)=>{const area=row.result.areas[0],date=new Intl.DateTimeFormat(language()==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${area.localDate}T12:00:00Z`));return `<button type="button" data-meal-road-window-tab="${index}" aria-pressed="${row.windowId===windowId}">${icon('food')}${escape(t(area.meal))} · ${escape(date)}</button>`;}).join('')}</div>`;
 }
 function activatePrepared(index){
  const row=preparedWindows[index];windowId=row.windowId;corridor=row.result;areaReply=null;result=null;selectedId='';activeAreaIndex=corridor.results.findIndex(area=>area.status==='ready'&&area.candidates.length>0);
  if(activeAreaIndex<0)activeAreaIndex=Math.max(0,corridor.results.findIndex(area=>['ready','no-data'].includes(area.status)));
  status=corridor.status==='partial'?'partial':corridor.status==='no-data'?'empty':'options';
 }
 function render(){
  if(destroyed)return;
  const focused=document.activeElement instanceof HTMLElement&&container.contains(document.activeElement)?document.activeElement:null;
  const focusKey=focused?.dataset.restaurantChoose?['data-restaurant-choose',focused.dataset.restaurantChoose]:focused?.dataset.restaurantMap?['data-restaurant-map',focused.dataset.restaurantMap]:focused?.hasAttribute('data-meal-road-radius')?['data-meal-road-radius',null]:focused?.hasAttribute('data-meal-road-find')?['data-meal-road-find',null]:focused?.hasAttribute('data-meal-road-corridor')?['data-meal-road-corridor',null]:focused?.dataset.mealRoadWindowTab!==undefined?['data-meal-road-window-tab',focused.dataset.mealRoadWindowTab]:focused?.dataset.mealRoadAreaTab!==undefined?['data-meal-road-area-tab',focused.dataset.mealRoadAreaTab]:null;
  container.hidden=!getSnapshot()||!windowId;if(container.hidden){if(controller||captured||areaReply||result||corridor||preparedWindows.length||preparedExpiry!==null||selectedId||activeAreaIndex!==0)clear();releaseMilo(container);container.replaceChildren();signature='';return;}
  if(captured&&current()?.identity!==captured.identity)clear('expired');else if(corridor&&!corridorValid()||areaReply&&!freshArea()||result&&!valid())clear('expired');
  const next=JSON.stringify([language(),radiusMeters,open]);
  if(signature!==next||!q('[data-meal-road-panel]')){signature=next;releaseMilo(container);container.innerHTML=`<details class="restaurant-search" data-meal-road-panel ${open?'open':''}><summary>${icon('route')}<span>${escape(t('title'))}</span>${icon('chevron')}</summary><div class="restaurant-body"><div data-meal-road-windows></div><div data-meal-road-groups></div><div data-meal-road-position></div><div class="restaurant-controls"><label>${escape(t('radius'))}<select data-meal-road-radius>${[500,1000,2000].map(radius=>`<option value="${radius}" ${radius===radiusMeters?'selected':''}>${radius/1000} km</option>`).join('')}</select></label></div><button class="restaurant-find" type="button" data-meal-road-find>${icon('food')}${escape(t('find'))}</button><button class="secondary-button" type="button" data-meal-road-corridor>${icon('route')}${escape(t('explore'))}</button><div data-meal-road-status role="status" aria-live="polite"></div><div data-meal-road-results></div><p class="restaurant-note">${escape(t('scope'))}</p></div></details>`;}
  const windows=q('[data-meal-road-windows]');if(windows){const html=windowsMarkup();if(windows.innerHTML!==html)windows.innerHTML=html;}
  const groups=q('[data-meal-road-groups]');if(groups){const html=corridorMarkup();if(groups.innerHTML!==html)groups.innerHTML=html;}
  const position=q('[data-meal-road-position]');if(position){const html=areaMarkup();if(position.innerHTML!==html)position.innerHTML=html;}
  for(const button of container.querySelectorAll('[data-meal-road-find],[data-meal-road-corridor]')){button.disabled=Boolean(controller)||!current();button.setAttribute('aria-busy',String(Boolean(controller)));}
  const box=q('[data-meal-road-status]');if(box){const html=controller?`<div class="restaurant-loading">${miloScene('food',44)}<span>${escape(t(phase==='area'?'locating':phase==='corridor'?'exploring':'searching'))}</span><button type="button" data-meal-road-cancel>${icon('close')}${escape(t('cancel'))}</button></div>`:`<p class="restaurant-note">${escape(t(status||(!current()?'recheck':'window')))}</p>`;if(box.innerHTML!==html){releaseMilo(box);box.innerHTML=html;if(controller){hydrateMilo(box);setMiloState(box.querySelector('img'),'think');}}}
  const output=q('[data-meal-road-results]');if(output){const choices=activeResult(),html=choices?restaurantCards(choices,{language:language(),selectedId,stopCount:getSnapshot()?.stops?.length??0,discoveryPrefix:'meal-food:'}):'';if(output.innerHTML!==html)output.innerHTML=html;}
  if(focusKey&&focused&&!focused.isConnected){const selector=focusKey[1]===null?`[${focusKey[0]}]`:`[${focusKey[0]}="${CSS.escape(focusKey[1])}"]`;q(selector)?.focus({preventScroll:true});}
 }
 function deadline(expires,id){clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(id!==generation)return;clear('expired');render();},Math.max(1,Date.parse(expires)-Date.now()+1));}
 const sourceStatus=reply=>reply.status==='disabled'?'disabled':reply.status==='busy'?'busy':reply.status==='budget-exhausted'?'budget':reply.status==='expired'?'expired':'unavailable';
 async function search(id=windowId){
  const context=current();if(!context){clear('recheck');render();return false;}if(typeof id!=='string'||!id)return false;
  clear();windowId=id;open=true;captured=context;const token=++generation,active=new AbortController();controller=active;phase='area';deadline(new Date(context.expiry).toISOString(),token);render();onPreparationChange();
  const matches=()=>!active.signal.aborted&&token===generation&&current()?.identity===context.identity;
  const post=async(path,body)=>{const response=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:active.signal});return readPlannerResponse(response,'source');};
  try{
   const first=await post('/api/meal-areas',{...context.requestBase,windowId});if(!matches())return false;
   if(first.status!=='ready'){status=first.status==='position-unknown'?'unknown':first.status==='window-unavailable'?'window':sourceStatus(first);return false;}
   if(!mealAreaReplyValid(first,current(),windowId))throw new Error('source');areaReply=first;phase='restaurants';deadline(first.expiresAt,token);render();
   const reply=await post('/api/meal-restaurants/search',{mealAreaToken:first.area.token,radiusMeters});if(!matches()||!freshArea())return false;
   if(['ready','no-data'].includes(reply.status)){if(!mealRestaurantsReplyValid(reply,current(),first.area,radiusMeters))throw new Error('source');result=reply;status=reply.status==='ready'?'options':'empty';deadline(reply.expiresAt,token);}else status=sourceStatus(reply);
   return Boolean(result);
  }catch(error){if(token===generation&&!active.signal.aborted)status=error.code==='PLANNER_CAPACITY'?'capacity':error.code==='RATE_LIMITED'?'rateLimited':'unavailable';return false;}
  finally{if(token===generation){controller=null;phase='';render();publish();onPreparationChange();}}
 }
 async function searchCorridor(id=windowId){
  const context=current();if(!context){clear('recheck');render();return false;}if(typeof id!=='string'||!id)return false;
  clear();windowId=id;open=true;captured=context;const token=++generation,active=new AbortController();controller=active;phase='corridor';deadline(new Date(context.expiry).toISOString(),token);render();onPreparationChange();
  try{
   const response=await fetch('/api/meal-corridor/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...context.requestBase,windowId,radiusMeters}),signal:active.signal}),reply=await response.json();
   if(active.signal.aborted||token!==generation||current()?.identity!==context.identity)return false;
   if(!response.ok)throw plannerResponseError(response,reply,'source');
   if(['ready','no-data','partial'].includes(reply.status)){
    if(!mealCorridorReplyValid(reply,current(),windowId,radiusMeters))throw new Error('source');
    corridor=reply;activeAreaIndex=reply.results.findIndex(row=>row.status==='ready'&&row.candidates.length>0);
    if(activeAreaIndex<0)activeAreaIndex=Math.max(0,reply.results.findIndex(row=>['ready','no-data'].includes(row.status)));
    status=reply.status==='partial'?'partial':reply.status==='no-data'?'empty':'options';deadline(reply.expiresAt,token);
   }else status=reply.status==='position-unknown'?'unknown':reply.status==='window-unavailable'?'window':reply.status==='cancelled'?'cancelled':['expired','deadline'].includes(reply.status)?'expired':sourceStatus(reply);
   return Boolean(corridor);
  }catch(error){if(token===generation&&!active.signal.aborted)status=error.code==='PLANNER_CAPACITY'?'capacity':error.code==='RATE_LIMITED'?'rateLimited':'unavailable';return false;}
  finally{if(token===generation){controller=null;phase='';render();publish();onPreparationChange();}}
 }
 function getPreparationState(){const context=destroyed?null:current();return {context:context?structuredClone(context):null,radiusMeters,busy:Boolean(controller)};}
 function getPreparationGuard(){return structuredClone({generation,contextIdentity:destroyed?null:current()?.identity??null,radiusMeters,windowId,activeAreaIndex,selectedId,preparedWindows,preparedExpiry,areaReply,result,corridor});}
 /** Pure preflight for at most six actual dated source windows. Requests, source
  * clocks and original deadlines remain exact. The caller must recheck its
  * complete transaction before invoking the synchronous commit. */
 function prepareSourceAcceptance(batch){
  const context=current(),time=Date.now();
  if(destroyed||controller||!context||!batch||batch.contextIdentity!==context.identity||batch.radiusMeters!==radiusMeters||![500,1000,2000].includes(batch.radiusMeters)||!Number.isSafeInteger(batch.expiry)||batch.expiry<=time||batch.expiry>context.expiry||!Array.isArray(batch.observations)||batch.observations.length>MAX_MEAL_SOURCE_WINDOWS||Reflect.ownKeys(batch.observations).length!==batch.observations.length+1)return null;
  const ids=new Set();let expiry=context.expiry;
  for(const row of batch.observations){
   const request=row?.request;
   if(!row||typeof row.windowId!=='string'||ids.has(row.windowId)||!request||typeof request!=='object'||Array.isArray(request)||Reflect.ownKeys(request).length!==5||Reflect.ownKeys(request).some(key=>!['quoteToken','routeId','context','windowId','radiusMeters'].includes(String(key)))||request.quoteToken!==context.requestBase.quoteToken||request.routeId!==context.requestBase.routeId||request.windowId!==row.windowId||request.radiusMeters!==radiusMeters||JSON.stringify(request.context)!==JSON.stringify(context.requestBase.context)||!mealCorridorReplyValid(row.result,context,row.windowId,radiusMeters,{now:time}))return null;
   ids.add(row.windowId);expiry=Math.min(expiry,Date.parse(row.result.expiresAt));
  }
  if(batch.expiry>expiry)return null;
  let detached;try{detached=structuredClone(batch.observations);}catch{return null;}
  const originalExpiry=batch.expiry,capturedContext=structuredClone(context);let used=false;
  return ()=>{if(used||!detached.length)return;used=true;clear();captured=capturedContext;preparedWindows=detached;preparedExpiry=originalExpiry;open=true;activatePrepared(0);deadline(new Date(originalExpiry).toISOString(),generation);render();publish();onPreparationChange();};
 }
 container.addEventListener('toggle',event=>{if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-meal-road-panel'))open=event.target.open;},true);
 container.addEventListener('change',event=>{const target=event.target;if(!(target instanceof HTMLSelectElement)||!target.hasAttribute('data-meal-road-radius'))return;const radius=Number(target.value);if(![500,1000,2000].includes(radius))return;radiusMeters=radius;clear();signature='';render();q('[data-meal-road-radius]')?.focus();});
 container.addEventListener('click',event=>{
  const target=event.target instanceof Element?event.target.closest('button,a'):null;if(!(target instanceof HTMLElement))return;
  if(target.hasAttribute('data-meal-road-corridor')){void searchCorridor();return;}
  if(target.dataset.mealRoadWindowTab!==undefined){if(!preparedWindows.length||!corridorValid()){clear('expired');render();return;}const index=Number(target.dataset.mealRoadWindowTab);if(!Number.isSafeInteger(index)||index<0||index>=preparedWindows.length)return;activatePrepared(index);render();publish();onPreparationChange();q(`[data-meal-road-window-tab="${index}"]`)?.focus({preventScroll:true});return;}
  if(target.dataset.mealRoadAreaTab!==undefined){if(!corridorValid()){clear('expired');render();return;}const index=Number(target.dataset.mealRoadAreaTab);if(!Number.isSafeInteger(index)||index<0||index>=corridor.areas.length)return;activeAreaIndex=index;selectedId='';render();publish();onPreparationChange();q(`[data-meal-road-area-tab="${index}"]`)?.focus({preventScroll:true});return;}
  if(target.hasAttribute('data-meal-road-find')){void search();return;}
  if(target.hasAttribute('data-meal-road-cancel')){const corridorSearch=phase==='corridor';clear('cancelled');render();q(corridorSearch?'[data-meal-road-corridor]':'[data-meal-road-find]')?.focus();return;}
  if(target.closest('.restaurant-card')&&(target.dataset.restaurantChoose||target.dataset.restaurantMap||target instanceof HTMLAnchorElement)&&!valid()){event.preventDefault();clear('expired');render();return;}
  const item=activeResult()?.candidates.find(row=>row.id===(target.dataset.restaurantChoose??target.dataset.restaurantMap));if(!item||!valid())return;
  if(target.dataset.restaurantChoose){const point=restaurantBreakCandidate(item);if(point&&(getSnapshot()?.stops?.length??0)<8){const area=corridor?corridor.areas[activeAreaIndex]:areaReply.area;let timedMeal;try{timedMeal=mealIntentFromArea(area);}catch{return;}selectedId=item.id;onChoose({...point,timedMeal});onPreparationChange();}}
  else if(target.dataset.restaurantMap){selectedId=item.id;onShowMap(`meal-food:${item.id}`);onPreparationChange();}
 });
 return {isBusy:()=>Boolean(controller),revokeContext(){if(destroyed)return;clear('changed',false);discoveryClearPending=true;container.hidden=true;},sync(){if(discoveryClearPending){discoveryClearPending=false;onDiscoveries([]);}render();},searchWindow:search,searchCorridor,getPreparationState,getPreparationGuard,prepareSourceAcceptance,cancel(){clear('cancelled');render();},destroy(){destroyed=true;clear();releaseMilo(container);}};
}
