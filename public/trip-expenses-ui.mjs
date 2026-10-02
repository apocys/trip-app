import {icon} from './icons.mjs';
import {parseEnergyDecimal} from './energy-plan-ui.mjs';
import {normalizeTripExpenses} from './trip-expenses.mjs';
import {tripExpensesMessages} from './trip-expenses-i18n.mjs';
const fields=['mealsCents','parkingCents','otherCents'];
const labels={mealsCents:'meals',parkingCents:'parking',otherCents:'other'};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** User-declared additional payments; opting out preserves the legacy cost policy. */
export function createTripExpenses({container,getLanguage,onChange,onFeedback=message=>{}}){
 let enabled=false,draft={mealsCents:'',parkingCents:'',otherCents:''},destroyed=false;
 const t=key=>tripExpensesMessages[getLanguage()==='fr'?'fr':'en'][key];
 const validAmount=raw=>raw.trim()===''||parseEnergyDecimal(raw,2,1000000000)!==null;
 function getExpenses(){
  if(!enabled)return undefined;
  const amounts={};
  for(const key of fields){const raw=draft[key];amounts[key]=raw.trim()===''?null:parseEnergyDecimal(raw,2,1000000000);if(raw.trim()!==''&&amounts[key]===null)throw new TypeError('expenses');}
  return normalizeTripExpenses({version:1,currency:'EUR',scope:'additional-trip-payments',...amounts});
 }
 function render(){
  if(destroyed)return;container.classList.add('trip-expenses');
  const focused=globalThis.document?.activeElement,key=focused&&container.contains(focused)?focused.getAttribute('data-trip-expenses-input'):null;
  container.innerHTML=`<div class="trip-expenses-card"><label class="trip-expenses-enable"><input type="checkbox" data-trip-expenses-enabled ${enabled?'checked':''}><span>${icon('wallet')}<b>${escape(t('enabled'))}</b><small>${escape(t('party'))}</small></span></label>${enabled?`<div class="trip-expenses-grid">${fields.map(field=>`<label for="trip-expenses-${field}" class="trip-expenses-field"><span>${icon(field==='mealsCents'?'food':field==='parkingCents'?'parking':'wallet')}${escape(t(labels[field]))}</span><span class="trip-expenses-currency"><span>€</span><input id="trip-expenses-${field}" type="text" inputmode="decimal" data-trip-expenses-input="${field}" value="${escape(draft[field])}" aria-invalid="${!validAmount(draft[field])}" aria-describedby="trip-expenses-hint"></span></label>`).join('')}</div><p class="trip-expenses-note" id="trip-expenses-hint">${escape(t('unknown'))}</p>`:''}<p class="trip-expenses-note">${escape(t('scope'))}</p></div>`;
  for(const node of container.querySelectorAll('[data-trip-expenses-input]'))node.setCustomValidity?.(validAmount(node.value)?'':t('invalid'));
  if(key){const input=container.querySelector(`[data-trip-expenses-input="${key}"]`);input?.focus({preventScroll:true});}
 }
 function setExpenses(value){const normalized=value===undefined?undefined:normalizeTripExpenses(value);enabled=normalized!==undefined;for(const key of fields)draft[key]=normalized?.[key]===null||normalized===undefined?'':(normalized[key]/100).toFixed(2);render();}
 function reset(){setExpenses(undefined);}
 const onInput=event=>{const node=event.target;if(!(node instanceof HTMLInputElement)||!node.hasAttribute('data-trip-expenses-input'))return;const field=node.getAttribute('data-trip-expenses-input');if(!fields.includes(field))return;draft[field]=node.value;const valid=node.value.trim()===''||parseEnergyDecimal(node.value,2,1000000000)!==null;node.setCustomValidity?.(valid?'':t('invalid'));node.setAttribute?.('aria-invalid',String(!valid));onChange();};
 const onToggle=event=>{const node=event.target;if(!(node instanceof HTMLInputElement)||!node.hasAttribute('data-trip-expenses-enabled'))return;enabled=node.checked;render();onChange();};
 container.addEventListener('input',onInput);container.addEventListener('change',onToggle);render();
 return {render,getExpenses,setExpenses,reset,destroy(){destroyed=true;container.removeEventListener('input',onInput);container.removeEventListener('change',onToggle);}};
}
