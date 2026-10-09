const text={
 en:{timing:'When are you leaving?',party:'Who is travelling?',vehicle:'What are you driving?',timingNote:'Add timing for useful stop suggestions. You can keep just the road for now.',partyNote:'These are editable suggestions. Skip to keep your current choices.',vehicleNote:'Choose your vehicle to tailor the next questions. Fuel and battery range stay unknown until you provide them.',date:'Suggested date · change if needed',time:'Departure time',zone:'Time zone',adults:'Adults',children:'Children',rooms:'Rooms',food:'Food preference',any:'Any food',vegetarian:'Vegetarian',vegan:'Vegan',halal:'Halal',glutenFree:'Gluten-free',kind:'Vehicle',unknown:'Choose later',petrol:'Petrol',diesel:'Diesel',ev:'Electric',next:'Continue',back:'Back',skip:'Skip for now',close:'Keep my trip',profileClose:'Close setup',finish:'See my road and stops',save:'Review and save my profile',step:'Optional question',road:'Road preview',rough:'Costs and energy range still need checking.',invalid:'Check the highlighted answers before continuing.',profile:'Set up reusable preferences',profileNote:'Optional · saved on this device only after your review.'},
 fr:{timing:'Quand partez-vous ?',party:'Qui voyage ?',vehicle:'Avec quel véhicule ?',timingNote:'Les horaires aident à suggérer les arrêts. Vous pouvez garder la route pour le moment.',partyNote:'Ces propositions restent modifiables. Passer conserve vos choix actuels.',vehicleNote:'Choisissez votre véhicule pour adapter la suite. L’autonomie reste inconnue sans vos indications.',date:'Date proposée · modifiable',time:'Heure de départ',zone:'Fuseau horaire',adults:'Adultes',children:'Enfants',rooms:'Chambres',food:'Préférence alimentaire',any:'Sans préférence',vegetarian:'Végétarien',vegan:'Végan',halal:'Halal',glutenFree:'Sans gluten',kind:'Véhicule',unknown:'Choisir plus tard',petrol:'Essence',diesel:'Diesel',ev:'Électrique',next:'Continuer',back:'Retour',skip:'Passer pour le moment',close:'Garder mon trajet',profileClose:'Fermer la préparation',finish:'Voir ma route et mes arrêts',save:'Vérifier et enregistrer mon profil',step:'Question facultative',road:'Aperçu routier',rough:'Les coûts et l’autonomie restent à vérifier.',invalid:'Vérifiez les réponses indiquées avant de continuer.',profile:'Préparer mes préférences réutilisables',profileNote:'Facultatif · enregistré sur cet appareil après votre vérification.'}
};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Small presentation controller; answers go through the existing trip controllers. */
export function createTripQuestions({container,getLanguage,getValues,getSnapshot,getBusy=()=>false,onAnswer,onFinish,onClose,onReviewVehicle=()=>{},onChange=()=>{}}){
 let step=null,purpose='trip',invalid=false,renderedStep=null,renderedLanguage=null;
 const steps=()=>purpose==='profile'?['party','vehicle']:['timing','party','vehicle'];
 function render(){
  const active=container.contains(document.activeElement)?document.activeElement?.getAttribute('data-question'):null;
  if(active&&renderedStep===step&&renderedLanguage===getLanguage())return;
  renderedStep=step;renderedLanguage=getLanguage();
  container.hidden=step===null;if(step===null){container.replaceChildren();return;}
  const m=text[getLanguage()==='fr'?'fr':'en'],values=getValues(),index=steps().indexOf(step),snapshot=getSnapshot(),route=snapshot?.result?.routes?.find(row=>row.id===snapshot.selectedRouteId);
  const input=(key,label,type,attributes='')=>`<label>${esc(m[label])}<input data-question="${key}" type="${type}" value="${esc(values[key])}" ${attributes}></label>`;
  const select=(key,label,options)=>`<label>${esc(m[label])}<select data-question="${key}">${options.map(([value,label])=>`<option value="${esc(value)}" ${String(values[key]??'')===String(value)?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
  let fields='';
  if(step==='timing')fields=input('date','date','date')+input('time','time','time')+`<details class="question-zone"><summary>${esc(m.zone)} · ${esc(values.zone)}</summary>${select('zone','zone',['Europe/Paris','Europe/Madrid','Europe/London','UTC'].map(zone=>[zone,zone]))}</details>`;
  if(step==='party')fields=select('adults','adults',[1,2,3,4,5,6].map(n=>[n,n]))+select('children','children',[0,1,2,3,4].map(n=>[n,n]))+select('food','food',[['',m.any],...['vegetarian','vegan','halal','glutenFree'].map(key=>[key,m[key]])]);
  if(step==='vehicle')fields=select('vehicle','kind',[['',m.unknown],...['petrol','diesel','ev'].map(key=>[key,m[key]])]);
  container.innerHTML=`${route&&purpose==='trip'?`<div class="question-road"><strong>${esc(m.road)} · ${Math.round(route.distanceMeters/1000)} km · ${Math.round(route.durationSeconds/60)} min</strong><small>${esc(m.rough)}</small></div>`:''}<p class="question-eyebrow">${esc(m.step)} ${index+1}/${steps().length}</p><h2 tabindex="-1">${esc(m[step])}</h2><p>${esc(m[step+'Note'])}</p><div class="question-fields">${fields}</div>${step==='vehicle'&&route?`<button type="button" class="text-button" data-question-action="review" ${getBusy()?'disabled':''}>${getLanguage()==='fr'?'Réglages du véhicule et profil enregistré':'Vehicle details and saved profile'}</button>`:''}<p role="status">${invalid?esc(m.invalid):''}</p><div class="question-actions"><button type="button" class="secondary-button" data-question-action="back">${esc(m.back)}</button><button type="button" class="primary-button" data-question-action="next">${esc(index===steps().length-1?m[purpose==='profile'?'save':'finish']:m.next)}</button></div><div class="question-actions"><button type="button" class="text-button" data-question-action="skip">${esc(m.skip)}</button><button type="button" class="text-button" data-question-action="close">${esc(m[purpose==='profile'?'profileClose':'close'])}</button></div>`;
  if(active)container.querySelector(`[data-question="${active}"]`)?.focus({preventScroll:true});
 }
 function move(next){step=next;invalid=false;render();onChange();container.querySelector('h2')?.focus({preventScroll:true});}
 function answer(event){const node=event.target;if(node?.matches?.('[data-question]'))onAnswer(node.dataset.question,node.value);}
 function click(event){const action=event.target?.closest?.('[data-question-action]')?.dataset.questionAction;if(!action)return;
  if(action==='review'){onReviewVehicle();return;}
  if(action==='close'){const old=purpose;move(null);onClose(old);return;}
  const index=steps().indexOf(step);
  if(action==='back'){if(index===0){const old=purpose;move(null);onClose(old);}else move(steps()[index-1]);return;}
  if(action==='next'){
   const bad=false;
   if(bad){invalid=true;render();container.querySelector('[data-question="rooms"]')?.focus();return;}
  }
  if(index===steps().length-1){const old=purpose;move(null);onFinish(old);}else move(steps()[index+1]);
 }
 container.addEventListener('change',answer);container.addEventListener('input',answer);container.addEventListener('click',click);
 return {render,start(options={}){purpose=options.purpose==='profile'?'profile':'trip';move(steps()[0]);},getState:()=>({step,purpose}),restore(value){purpose=value?.purpose==='profile'?'profile':'trip';step=steps().includes(value?.step)?value.step:null;render();},close(){move(null);},destroy(){container.removeEventListener('change',answer);container.removeEventListener('input',answer);container.removeEventListener('click',click);}};
}
