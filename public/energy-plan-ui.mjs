import {icon} from './icons.mjs';
import {normalizeTripStops,tripWaypointPoints} from './trip-stops.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const profileFields=['capacity','initial','reserve','consumption','minimum','timeValue','maxExtra','inventoryPrice'];
const emptyDraft=()=>({capacity:'',initial:'',reserve:'',consumption:'',minimum:'',timeValue:'',maxExtra:'',inventoryPrice:'',mode:'equal-inventory',stops:[]});
const blankStop=id=>({id,pause:'',cost:'',required:false,offers:[]});
const issueKeys={'unknown-costs':'energyUnknownCosts','unequal-terminal-inventory':'energyUnequal','inventory-value-missing':'energyValueMissing','search-limit':'energySearchLimit','no-feasible':'energyNoFeasible'};

/** Exact decimal projection; exponent notation and excess precision never become an assumption. */
export function parseEnergyDecimal(raw,places=3,max=1000000000){
 if(typeof raw!=='string'||![0,2,3].includes(places)||!Number.isSafeInteger(max)||max<0)return null;
 const value=raw.trim(),pattern=places?new RegExp(`^\\d{1,10}(?:[.,]\\d{1,${places}})?$`):/^\d{1,10}$/;
 if(!pattern.test(value))return null;
 const [whole,fraction='']=value.replace(',','.').split('.'),scaled=BigInt(whole)*10n**BigInt(places)+BigInt(fraction.padEnd(places,'0')||'0');
 return scaled<=BigInt(max)?Number(scaled):null;
}
function sourceContext(snapshot,kind,stops){
 if(!snapshot||snapshot.historical||snapshot.result?.dataMode!=='provider-reference'||!['petrol','diesel','ev'].includes(kind))return null;
 let normalized;try{normalized=normalizeTripStops(stops);}catch{return null;}
 const result=snapshot.result,routes=result.routes;
 if(typeof result.quoteToken!=='string'||!result.quoteToken||result.quoteToken.length>1000||!Array.isArray(routes)||!routes.length||routes.length>3||routes.some(route=>typeof route.id!=='string'||!route.id||route.id.length>100)||new Set(routes.map(route=>route.id)).size!==routes.length||JSON.stringify(result.waypoints??[])!==JSON.stringify(tripWaypointPoints(normalized)))return null;
 const expiry=Date.parse(result.quoteExpiresAt??'');if(Number.isFinite(expiry)&&expiry<=Date.now())return null;
 return {quoteToken:result.quoteToken,routeIds:routes.map(route=>route.id),stops:normalized};
}

/** Pure request projection for the source-bound endpoint; all transactions are user declarations. */
export function energyRequestFromDraft(snapshot,kind,stops,draft){
 const context=sourceContext(snapshot,kind,stops);if(!context)throw Object.assign(new TypeError('source'),{fields:[]});
 const errors=[];
 const number=(raw,places,max,path,optional=false)=>{
  if(optional&&typeof raw==='string'&&!raw.trim())return null;
  const value=parseEnergyDecimal(raw,places,max);if(value===null)errors.push(path);return value;
 };
 const capacity=number(draft.capacity,3,1000000000,'capacity'),initial=number(draft.initial,3,1000000000,'initial'),reserve=number(draft.reserve,3,1000000000,'reserve'),consumption=number(draft.consumption,3,2000000,'consumption'),minimum=number(draft.minimum,3,1000000000,'minimum');
 if(capacity===0)errors.push('capacity');if(consumption===0)errors.push('consumption');
 for(const [key,value]of Object.entries({initial,reserve,minimum}))if(value!==null&&capacity!==null&&value>capacity)errors.push(key);
 const valueOfTimeCentsPerHour=number(draft.timeValue,2,10000000,'timeValue'),maxExtraMinutes=number(draft.maxExtra,0,525600,'maxExtra',true);
 if(!['equal-inventory','explicit-inventory-value'].includes(draft.mode))errors.push('mode');
 const inventoryPrice=draft.mode==='explicit-inventory-value'?number(draft.inventoryPrice,3,100000,'inventoryPrice'):null;
 const projected=context.stops.map((stop,index)=>{
  const row=draft.stops.find(item=>item.id===stop.id),prefix=`stop.${index}`;
  if(!row){errors.push(`${prefix}.pause`);return null;}
  const pause=number(row.pause,0,525600,`${prefix}.pause`),cost=number(row.cost,2,1000000000,`${prefix}.cost`,true);
  if(typeof row.required!=='boolean')errors.push(`${prefix}.required`);
  if(!Array.isArray(row.offers)||row.offers.length>32){errors.push(`${prefix}.offers`);return null;}
  const energyOffers=row.offers.map((offer,offerIndex)=>{
   const key=`${prefix}.offer.${offerIndex}`,quantity=number(offer.quantity,3,capacity??1000000000,`${key}.quantity`),from=kind==='ev'?number(offer.from,3,capacity??1000000000,`${key}.from`):null,duration=number(offer.duration,0,525600,`${key}.duration`),price=number(offer.price,2,1000000000,`${key}.price`,true);
   if(quantity===0)errors.push(`${key}.quantity`);
   if(from!==null&&quantity!==null&&capacity!==null&&from+quantity>capacity)errors.push(`${key}.quantity`);
   return {id:offer.id,purchaseMilliUnits:quantity,fromMilliUnits:from,durationSeconds:duration===null?null:duration*60,costCents:price,unknownComponents:[]};
  });
  return {id:stop.id,point:{label:stop.point.label,coordinates:[...stop.point.coordinates]},elapsedSeconds:pause===null?null:pause*60,costs:[{id:'other-stop',cents:cost}],energyRequired:row.required,energyOffers};
 });
 if(errors.length)throw Object.assign(new TypeError('assumptions'),{fields:[...new Set(errors)]});
 return {quoteToken:context.quoteToken,routeIds:context.routeIds,vehicle:{kind,capacityMilliUnits:capacity,initialMilliUnits:initial,reserveMilliUnits:reserve,consumptionMilliUnitsPer100Km:consumption},stops:projected,terminal:{minimumMilliUnits:minimum,comparisonMode:draft.mode,inventoryPriceMilliEurosPerUnit:inventoryPrice},ranking:{valueOfTimeCentsPerHour,maxExtraSeconds:maxExtraMinutes===null?null:maxExtraMinutes*60}};
}

/** In-memory finite transaction assumptions. Only the explicit assess button sends a request. */
export function createEnergyPlanner({container,t,getLanguage,getKind,getStops,onFeedback=message=>{}}){
 let snapshot=null,draft=emptyDraft(),kind=getKind(),identity='',renderIdentity='',result=null,status='',controller=null,generation=0,destroyed=false,visible=3,offerSequence=0,preserveOpen=false,expiryTimer=null;
 const q=selector=>container.querySelector(selector),unit=()=>t(kind==='ev'?'energyKwh':'energyLitres');
 const stops=()=>{try{return normalizeTripStops(getStops());}catch{return [];}};
 const money=cents=>new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(cents/100);
 const energy=value=>`${new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:3}).format(value/1000)} ${unit()}`;
 const duration=seconds=>{const minutes=Math.ceil(seconds/60);return `${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}`;};
 function syncStops(){const list=stops();draft.stops=list.map(stop=>draft.stops.find(row=>row.id===stop.id)??blankStop(stop.id));return list;}
 function capture(){for(const field of container.querySelectorAll('[data-energy-path]')){
  const input=/** @type {HTMLInputElement|HTMLSelectElement} */(field),path=input.dataset.energyPath;
  if(profileFields.includes(path)||path==='mode')draft[path]=input.value;
  else {const parts=path.split('.'),row=draft.stops[Number(parts[1])];if(!row)continue;if(parts[2]==='offer'){const offer=row.offers[Number(parts[3])];if(offer)offer[parts[4]]=input.value;}else row[parts[2]]=parts[2]==='required'?/** @type {HTMLInputElement} */(input).checked:input.value;}
 }}
 function invalidate(nextStatus=''){generation++;controller?.abort();controller=null;result=null;visible=3;status=nextStatus;}
 function field(path,label,value,{optional=false,places=3}={}){const id=`${container.id||'energy'}-${path.replace(/\./g,'-')}`;return `<label for="${escape(id)}">${escape(label)}<input id="${escape(id)}" data-energy-path="${escape(path)}" type="text" inputmode="${places?'decimal':'numeric'}" autocomplete="off" maxlength="16" ${optional?`placeholder="${escape(t('energyOptional'))}"`:''} value="${escape(value)}"></label>`;}
 function stopMarkup(stop,index){const row=draft.stops[index],prefix=`stop.${index}`;return `<li class="energy-stop" data-energy-stop="${index}"><div class="energy-place">${icon(stop.kind==='stay'?'bed':'pin')}<strong>${escape(stop.point.label)}</strong></div><div class="energy-grid">${field(`${prefix}.pause`,t('energyPause'),row.pause,{places:0})}${field(`${prefix}.cost`,t('energyStopCost'),row.cost,{optional:true,places:2})}</div><p class="energy-note">${escape(t('energyPauseNote'))} ${escape(t('energyUnknownHint'))}</p><label class="energy-required"><input type="checkbox" data-energy-path="${prefix}.required" ${row.required?'checked':''}><span>${escape(t('energyRequired'))}</span></label><div class="energy-options">${row.offers.map((offer,offerIndex)=>{const key=`${prefix}.offer.${offerIndex}`;return `<section class="energy-offer" data-energy-offer="${escape(offer.id)}"><div class="energy-offer-head"><strong>${escape(t('energyOption'))} ${offerIndex+1}</strong><button type="button" class="energy-button" data-energy-remove="${index}:${offerIndex}" aria-label="${escape(t('energyRemove'))} ${offerIndex+1}">${icon('close')}</button></div><div class="energy-grid">${field(`${key}.quantity`,`${t('energyQuantity')} · ${unit()}`,offer.quantity)}${kind==='ev'?field(`${key}.from`,`${t('energyFrom')} · ${unit()}`,offer.from):''}${field(`${key}.price`,t('energyTransaction'),offer.price,{optional:true,places:2})}${field(`${key}.duration`,t('energyDuration'),offer.duration,{places:0})}</div></section>`;}).join('')}</div><button type="button" class="energy-button" data-energy-add="${index}" ${row.offers.length>=32?'disabled':''}>${icon('fuel')}${escape(t('energyAdd'))}</button></li>`;}
 function renderOutput(){
  if(destroyed)return;const output=q('[data-energy-results]'),statusNode=q('[data-energy-status]'),summary=q('[data-energy-summary]'),compare=q('[data-energy-compare]'),cancel=q('[data-energy-cancel]');if(!output)return;
  statusNode.textContent=status?t(status):'';compare.disabled=Boolean(controller)||!sourceContext(snapshot,kind,stops());cancel.hidden=!controller;
  summary.textContent=result?`${result.plans?.length??0} ${t('energyCount')}`:t('energySet');
  if(!result){output.replaceChildren();return;}
  const plans=Array.isArray(result.plans)?result.plans:[],message=result.status==='no-feasible'?'energyNoFeasible':result.status==='search-limit'?'energySearchLimit':issueKeys[result.recommendationBasis];
  const roadIds=snapshot?.result?.routes?.map(route=>route.id)??[];
  output.innerHTML=`${message?`<p class="energy-status" data-energy-issue="${escape(result.recommendationBasis||result.status)}">${escape(t(message))}</p>`:''}<div class="energy-cards">${plans.slice(0,visible).map((plan,index)=>{
   const recommended=result.status!=='search-limit'&&result.recommendedPlanId===plan.planId,cheapest=result.status!=='search-limit'&&result.cheapestPlanId===plan.planId,cash=plan.cashCostCents;
   const actions=Array.isArray(plan.actions)?plan.actions:[];
   return `<article class="energy-card ${recommended?'is-recommended':''}" data-energy-plan="${escape(plan.planId)}"><div class="energy-card-head"><strong>${escape(t('energyOption'))} ${index+1} · ${escape(t('energyRoad'))} ${Math.max(1,roadIds.indexOf(plan.candidateId)+1)}</strong>${recommended||cheapest?`<span class="energy-pick">${escape(t(recommended?'energyRecommended':'energyCheapest'))}</span>`:''}</div><div class="energy-facts"><span>${escape(t(cash===null?'energySubtotal':'energyCash'))}<strong>${escape(money(plan.knownSubtotalCents))}${cash===null?' + ?':''}</strong></span><span>${escape(t('energyElapsed'))}<strong>${escape(duration(plan.elapsedSeconds))}</strong></span><span>${escape(t('energyArrival'))}<strong>${escape(energy(plan.terminalMilliUnits))}</strong></span></div><ul class="energy-purchases">${actions.length?actions.map(action=>{const stop=stops().find(item=>item.id===action.stopId);return `<li>${icon(kind==='ev'?'bolt':'fuel')}<span>${escape(stop?.point.label??t('energyStops'))} · <b>${escape(energy(action.purchaseMilliUnits))}</b>${action.costCents===null?' · ?':` · ${escape(money(action.costCents))}`}</span></li>`;}).join(''):`<li>${icon('check')}<span>${escape(t('energyNoPurchase'))}</span></li>`}</ul>${plan.terminalInventoryValueCents!==null&&plan.terminalInventoryValueCents!==undefined?`<p class="energy-note energy-inventory">${escape(t('energyInventoryCredit'))}: ${escape(money(plan.terminalInventoryValueCents))}${plan.adjustedCostCents!==null?` · ${escape(t('energyAdjusted'))}: <strong>${escape(money(plan.adjustedCostCents))}</strong>`:''}</p>`:''}</article>`;
  }).join('')}</div>${plans.length>visible?`<button type="button" class="energy-button" data-energy-more>${escape(t('energyShowMore'))} · ${plans.length-visible} ${escape(t('energyRemaining'))}</button>`:''}`;
 }
 function render(){
  if(destroyed)return;capture();const nextKind=getKind();
  if(nextKind!==kind){preserveOpen=q('[data-energy-panel]')?.open??false;kind=nextKind;draft=emptyDraft();renderIdentity='';container.replaceChildren();invalidate('energyResetUnits');}
  const list=syncStops(),nextContext=JSON.stringify([kind,snapshot?.selectedRouteId,snapshot?.result?.quoteToken,snapshot?.result?.quoteExpiresAt,snapshot?.result?.fetchedAt,snapshot?.result?.routes,snapshot?.result?.waypoints,list.map(stop=>[stop.id,stop.point])]);
  if(nextContext!==identity){if(identity&&status!=='energyResetUnits')invalidate();identity=nextContext;}
  if(result&&!sourceContext(snapshot,kind,list))invalidate('energySource');
  container.hidden=!snapshot;if(!snapshot)return;
  const next=JSON.stringify([getLanguage(),kind,list.map(stop=>[stop.id,stop.point.label,stop.kind])]);
  if(next!==renderIdentity||!q('[data-energy-panel]')){
   const open=q('[data-energy-panel]')?.open??preserveOpen,focused=container.contains(document.activeElement)?/** @type {HTMLElement} */(document.activeElement).dataset.energyPath:null;renderIdentity=next;preserveOpen=false;
   container.innerHTML=`<details class="energy-panel" data-energy-panel ${open?'open':''}><summary>${icon(kind==='ev'?'bolt':'fuel')}<span>${escape(t('energyTitle'))}<small data-energy-summary></small></span>${icon('chevron')}</summary><div class="energy-body"><p class="energy-note">${escape(t('energyManual'))}</p><div class="energy-grid">${[['capacity','energyCapacity'],['initial','energyInitial'],['reserve','energyReserve'],['consumption','energyConsumption'],['minimum','energyTerminal']].map(([key,label])=>field(key,`${t(label)} · ${unit()}`,draft[key])).join('')}${field('timeValue',t('energyTimeValue'),draft.timeValue,{places:2})}${field('maxExtra',t('energyExtra'),draft.maxExtra,{places:0,optional:true})}</div><label for="energy-inventory-mode">${escape(t('energyInventory'))}<select id="energy-inventory-mode" data-energy-path="mode"><option value="equal-inventory" ${draft.mode==='equal-inventory'?'selected':''}>${escape(t('energyEqual'))}</option><option value="explicit-inventory-value" ${draft.mode==='explicit-inventory-value'?'selected':''}>${escape(t('energyValued'))}</option></select></label><div data-energy-valuation ${draft.mode==='equal-inventory'?'hidden':''}>${field('inventoryPrice',t('energyInventoryPrice'),draft.inventoryPrice)}</div><p class="energy-note">${escape(t('energyInventoryNote'))}</p>${list.length?`<ol class="energy-stops" data-energy-stops>${list.map(stopMarkup).join('')}</ol><p class="energy-note">${escape(t('energyTransactionNote'))}</p>`:''}<div class="energy-actions"><button type="button" class="energy-button energy-primary" data-energy-compare>${icon('route')}${escape(t('energyCompare'))}</button><button type="button" class="energy-button" data-energy-cancel hidden>${escape(t('energyCancel'))}</button><button type="button" class="energy-button" data-energy-clear>${icon('close')}${escape(t('energyClear'))}</button></div><p class="energy-status" data-energy-status role="status" aria-live="polite"></p><div data-energy-results aria-live="polite"></div><p class="energy-note">${escape(t('energyScope'))}</p></div></details>`;
   if(focused)q(`[data-energy-path="${focused}"]`)?.focus({preventScroll:true});
  }
  renderOutput();
 }
 async function assess(){
  capture();let request;
  container.querySelectorAll('[aria-invalid]').forEach(node=>node.removeAttribute('aria-invalid'));
  try{request=energyRequestFromDraft(snapshot,kind,stops(),draft);}catch(error){status=error.message==='source'?'energySource':'energyInvalid';for(const path of error.fields??[])q(`[data-energy-path="${path}"]`)?.setAttribute('aria-invalid','true');renderOutput();const first=q('[aria-invalid=true]');first?.focus();onFeedback(t(status));return;}
  invalidate('energySearching');const version=generation,active=new AbortController();controller=active;renderOutput();
  try{
   const response=await fetch('/api/energy-trip',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),signal:active.signal});
   if(!response.ok)throw Object.assign(new Error('assessment'),{feedbackKey:response.status===400?'energyCheckSource':response.status===413?'energyTooLarge':response.status===429?'energyRetry':'energyFailure'});
   const data=await response.json();
   if(destroyed||version!==generation||active.signal.aborted)return;
   if(!['ready','no-feasible','search-limit'].includes(data.status)||!Array.isArray(data.plans)||data.plans.length>2000)throw new Error('failed');
   result=data;status='';
  }catch(error){if(!destroyed&&version===generation&&!active.signal.aborted)status=error.feedbackKey??'energyFailure';}
  finally{if(controller===active){controller=null;renderOutput();}}
 }
 function input(event){const target=event.target;if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement)||!target.hasAttribute('data-energy-path'))return;capture();target.removeAttribute('aria-invalid');invalidate('energyEdited');const valuation=q('[data-energy-valuation]');if(valuation)valuation.hidden=draft.mode==='equal-inventory';renderOutput();}
 function click(event){const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement)||!container.contains(button))return;
  if(button.hasAttribute('data-energy-compare')){void assess();return;}
  if(button.hasAttribute('data-energy-cancel')){invalidate();renderOutput();return;}
  if(button.hasAttribute('data-energy-clear')){reset();q('[data-energy-path="capacity"]')?.focus();return;}
  if(button.hasAttribute('data-energy-more')){const previous=visible;visible+=3;renderOutput();const more=q('[data-energy-more]');if(more)more.focus();else{const card=container.querySelectorAll('[data-energy-plan]')[previous];if(card){card.setAttribute('tabindex','-1');card.focus();}}return;}
  capture();let index,focus;
  if(button.dataset.energyAdd!==undefined){index=Number(button.dataset.energyAdd);const row=draft.stops[index];if(!row||row.offers.length>=32)return;row.offers.push({id:`manual-${++offerSequence}`,quantity:'',from:'',price:'',duration:''});focus=`stop.${index}.offer.${row.offers.length-1}.quantity`;}
  else if(button.dataset.energyRemove){const parts=button.dataset.energyRemove.split(':').map(Number);index=parts[0];const row=draft.stops[index];if(!row||!row.offers[parts[1]])return;row.offers.splice(parts[1],1);focus=`stop.${index}.pause`;}else return;
  invalidate('energyEdited');const row=q(`[data-energy-stop="${index}"]`);if(row)row.outerHTML=stopMarkup(stops()[index],index);renderOutput();q(`[data-energy-path="${focus}"]`)?.focus();
 }
 function reset(){preserveOpen=q('[data-energy-panel]')?.open??false;invalidate();draft=emptyDraft();renderIdentity='';container.replaceChildren();render();}
 container.addEventListener('input',input);container.addEventListener('change',input);container.addEventListener('click',click);
 return {setSnapshot(value){if(destroyed)return;clearTimeout(expiryTimer);snapshot=value;render();const expires=Date.parse(value?.result?.quoteExpiresAt??'');if(Number.isFinite(expires)&&expires>Date.now())expiryTimer=setTimeout(()=>{invalidate('energySource');renderOutput();},Math.min(expires-Date.now()+5,2147483647));},render,reset,destroy(){destroyed=true;clearTimeout(expiryTimer);invalidate();container.removeEventListener('input',input);container.removeEventListener('change',input);container.removeEventListener('click',click);container.replaceChildren();}};
}
