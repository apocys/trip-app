import {icon} from './icons.mjs';
const messages={en:{trip:'Trip',choose:'Choose stops',ready:'Ready',completed:'Completed',completedNote:'Marked complete by you. Costs remain estimates.',review:'Review my trip',edit:'Edit trip',map:'Show road',note:'Review missing costs and access before departure.',route:'Road preview',empty:'Choose exact locations to get started.'},fr:{trip:'Trajet',choose:'Choisir les arrêts',ready:'Départ',completed:'Terminé',completedNote:'Vous avez marqué ce trajet comme terminé. Les coûts restent estimatifs.',review:'Examiner mon trajet',edit:'Modifier le trajet',map:'Voir la route',note:'Vérifiez les coûts manquants et les accès avant le départ.',route:'Aperçu routier',empty:'Choisissez des lieux précis pour commencer.'}};
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Presentation state only: Ready is a review surface, never supplier acceptance. */
export function tripFlowStage(stage,hasRoad){return !hasRoad||!['trip','choose','ready'].includes(stage)?'trip':stage;}
export function createTripFlow({container,summary,actions,root=document.body,getLanguage,getSnapshot,getCompleted=()=>false,onStage=(_stage)=>{},onMap=()=>{}}){
 let stage='trip',roadKey='',destroyed=false;
 function render(){
  if(destroyed)return;
  const snapshot=getSnapshot(),route=snapshot?.result?.routes?.find(row=>row.id===snapshot.selectedRouteId),hasRoad=Boolean(route),m=messages[getLanguage()==='fr'?'fr':'en'];
  stage=tripFlowStage(stage,hasRoad);root.dataset.tripStage=stage;const completed=hasRoad&&getCompleted();
  container.innerHTML=`<nav class="trip-flow" aria-label="${getLanguage()==='fr'?'Étapes du trajet':'Trip steps'}">${['trip','choose','ready'].map((id,i)=>`<button type="button" data-trip-stage="${id}" ${!hasRoad&&id!=='trip'?'disabled':''} ${stage===id?'aria-current="step"':''}><span aria-hidden="true">${i+1}</span>${escape(m[id==='ready'&&completed?'completed':id])}</button>`).join('')}</nav>`;
  const minutes=hasRoad?Math.round(route.durationSeconds/60):0;
  summary.hidden=!hasRoad;summary.innerHTML=hasRoad?`<div class="trip-flow-summary"><div><strong>${escape(snapshot.origin.label)}</strong><span>${icon('arrow')}${escape(snapshot.destination.label)}</span></div><div class="trip-flow-facts"><span>${icon('route')}${(route.distanceMeters/1000).toFixed(0)} km</span><span>${icon('clock')}${Math.floor(minutes/60)}h ${String(minutes%60).padStart(2,'0')}m</span><button type="button" data-trip-map>${icon('pin')}${escape(m.map)}</button></div><small>${escape(m.route)} · ${escape(completed?m.completedNote:m.note)}</small></div>`:'';
  actions.hidden=!hasRoad||stage!=='choose';actions.innerHTML=`<button type="button" class="secondary-button" data-trip-review>${escape(m.review)}${icon('arrow')}</button>`;
 }
 function setStage(next,{focus=false}={}){const snapshot=getSnapshot(),valid=Boolean(snapshot?.result?.routes?.some(row=>row.id===snapshot.selectedRouteId));stage=tripFlowStage(next,valid);render();onStage(stage);if(focus)container.querySelector(`[data-trip-stage="${stage}"]`)?.focus({preventScroll:true});}
 function sync({newRoad=false}={}){const snapshot=getSnapshot(),key=snapshot?JSON.stringify([snapshot.origin,snapshot.destination]):'';if(!snapshot)stage='trip';else if(newRoad||key!==roadKey)stage='choose';roadKey=key;render();}
 function click(event){const button=event.target?.closest?.('button');if(!button||button.disabled)return;if(button.hasAttribute('data-trip-stage'))setStage(button.dataset.tripStage,{focus:true});else if(button.hasAttribute('data-trip-review'))setStage('ready',{focus:true});else if(button.hasAttribute('data-trip-map'))onMap();}
 for(const node of [container,summary,actions])node.addEventListener('click',click);
 return {render,sync,setStage,getStage:()=>stage,destroy(){destroyed=true;for(const node of [container,summary,actions])node.removeEventListener('click',click);}};
}

/** Keep only the top modal visible while preserving a parent search's drafts. */
export function createSingleSurface({root=document,notifications=null,notificationToggle=null}){
 const suspended=new Set(),focusByDialog=new WeakMap();
 const remember=event=>{if(event.target instanceof HTMLElement){const owner=event.target.closest('dialog[open]');if(owner)focusByDialog.set(owner,event.target);}};
 root.addEventListener('focusin',remember);
 function settle(records){
  const opened=[...root.querySelectorAll('dialog[open]')];
  const latest=records.filter(record=>record.target instanceof HTMLDialogElement&&record.target.open).at(-1)?.target;
  const active=latest??opened.filter(node=>!suspended.has(node)).at(-1)??opened.at(-1);
  for(const node of [...suspended])if(!node.open){node.removeAttribute('data-surface-suspended');suspended.delete(node);}
  for(const node of opened){if(node===active){const returning=suspended.delete(node);node.removeAttribute('data-surface-suspended');const target=focusByDialog.get(node);if(returning&&target?.isConnected&&node.contains(target)&&!target.disabled)target.focus({preventScroll:true});}else{node.setAttribute('data-surface-suspended','');suspended.add(node);}}
  if(active&&notifications){notifications.hidden=true;notificationToggle?.setAttribute('aria-expanded','false');}
 }
 const observer=new MutationObserver(settle);observer.observe(root,{subtree:true,attributes:true,attributeFilter:['open']});
 return {destroy(){observer.disconnect();root.removeEventListener('focusin',remember);for(const node of suspended)node.removeAttribute('data-surface-suspended');suspended.clear();}};
}
