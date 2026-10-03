import {icon} from './icons.mjs';
import {tripInterfaceMessages} from './trip-interface-i18n.mjs';

const hiddenPanels=new Set(['trip-input-checks','trip-expenses','energy-planning','itinerary-comparison','live-planning','overnight-alternatives','overnight-journeys','real-stays','stay-comparison','contact-options']);

/** Local presentation only. Existing controllers retain their DOM and inputs.
 * @param {{container:any,root?:any,getLanguage:()=>string,onChange?:(mode:string)=>void}} options
 */
export function createTripInterface({container,root=document.body,getLanguage,onChange=()=>{}}){
 let mode='easy',destroyed=false;
 const previous=root.getAttribute('data-trip-interface');
 function render(){
  if(destroyed)return;
  const messages=tripInterfaceMessages[getLanguage()==='fr'?'fr':'en'];
  if(!container.querySelector('[data-trip-interface-group]'))container.innerHTML=`<div class="trip-interface-switch" role="group" data-trip-interface-group><button type="button" data-trip-interface-mode="easy">${icon('route')}<span data-trip-interface-label></span></button><button type="button" data-trip-interface-mode="customize">${icon('settings')}<span data-trip-interface-label></span></button></div>`;
  container.querySelector('[data-trip-interface-group]').setAttribute('aria-label',messages.group);
  for(const value of ['easy','customize']){
   const button=container.querySelector(`[data-trip-interface-mode="${value}"]`);
   button.setAttribute('aria-pressed',String(mode===value));
   button.setAttribute('aria-label',messages[value+'Label']);
   button.querySelector('[data-trip-interface-label]').textContent=messages[value];
  }
  root.setAttribute('data-trip-interface',mode);
 }
 function setMode(value,{focus=false}={}){
  if(!['easy','customize'].includes(value))throw new TypeError('Invalid trip interface mode.');
  if(destroyed)return false;
  const changed=value!==mode;mode=value;render();
  if(focus)container.querySelector(`[data-trip-interface-mode="${mode}"]`)?.focus({preventScroll:true});
  if(changed)onChange(mode);
  return changed;
 }
 function reveal(id){if(destroyed||!hiddenPanels.has(id))return false;setMode('customize');return true;}
 const click=event=>{const button=event.target?.closest?.('button[data-trip-interface-mode]');if(button&&container.contains(button))setMode(button.getAttribute('data-trip-interface-mode'));};
 container.addEventListener('click',click);render();
 return {render,setMode,reveal,getMode:()=>mode,destroy(){if(destroyed)return;destroyed=true;container.removeEventListener('click',click);container.replaceChildren();if(previous===null)root.removeAttribute('data-trip-interface');else root.setAttribute('data-trip-interface',previous);}};
}
