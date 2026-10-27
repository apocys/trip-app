import {icon} from './icons.mjs';
import {departureEnergyForKind,departureEnergySummary,projectDepartureEnergy} from './departure-energy.mjs';
import {departureEnergyMessages} from './departure-energy-i18n.mjs';

const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
/** Inline trip-only prompt. The parent applies validated input through its existing
 * energy controller; this component never calls providers or persists the tank.
 * @param {{container:HTMLElement,getKind:()=>string,getLanguage:()=>string,getEnergyDraft?:()=>any,onApply?:(value:any)=>void,onChange?:()=>void,onDraftInput?:()=>void}} options */
export function createDepartureEnergyPrompt({container,getKind,getLanguage,getEnergyDraft=()=>({}),onApply=()=>{},onChange=()=>{},onDraftInput=onChange}){
 let state=departureEnergyForKind(getKind(),getEnergyDraft()),destroyed=false,applied=false,renderedMode=null;
 const messages=()=>departureEnergyMessages[getLanguage()==='fr'?'fr':'en'];
 const field=(key,label)=>`<label>${escape(label)}<input data-departure-field="${key}" type="text" inputmode="decimal" maxlength="14" autocomplete="off" value="${escape(state[key])}"></label>`;
 function updateSummary(){
  const value=departureEnergySummary(state),t=messages(),summary=container.querySelector('[data-departure-summary]'),feedback=container.querySelector('[data-departure-feedback]');
  if(summary)summary.textContent=value.status==='invalid'?t.invalid:value.status==='unknown'?t.missing:value.status==='below-reserve'?t.below:`${t.range} · ≈ ${new Intl.NumberFormat(getLanguage()==='fr'?'fr-FR':'en-GB').format(value.rangeKm)} km`;
  if(feedback)feedback.textContent=applied?(value.initialMilliUnits===null?t.unknownApplied:t.applied):'';
  for(const node of container.querySelectorAll('[data-departure-field]')){const input=/** @type {HTMLInputElement|HTMLSelectElement} */(node);if(value.invalid.includes(input.dataset.departureField))input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');}
  const button=/** @type {HTMLButtonElement} */(container.querySelector('[data-departure-apply]'));if(button)button.disabled=value.status==='invalid';
 }
 function render(){
  if(destroyed)return;
  const active=/** @type {HTMLInputElement|HTMLSelectElement} */(container.contains(document.activeElement)?document.activeElement:null),focused=active?.dataset.departureField,selection=active instanceof HTMLInputElement?[active.selectionStart,active.selectionEnd]:null;
  const switched=state.kind!==getKind();
  if(switched){state=departureEnergyForKind(getKind());applied=false;}
  const t=messages(),ev=state.kind==='ev',missing=!state.capacity||!state.consumption||!state.reserve,previous=/** @type {HTMLDetailsElement} */(container.querySelector('[data-departure-assumptions]')),opened=switched||renderedMode!==state.mode||!previous?state.mode!=='unknown'&&missing:previous.open;
  renderedMode=state.mode;
  const modes=ev?[['unknown',t.unknown],['percent',t.percent],['units',t.kwh]]:[['unknown',t.unknown],['units',t.units],['fraction',t.fraction]];
  container.innerHTML=`<section class="departure-energy" aria-label="${escape(t.title)}"><h3>${icon(ev?'bolt':'fuel')}${escape(t.title)}</h3><div class="departure-energy-level"><label>${escape(ev?t.battery:t.level)}<select data-departure-field="mode">${modes.map(([value,label])=>`<option value="${value}" ${state.mode===value?'selected':''}>${escape(label)}</option>`).join('')}</select></label>${state.mode==='fraction'?`<label>${escape(t.choose)}<select data-departure-field="level"><option value="">${escape(t.choose)}</option>${['quarter','half','three-quarters','full'].map(value=>`<option value="${value}" ${state.level===value?'selected':''}>${escape(t[value])}</option>`).join('')}</select></label>`:state.mode!=='unknown'?field('level',state.mode==='percent'?t.percent:ev?t.kwh:t.units):''}</div>${state.mode==='fraction'?`<p class="departure-energy-note">${escape(t.fractionHint)}</p>`:''}<details data-departure-assumptions ${opened?'open':''}><summary>${escape(t.assumptions)}</summary><p class="departure-energy-note">${escape(t.detailsHint)}</p><div class="departure-energy-fields">${field('capacity',ev?t.evCapacity:t.capacity)}${field('consumption',ev?t.evConsumption:t.consumption)}${field('reserve',ev?t.evReserve:t.reserve)}</div><p class="departure-energy-note">${escape(t.scope)}</p></details><p class="departure-energy-range" data-departure-summary role="status" aria-live="polite" aria-atomic="true"></p><button type="button" data-departure-apply>${icon('check')}${escape(t.apply)}</button><p class="departure-energy-feedback" data-departure-feedback role="status" aria-live="polite"></p></section>`;
  updateSummary();
  if(focused){const next=/** @type {HTMLInputElement|HTMLSelectElement} */(container.querySelector(`[data-departure-field="${focused}"]`)??container.querySelector('[data-departure-field="mode"]'));next?.focus({preventScroll:true});if(next instanceof HTMLInputElement&&selection&&selection[0]!==null&&selection[1]!==null)next.setSelectionRange(selection[0],selection[1]);}
 }
 function input(event){
  if(destroyed)return;
  const target=event.target;if(!(target instanceof HTMLInputElement||target instanceof HTMLSelectElement)||!target.hasAttribute('data-departure-field'))return;
  const key=target.dataset.departureField;if(event.type==='change'&&state[key]===target.value)return;
  state[key]=target.value;applied=false;
  if(key==='mode'){state.level='';render();/** @type {HTMLElement} */(container.querySelector('[data-departure-field="level"]')??container.querySelector('[data-departure-field="mode"]'))?.focus({preventScroll:true});}else updateSummary();
  onDraftInput();
 }
 function click(event){
  if(destroyed)return;
  const target=event.target;if(!(target instanceof Element)||!target.closest('[data-departure-apply]'))return;
  try{const value=projectDepartureEnergy(state);onApply(value);applied=true;updateSummary();}catch{applied=false;updateSummary();/** @type {HTMLElement} */(container.querySelector('[aria-invalid="true"]'))?.focus();}
 }
 container.addEventListener('input',input);container.addEventListener('change',input);container.addEventListener('click',click);render();
 return {render,snapshot(){return structuredClone(state);},sync(){if(destroyed)return;state=departureEnergyForKind(getKind(),getEnergyDraft());applied=false;renderedMode=null;render();},reset(){if(destroyed)return;const draft=getEnergyDraft();state=departureEnergyForKind(getKind(),{...draft,initial:''});applied=false;renderedMode=null;render();},destroy(){destroyed=true;container.removeEventListener('input',input);container.removeEventListener('change',input);container.removeEventListener('click',click);container.replaceChildren();}};
}
