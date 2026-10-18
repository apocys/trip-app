const text={
 en:{timing:'When are you leaving?',party:'Who is travelling?',vehicle:'What are you driving?',timingNote:'For stops at the right time. You can skip this.',partyNote:'Tailor your stops. You can change this later.',vehicleNote:'For fuel or charging stops. Your range stays unknown until you add a starting level.',date:'Suggested date · change if needed',time:'Departure time',zone:'Time zone',adults:'Adults',children:'Children',rooms:'Rooms',food:'Food preference',any:'Any food',vegetarian:'Vegetarian',vegan:'Vegan',halal:'Halal',glutenFree:'Gluten-free',kind:'Vehicle',unknown:'Choose later',petrol:'Petrol',diesel:'Diesel',ev:'Electric',next:'Continue',back:'Back',skip:'Skip for now',close:'Keep my trip',profileClose:'Close setup',finish:'See my road and stops',save:'Review and save my profile',step:'Optional question',road:'Road preview',rough:'Costs and energy range still need checking.',invalid:'Check the highlighted answers before continuing.',profile:'Set up reusable preferences',profileNote:'Optional · saved on this device only after your review.'},
 fr:{timing:'Quand partez-vous ?',party:'Qui voyage ?',vehicle:'Avec quel véhicule ?',timingNote:'Pour des arrêts au bon moment. Vous pouvez passer.',partyNote:'Adaptez vos arrêts. Modifiable à tout moment.',vehicleNote:'Pour les arrêts carburant ou recharge. L’autonomie reste inconnue sans niveau de départ.',date:'Date proposée · modifiable',time:'Heure de départ',zone:'Fuseau horaire',adults:'Adultes',children:'Enfants',rooms:'Chambres',food:'Préférence alimentaire',any:'Sans préférence',vegetarian:'Végétarien',vegan:'Végan',halal:'Halal',glutenFree:'Sans gluten',kind:'Véhicule',unknown:'Choisir plus tard',petrol:'Essence',diesel:'Diesel',ev:'Électrique',next:'Continuer',back:'Retour',skip:'Passer pour le moment',close:'Garder mon trajet',profileClose:'Fermer la préparation',finish:'Voir ma route et mes arrêts',save:'Vérifier et enregistrer mon profil',step:'Question facultative',road:'Aperçu routier',rough:'Les coûts et l’autonomie restent à vérifier.',invalid:'Vérifiez les réponses indiquées avant de continuer.',profile:'Préparer mes préférences réutilisables',profileNote:'Facultatif · enregistré sur cet appareil après votre vérification.'}
};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Small presentation controller; answers go through the existing trip controllers. */
export function createTripQuestions({container,getLanguage,getValues,getSnapshot,getBusy=()=>false,onAnswer,onFinish,onClose,onReviewVehicle=()=>{},onChange=()=>{}}){
 let step=null,purpose='trip',renderedStep=null,renderedLanguage=null,renderedPurpose=null;
 const answered=new WeakMap();
 const steps=()=>purpose==='profile'?['party','vehicle']:['timing','party','vehicle'];
 function render(){
  container.hidden=step===null;
  if(step===null){renderedStep=step;renderedLanguage=getLanguage();renderedPurpose=purpose;container.replaceChildren();return;}
  const active=container.contains(document.activeElement)?document.activeElement?.getAttribute('data-question'):null;
  const m=text[getLanguage()==='fr'?'fr':'en'],values=getValues(),index=steps().indexOf(step),snapshot=getSnapshot(),route=snapshot?.result?.routes?.find(row=>row.id===snapshot.selectedRouteId);
  const minutes=route?Math.round(route.durationSeconds/60):0;
  const roadText=route?`${m.road} · ${Math.round(route.distanceMeters/1000)} km · ${Math.floor(minutes/60)} h ${String(minutes%60).padStart(2,'0')}`:'';
  if(step!==null&&renderedStep===step&&renderedLanguage===getLanguage()&&renderedPurpose===purpose
    &&Boolean(container.querySelector('.question-road'))===Boolean(route&&purpose==='trip')){
   // Source callbacks must not detach a focused picker or a pressed Back button.
   for(const field of container.querySelectorAll('[data-question]')){
    const node=/** @type {HTMLInputElement|HTMLSelectElement} */(field),value=String(values[node.getAttribute('data-question')]??'');
    if(node!==document.activeElement&&node.value!==value)node.value=value;
   }
   const summary=container.querySelector('.question-zone summary');if(summary)summary.textContent=`${m.zone} · ${values.zone}`;
   const heading=container.querySelector('.question-road strong');if(heading)heading.textContent=roadText;
   const review=/** @type {HTMLButtonElement|null} */(container.querySelector('[data-question-action="review"]'));if(review)review.disabled=Boolean(getBusy());
   return;
  }
  renderedStep=step;renderedLanguage=getLanguage();renderedPurpose=purpose;
  const input=(key,label,type,attributes='')=>`<label>${esc(m[label])}<input data-question="${key}" type="${type}" value="${esc(values[key])}" ${attributes}></label>`;
  const select=(key,label,options)=>`<label>${esc(m[label])}<select data-question="${key}">${options.map(([value,label])=>`<option value="${esc(value)}" ${String(values[key]??'')===String(value)?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
  let fields='';
  if(step==='timing')fields=input('date','date','date')+input('time','time','time')+`<details class="question-zone"><summary>${esc(m.zone)} · ${esc(values.zone)}</summary>${select('zone','zone',['Europe/Paris','Europe/Madrid','Europe/London','UTC'].map(zone=>[zone,zone]))}</details>`;
  if(step==='party')fields=select('adults','adults',[1,2,3,4,5,6].map(n=>[n,n]))+select('children','children',[0,1,2,3,4].map(n=>[n,n]))+select('food','food',[['',m.any],...['vegetarian','vegan','halal','glutenFree'].map(key=>[key,m[key]])]);
  if(step==='vehicle')fields=select('vehicle','kind',[['',m.unknown],...['petrol','diesel','ev'].map(key=>[key,m[key]])]);
  container.innerHTML=`${route&&purpose==='trip'?`<div class="question-road"><strong>${esc(m.road)} · ${Math.round(route.distanceMeters/1000)} km · ${Math.floor(minutes/60)} h ${String(minutes%60).padStart(2,'0')}</strong><small>${esc(m.rough)}</small></div>`:''}<p class="question-eyebrow">${esc(m.step)} ${index+1}/${steps().length}</p><h2 tabindex="-1">${esc(m[step])}</h2><p>${esc(m[step+'Note'])}</p><div class="question-fields">${fields}</div>${step==='vehicle'&&route?`<button type="button" class="text-button" data-question-action="review" ${getBusy()?'disabled':''}>${getLanguage()==='fr'?'Réglages du véhicule et profil enregistré':'Vehicle details and saved profile'}</button>`:''}<div class="question-actions"><button type="button" class="secondary-button" data-question-action="back">${esc(m.back)}</button><button type="button" class="primary-button" data-question-action="next">${esc(index===steps().length-1?m[purpose==='profile'?'save':'finish']:m.next)}</button></div><div class="question-actions"><button type="button" class="text-button" data-question-action="skip">${esc(m.skip)}</button><button type="button" class="text-button" data-question-action="close">${esc(m[purpose==='profile'?'profileClose':'close'])}</button></div>`;
  if(active)container.querySelector(`[data-question="${active}"]`)?.focus({preventScroll:true});
 }
 function move(next){step=next;render();onChange();container.querySelector('h2')?.focus({preventScroll:true});}
 function answer(event){const node=event.target;if(node?.matches?.('[data-question]')){
  const key=node.dataset.question,value=node.value;
  if(answered.get(node)===value&&String(getValues()[key]??'')===String(value))return;
  answered.set(node,value);onAnswer(key,value);
 }}
 function click(event){const action=event.target?.closest?.('[data-question-action]')?.dataset.questionAction;if(!action)return;
  if(action==='review'){onReviewVehicle();return;}
  if(action==='close'){const old=purpose;move(null);onClose(old);return;}
  const index=steps().indexOf(step);
  if(action==='back'){if(index===0){const old=purpose;move(null);onClose(old);}else move(steps()[index-1]);return;}
  if(index===steps().length-1){const old=purpose;move(null);onFinish(old);}else move(steps()[index+1]);
 }
 container.addEventListener('change',answer);container.addEventListener('input',answer);container.addEventListener('click',click);
 return {render,start(options={}){purpose=options.purpose==='profile'?'profile':'trip';move(steps()[0]);},getState:()=>({step,purpose}),restore(value){purpose=value?.purpose==='profile'?'profile':'trip';step=steps().includes(value?.step)?value.step:null;render();},close(){move(null);},destroy(){container.removeEventListener('change',answer);container.removeEventListener('input',answer);container.removeEventListener('click',click);}};
}
