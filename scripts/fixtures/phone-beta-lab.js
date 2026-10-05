/** Test harness only: seeds identical raw inputs through public UI events. */
const scenario=await fetch('/__lab/scenario').then(response=>{if(!response.ok)throw new Error('Scenario unavailable');return response.json();});
const home=document.documentElement.hasAttribute('data-phone-lab-home');
if(home){
 document.querySelector('#lab-scenario').textContent=`${scenario.date} · ${scenario.time} · ${scenario.zone} · 5 h fictional road / trajet fictif`;
 const language=document.querySelector('#lab-language');language.value=navigator.language.startsWith('fr')?'fr':'en';
 document.querySelectorAll('[data-start-trial]').forEach(button=>{button.addEventListener('click',()=>{
  try{
   // User explicitly chose a fresh trial, on an isolated lab origin. Never use
   // localStorage.clear(): preserve any unrelated values even on this origin.
   for(const key of Object.keys(localStorage))if(key.startsWith('miloroute'))localStorage.removeItem(key);
   location.assign(`/trial?variant=${button.dataset.startTrial}&lang=${language.value}`);
  }catch{const error=document.querySelector('#lab-error');error.hidden=false;error.textContent='Storage unavailable. Allow local storage for this test lab. / Autorisez le stockage local pour cet essai.';}
 });button.disabled=false;});
}else if(document.body.dataset.phoneLab){
 // Link inspection is allowed, but synthetic phone numbers and addresses must
 // never be sent to a real calling, booking or navigation application.
 document.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');if(!link)return;
  const url=new URL(link.href,location.href);
  if(url.origin!==location.origin){event.preventDefault();alert('TEST ONLY: external calls and navigation are disabled. / Liens externes désactivés pour les lieux fictifs.');}
 },true);
 const started=Date.now();
 while(!document.querySelector('[data-trip-interface-mode="customize"]')||document.querySelector('#location-origin')?.disabled){
  if(Date.now()-started>15000)throw new Error('Test app initialization timeout');
  await new Promise(resolve=>setTimeout(resolve,50));
 }
 const assign=(selector,value)=>{const input=document.querySelector(selector);if(!input)throw new Error('Missing test input '+selector);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));};
 const language=new URL(location.href).searchParams.get('lang')==='fr'?'fr':'en';
 if(document.documentElement.lang!==language)document.querySelector('#language-switch').click();
 assign('#departure-date',scenario.date);assign('#guided-trip-time',scenario.time);assign('#guided-trip-zone',scenario.zone);
 assign('#location-origin',scenario.origin);assign('#location-destination',scenario.destination);
 if(document.body.dataset.phoneLab==='b')document.querySelector('[data-trip-interface-mode="customize"]').click();
 for(const selector of ['#use-location','#map-locate','#install-app','#driving-ui']){const node=document.querySelector(selector);if(node){node.hidden=true;node.classList.add('lab-native-disabled');node.setAttribute('aria-disabled','true');}}
 document.body.dataset.phoneLabReady='true';
}
