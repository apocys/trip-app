import {icon} from './icons.mjs';
import {retainEvEnergyResults,evEnergySourceKey,evEnergySourceExpiry,evEnergySessionInventory} from './ev-energy.mjs';
import {parseEnergyDecimal} from './energy-plan-ui.mjs';
import {chargingJourneysMessages} from './charging-journeys-i18n.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const human=value=>String(value??'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').replace(/[+-]?\d{1,3}[.,]\d{3,}\s*[,;]\s*[+-]?\d{1,3}[.,]\d{3,}/g,'').replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi,'').trim().slice(0,240);
const key=value=>{try{return JSON.stringify(value);}catch{return '';}};
const clone=value=>structuredClone(value);
const instant=value=>typeof value==='number'?value:Date.parse(value??'');
const draft=()=>({compatible:false,eligible:false,rest:'',fees:''});

/** A deliberate finite pool of fixed EV quotes; this controller never queries providers or applies a trip. */
export function createChargingJourneys({container,t:translate=name=>'',getLanguage,getCurrent,onChange=()=>{}}){
 let records=[],selected=new Set(),declarations={},baseKey='',lost=false,status='',busy=false,open=true,expiryTimer=null,destroyed=false,rendering=false,renderAgain=false;
 const language=()=>getLanguage()==='fr'?'fr':'en',t=name=>chargingJourneysMessages[language()][name]??translate(name)??'';
 const current=()=>{try{return getCurrent();}catch{return null;}};
 const online=()=>globalThis.navigator?.onLine!==false;
 const sources=()=>records.flatMap(row=>row.sources).filter(source=>{try{evEnergySourceExpiry(source);return true;}catch{return false;}});
 const find=id=>sources().find(source=>evEnergySourceKey(source)===id);
 const baseContext=value=>value?.snapshot?key({kind:value.settings?.vehicle?.kind,road:value.snapshot.result?.quoteToken,route:value.snapshot.selectedRouteId,origin:value.snapshot.origin,destination:value.snapshot.destination,stops:value.snapshot.stops}):baseKey;
 function capture(){container.querySelectorAll('[data-charging-journeys-rest],[data-charging-journeys-fees]').forEach(node=>{const id=node.getAttribute('data-source');if(selected.has(id))(declarations[id]??=draft())[node.hasAttribute('data-charging-journeys-rest')?'rest':'fees']=node.value;});}
 function check(){
  if(!records.length&&!selected.size&&!busy){baseKey='';clearTimeout(expiryTimer);return null;}
  const value=current(),next=baseContext(value);if(baseKey&&next!==baseKey){lost ||= selected.size>0;selected.clear();declarations={};status='changed';}baseKey=next;
  const fresh=retainEvEnergyResults(records,null),valid=new Set(fresh.flatMap(row=>row.sources).filter(source=>{try{evEnergySourceExpiry(source);return true;}catch{return false;}}).map(evEnergySourceKey));records=fresh;
  if([...selected].some(id=>!valid.has(id))){lost=true;selected=new Set([...selected].filter(id=>valid.has(id)));status='expired';}
  clearTimeout(expiryTimer);const deadlines=sources().map(source=>evEnergySourceExpiry(source));if(deadlines.length)expiryTimer=setTimeout(()=>{if(!destroyed)render();},Math.min(2147483647,Math.max(1,Math.min(...deadlines)-Date.now()+1)));
  return value;
 }
 const fixed=value=>new Set([value?.snapshot?.origin,...(value?.snapshot?.stops??[]).map(stop=>stop.point),value?.snapshot?.destination].filter(Boolean).map(point=>key(point.coordinates)));
 const vehicles=value=>new Set((value?.energyDraft?.stops??[]).flatMap(row=>row.offers??[]).filter(offer=>offer.sourceMode==='ev-session').map(offer=>offer.evSource?.vehicleId));
 function assumptions(id){const d=declarations[id]??draft(),breakMinutes=parseEnergyDecimal(d.rest,0,1440),extraCostCents=d.fees.trim()===''?null:parseEnergyDecimal(d.fees,2,1000000000);return d.compatible===true&&d.eligible===true&&breakMinutes!==null&&(d.fees.trim()===''||extraCostCents!==null)?{compatible:true,eligible:true,breakMinutes,extraCostCents}:null;}
 function result(value){
  const unavailable=reason=>({status:'unavailable',reason});
  if(destroyed||busy)return unavailable('busy');if(!online())return unavailable('offline');if(lost)return unavailable(status==='changed'?'changed':'expired');if(!selected.size)return {status:'ready',selection:null};
  if(selected.size>2||(value?.snapshot?.stops??[]).length+selected.size>8)return unavailable('charging-pool-limit');
  if(!value||value.energyDraft?.joint!==true||value.journey?.energy?.vehicle?.kind!=='ev'||value.settings?.vehicle?.kind!=='ev')return unavailable('profile');
  const road=value.snapshot?.result;if(value.snapshot?.historical||road?.status!=='ready'||road.dataMode!=='provider-reference'||!road.routes?.some(row=>row.id===value.snapshot.selectedRouteId))return unavailable('profile');if(instant(road.quoteExpiresAt)<=Date.now()||value.sourceExpiry!==undefined&&instant(value.sourceExpiry)<=Date.now())return unavailable('expired');
  const pool=[...selected].map(find),fixedPoints=fixed(value),points=new Set(),models=vehicles(value);
  for(let i=0;i<pool.length;i++){const source=pool[i];if(!source)return unavailable('expired');const coordinates=key(source.point.coordinates);if(fixedPoints.has(coordinates)||points.has(coordinates))return unavailable('existing');points.add(coordinates);models.add(source.vehicleId);if(!evEnergySessionInventory(source,value.journey.energy.vehicle.capacityMilliUnits))return unavailable('capacity');if(!assumptions([...selected][i]))return unavailable('invalid');}
  if(models.size!==1)return unavailable('vehicle');
  return {status:'ready',selection:clone({selections:pool.map(source=>({source,...assumptions(evEnergySourceKey(source))}))})};
 }
 function render(options={}){
  if(destroyed)return;if(rendering){renderAgain=true;return;}rendering=true;
  try{renderContents(options);}finally{rendering=false;if(renderAgain){renderAgain=false;queueMicrotask(()=>render({captureInputs:false}));}}
 }
 function renderContents({captureInputs=true}={}){
  if(destroyed)return;const panel=container.querySelector('[data-charging-journeys-panel]');if(panel)open=panel.open;if(captureInputs)capture();
  const focused=globalThis.document?.activeElement,focusKey=focused&&container.contains(focused)?focused.getAttribute('data-charging-journeys-focus'):null,range=typeof HTMLInputElement!=='undefined'&&focused instanceof HTMLInputElement&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;
  const value=check(),available=sources(),visible=[...available.filter(source=>selected.has(evEnergySourceKey(source))),...available.filter(source=>!selected.has(evEnergySourceKey(source))).slice(-40)],selection=result(value);
  const reason=busy?'busy':!online()?'offline':status||(selection.status==='unavailable'?selection.reason:selected.size?'ready':!available.length?'empty':'');
  container.classList.add('overnight-journeys');
  const number=value=>new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:3}).format(value),money=cents=>new Intl.NumberFormat(language()==='fr'?'fr-FR':'en-GB',{style:'currency',currency:'EUR'}).format(cents/100);
  const field=(id,name,label,values)=>`<label class="overnight-stay"><span>${icon(name==='rest'?'bed':'wallet')}${escape(t(label))}</span><input type="text" inputmode="${name==='rest'?'numeric':'decimal'}" data-charging-journeys-${name} data-source="${escape(id)}" data-charging-journeys-focus="${escape(name+'-'+id)}" value="${escape(values[name])}" ${name==='rest'?'required':''} ${busy?'disabled':''}></label>`;
  container.innerHTML=`<details class="overnight-panel" data-charging-journeys-panel ${open?'open':''}><summary>${icon('bolt')}<span>${escape(t('title'))}<small>${escape(t('intro'))}</small></span>${icon('chevron')}</summary><div class="overnight-body"><p class="overnight-note">${selected.size} ${escape(t('selected'))} · ${escape(t('scope'))}</p>${visible.length?`<div class="overnight-choices">${visible.map(source=>{const id=evEnergySourceKey(source),chosen=selected.has(id),values=declarations[id]??draft(),existing=fixed(value).has(key(source.point.coordinates));return `<article class="overnight-journeys-version"><label class="overnight-journeys-combined"><input type="checkbox" data-charging-journeys-source="${escape(id)}" data-charging-journeys-focus="${escape('source-'+id)}" ${chosen?'checked':''} ${busy||existing?'disabled':''}><span>${icon('bolt')}${escape(t('choose'))}</span></label><span class="overnight-place">${icon('pin')}<span>${escape(human(source.point.label))}</span></span><span class="overnight-room">${escape(human(source.tariffLabel))} · ${escape(source.plug.toUpperCase())} · ${number(source.powerKw)} kW</span><span class="overnight-room">${icon('car')}${escape(human(source.vehicleLabel))}</span><div class="overnight-journeys-auto-cost"><span>${icon('bolt')}${number(source.purchaseMilliUnits/1000)} kWh · ${number(source.socStart)}% → ${number(source.socEnd)}%</span><span>${icon('clock')}${number(source.durationSeconds/60)} min</span><span>${icon('wallet')}${escape(money(source.sessionCents))}<small>${escape(t('quoted'))}</small></span></div><p class="overnight-note">${escape(t('start'))} ${String(Math.floor(source.startTimeMinutes/60)).padStart(2,'0')}:${String(source.startTimeMinutes%60).padStart(2,'0')}</p>${existing?`<p class="overnight-note">${escape(t('existing'))}</p>`:''}${chosen?`<div class="overnight-journeys-grid">${field(id,'rest','rest',values)}${field(id,'fees','fees',values)}</div><p class="overnight-note">${escape(t('unknown'))}</p>${['compatible','eligible'].map(name=>`<label class="overnight-journeys-combined"><input type="checkbox" data-charging-journeys-${name}="${escape(id)}" data-charging-journeys-focus="${escape(name+'-'+id)}" ${values[name]?'checked':''} ${busy?'disabled':''}><span>${escape(t(name))}</span></label>`).join('')}`:''}</article>`;}).join('')}</div>`:''}<p class="overnight-status" role="status" aria-live="polite" data-charging-journeys-status>${escape(t(reason==='charging-pool-limit'?'limit':reason))}</p><p class="overnight-note">${escape(t('arrival'))}</p><button type="button" class="overnight-button" data-charging-journeys-clear ${busy?'disabled':''}>${icon('route')}${escape(t('clear'))}</button></div></details>`;
  if(focusKey){const node=[...container.querySelectorAll('[data-charging-journeys-focus]')].find(node=>node.getAttribute('data-charging-journeys-focus')===focusKey);if(node&&typeof node.focus==='function'){node.focus({preventScroll:true});if(range&&typeof node.setSelectionRange==='function')node.setSelectionRange(range[0],range[1]);}}
  onChange();
 }
 function getAutomaticSelection(){if(destroyed)return {status:'unavailable',reason:'changed'};capture();return result(check());}
 function getReviewKey(){capture();check();return key({records,selected:[...selected],declarations,lost,busy,destroyed});}
 function setEvResult(data){if(destroyed)return;capture();check();const next=retainEvEnergyResults(records,data);records=next;if(data?.status==='ready'&&next.some(row=>row.sessionToken===data.sessionToken))busy=false;render();}
 function setBusy(value){if(destroyed||busy===Boolean(value))return;busy=Boolean(value);render();}
 function change(event){const node=event.target;if(!(node instanceof HTMLInputElement)||node.disabled||busy||!['source','compatible','eligible'].some(name=>node.hasAttribute('data-charging-journeys-'+name)))return;capture();const value=check();
  if(node.hasAttribute('data-charging-journeys-source')){const id=node.getAttribute('data-charging-journeys-source'),source=find(id);if(!source)return;if(node.checked&&!selected.has(id)){const chosen=[...selected].map(find).filter(Boolean),models=vehicles(value);chosen.forEach(row=>models.add(row.vehicleId));models.add(source.vehicleId);status=fixed(value).has(key(source.point.coordinates))?'existing':chosen.some(row=>key(row.point.coordinates)===key(source.point.coordinates))?'duplicate':models.size!==1?'vehicle':selected.size>=2?'limit':'';if(status){node.checked=false;render();return;}selected.add(id);declarations[id]??=draft();}else if(!node.checked){selected.delete(id);delete declarations[id];}lost=false;status='';}
  else for(const name of ['compatible','eligible'])if(node.hasAttribute('data-charging-journeys-'+name)){const id=node.getAttribute('data-charging-journeys-'+name);if(!selected.has(id))return;(declarations[id]??=draft())[name]=node.checked;status='';break;}
  render({captureInputs:false});
 }
 function input(event){const node=event.target;if(!(node instanceof HTMLInputElement)||node.disabled||busy)return;const id=node.getAttribute('data-source');if(!selected.has(id))return;const field=node.hasAttribute('data-charging-journeys-rest')?'rest':node.hasAttribute('data-charging-journeys-fees')?'fees':null;if(!field)return;(declarations[id]??=draft())[field]=node.value;status='';render({captureInputs:false});}
 function click(event){const node=event.target instanceof Element?event.target.closest?.('[data-charging-journeys-clear]'):null;if(!node||node.disabled||busy)return;selected.clear();declarations={};lost=false;status='';render({captureInputs:false});}
 function toggle(event){if(event.target===container.querySelector('[data-charging-journeys-panel]'))open=event.target.open;}
 function clearAuthority(event){lost ||= selected.size>0;selected.clear();declarations={};records=[];status=event?.type==='offline'?'offline':'changed';render({captureInputs:false});}
 container.addEventListener('change',change);container.addEventListener('input',input);container.addEventListener('click',click);container.addEventListener('toggle',toggle,true);globalThis.addEventListener?.('offline',clearAuthority);globalThis.addEventListener?.('pagehide',clearAuthority);render();
 return {revokeContext(){if(destroyed)return;clearTimeout(expiryTimer);status='changed';for(const values of Object.values(declarations)){values.compatible=false;values.eligible=false;}},render,setEvResult,setBusy,isBusy:()=>Boolean(busy),getAutomaticSelection,getReviewKey,refreshSelection:render,syncSelection:render,destroy(){destroyed=true;clearTimeout(expiryTimer);container.removeEventListener('change',change);container.removeEventListener('input',input);container.removeEventListener('click',click);container.removeEventListener('toggle',toggle,true);globalThis.removeEventListener?.('offline',clearAuthority);globalThis.removeEventListener?.('pagehide',clearAuthority);records=[];selected.clear();container.replaceChildren();}};
}
