import {miloScene} from './milo-scenes.mjs';
import {hydrateMilo,setMiloState,releaseMilo} from './motion.mjs';
import {freshMemoryRoad} from './locations.mjs';
import {roadPositionAtLegTime} from '../shared/road-stops.mjs';
import {icon} from './icons.mjs';
import {createPersonalStops} from './personal-stops-ui.mjs';
import {googleVenueButton,googleVenueDescriptor} from './google-venue-link.mjs';
import {googleReviewSearchLink,googleReviewSearchMessages} from './google-reviews.mjs';

const words={
 en:{title:'Motorway breaks along your road',leg:'Driving leg',after:'After driving',find:'Find motorway areas',searching:'Looking up mapped motorway areas…',cancel:'Cancel',ready:'Options to review',none:'Choose a driving time, then search.',recheck:'Calculate a fresh road with driving guidance before searching.',timing:'This leg has no usable driving-time position at the selected time.',expired:'The road, preferences or search changed. Search again.',empty:'No mapped areas were found here. Try another driving time.',unavailable:'The source could not respond. Please try again.',disabled:'Motorway discovery is unavailable on this server.',busy:'The source is busy. Wait briefly, then try again.',budget:'Today’s reference search allowance has been reached.',cancelled:'Search cancelled.',scope:'Limited search within 15 km of an approximate driving-time point, not an exhaustive search of the road. Traffic, openings and access are unverified.',first:'First to review',services:'Service area',rest_area:'Rest area',distance:'straight-line distance from the search point',compare:'Compare this area on my road',access:'Mapped point, not a verified entrance. The opposite carriageway may be inaccessible. Compare the actual road before adding a stop.',unknown:'Ratings and meal prices unavailable. Food suitability and stock need confirmation.',food:'Food mapped nearby',proximity:'Within 500 m in a straight line; this does not prove pedestrian or car access from this area.',diet:'Reported OpenStreetMap dietary tags',vegetarian:'vegetarian',vegan:'vegan',yes:'options reported',only:'exclusive menu reported',no:'not reported as suitable',missing:'unknown',website:'Website / menu',call:'Call',source:'OpenStreetMap listing',hours:'Reported hours, not confirmed for your arrival',fetched:'Source retrieved',cache:'cached response',truncated:'The source response was limited; more places may exist.',capacity:'Eight stops are already planned.'},
 fr:{title:'Pauses sur les aires de votre trajet',leg:'Portion de conduite',after:'Après avoir conduit',find:'Chercher les aires d’autoroute',searching:'Recherche des aires cartographiées…',cancel:'Annuler',ready:'Options à examiner',none:'Choisissez une durée de conduite, puis cherchez.',recheck:'Calculez un trajet récent avec des indications de conduite avant de chercher.',timing:'Cette portion ne permet pas de localiser la durée de conduite choisie.',expired:'Le trajet, les préférences ou la recherche ont changé. Relancez la recherche.',empty:'Aucune aire cartographiée ici. Essayez une autre durée de conduite.',unavailable:'La source n’a pas répondu. Réessayez.',disabled:'La recherche d’aires est indisponible sur ce serveur.',busy:'La source est occupée. Patientez puis réessayez.',budget:'Le quota de recherche de référence du jour est atteint.',cancelled:'Recherche annulée.',scope:'Recherche limitée à 15 km autour d’un point approximatif selon le temps de conduite, et non sur tout le trajet. Trafic, ouverture et accès non vérifiés.',first:'À examiner en premier',services:'Aire de services',rest_area:'Aire de repos',distance:'à vol d’oiseau du point de recherche',compare:'Comparer cette aire sur mon trajet',access:'Point cartographié, pas une entrée vérifiée. L’autre sens peut être inaccessible. Comparez le trajet réel avant d’ajouter un arrêt.',unknown:'Notes et prix des repas indisponibles. Régime alimentaire et disponibilité à confirmer.',food:'Restauration cartographiée à proximité',proximity:'À moins de 500 m à vol d’oiseau : cela ne prouve pas un accès à pied ou en voiture depuis cette aire.',diet:'Régimes indiqués dans OpenStreetMap',vegetarian:'végétarien',vegan:'végétalien',yes:'options déclarées',only:'menu exclusivement déclaré',no:'non déclaré adapté',missing:'inconnu',website:'Site / menu',call:'Appeler',source:'Fiche OpenStreetMap',hours:'Horaires déclarés, non confirmés pour votre arrivée',fetched:'Source consultée',cache:'réponse en cache',truncated:'La réponse est limitée ; d’autres lieux peuvent exister.',capacity:'Huit arrêts sont déjà prévus.'}
};
const escape=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]));
const coordinates=value=>Array.isArray(value)&&value.length===2&&value.every(Number.isFinite)&&Math.abs(value[0])<=180&&Math.abs(value[1])<=90;
const text=(value,max=240)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(value);
function website(value){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&url.hostname.includes('.')&&!/^(?:localhost|127\.|\[)/.test(url.hostname)&&!/(?:^|\.)(?:local|internal|lan|home|invalid)$/.test(url.hostname)?url.href:null;}catch{return null;}}
function sourceUrl(value){try{const url=new URL(value);return url.protocol==='https:'&&url.hostname==='www.openstreetmap.org'&&!url.port&&!url.username&&!url.password&&!url.search&&!url.hash&&/^\/(node|way|relation)\/[1-9]\d*$/.test(url.pathname)?url.href:null;}catch{return null;}}
const telephone=value=>typeof value==='string'&&/^\+[1-9]\d{7,14}$/.test(value)?value:null;
const timestamp=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value?Date.parse(value):NaN;
function placeValid(item,area){
 return item&&text(item.id,100)&&text(item.name,160)&&coordinates(item.coordinates)&&sourceUrl(item.sourceUrl)&&['mapped-node','geometry-center'].includes(item.pointBasis)&&Number.isFinite(item.distanceMeters)&&item.distanceMeters>=0&&item.distanceMeters<=15500
  &&(area?['services','rest_area']:['restaurant','fast_food','cafe']).includes(item.kind)&&item.rating===null&&item.mealPriceCents===null&&item.dietarySuitability==='unknown'&&item.entranceVerified===false&&item.carriagewayVerified===false
  &&(item.address==null||text(item.address,500))&&item.reportedDiet&&['vegetarian','vegan'].every(key=>[null,'yes','only','no'].includes(item.reportedDiet[key]))
  &&(item.phone===null||telephone(item.phone))&&(item.website===null||website(item.website))&&(item.openingHours===null||text(item.openingHours))
  &&(!area?item.proximityOnly===true&&Number.isFinite(item.distanceToAreaMeters)&&item.distanceToAreaMeters>=0&&item.distanceToAreaMeters<=500:Array.isArray(item.nearbyFood)&&item.nearbyFood.length<=120&&item.nearbyFood.every(venue=>placeValid(venue,false)));
}
function replyValid(reply,now){
 const fetched=timestamp(reply?.fetchedAt),expiry=timestamp(reply?.expiresAt);
 return reply&&['ready','no-data'].includes(reply.status)&&reply.dataMode==='reported-motorway-areas'&&reply.coverage==='limited'&&reply.proximityOnly===true&&reply.source?.name==='OpenStreetMap'&&reply.source?.url==='https://www.openstreetmap.org/copyright'
  &&Number.isFinite(fetched)&&fetched<=now&&Number.isFinite(expiry)&&expiry>now&&expiry<=fetched+900000&&typeof reply.fromCache==='boolean'&&typeof reply.truncated==='boolean'
  &&Array.isArray(reply.candidates)&&reply.candidates.length<=20&&new Set(reply.candidates.map(item=>item?.id)).size===reply.candidates.length&&reply.candidates.every(item=>placeValid(item,true))&&(reply.status==='ready'?reply.candidates.length>0:reply.candidates.length===0);
}

/** Explicit live discovery; reported map tags never establish access or meal suitability. */
export function createMotorwayAreasSearch({container,getLanguage,getSnapshot,getContinuousMinutes=()=>150,getFoodPreferences=()=>[],onChoose=_candidate=>{},onReviewInvalidated=()=>{}}){
 let minutes=150,legIndex=0,preference=null,result=null,captured=null,controller=null,generation=0,status='',expiryTimer=null,destroyed=false,open=false;
 const language=()=>getLanguage()==='fr'?'fr':'en',t=key=>words[language()][key]??key,q=selector=>container.querySelector(selector);
 let showAll=false;
 const personal=createPersonalStops({container,getLanguage,onChange:()=>render()});
 const simple=(en,fr)=>language()==='fr'?fr:en;
 function reviews(item){const url=googleReviewSearchLink({name:item.name,address:item.address,coords:item.coordinates}),m=googleReviewSearchMessages[language()];return url?`<a href="${escape(url)}" target="_blank" rel="noopener noreferrer">${icon('star')}${escape(m.label)}</a><small class="restaurant-note">${escape(m.note)}</small>`:'';}
 function context(){
  if(destroyed||globalThis.navigator?.onLine===false)return null;
  const snapshot=getSnapshot();if(!freshMemoryRoad(snapshot,snapshot?.stops??[]))return null;
  const route=snapshot.result.routes.find(item=>item.id===snapshot.selectedRouteId),position=roadPositionAtLegTime(route,{legIndex,elapsedSeconds:minutes*60});if(!position)return null;
  return {comparisonContext:{quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId,insertionAfterStop:legIndex},coordinates:position.coordinates,identity:JSON.stringify([snapshot.result.quoteToken,snapshot.selectedRouteId,snapshot.origin,snapshot.destination,snapshot.stops,legIndex,minutes,getFoodPreferences(),preference]),expiry:Math.min(Date.parse(snapshot.result.quoteExpiresAt),Date.parse(snapshot.result.fetchedAt)+900000)};
 }
 function clear(message='',notify=true){generation++;controller?.abort();controller=null;result=null;captured=null;status=message;showAll=false;clearTimeout(expiryTimer);if(notify)onReviewInvalidated();}
 const valid=()=>Boolean(result&&captured&&context()?.identity===captured.identity&&replyValid(result,Date.now()));
 function venueDescriptor(item){return googleVenueDescriptor({namespace:['services','rest_area'].includes(item.kind)?'motorway-osm':'restaurant-osm',id:item.id,name:item.name,address:item.address,coordinates:item.coordinates});}
 function acceptsGoogleVenue(value){
  if(!valid())return false;
  const descriptor=googleVenueDescriptor(value);if(!descriptor)return false;
  const matches=result.candidates.flatMap(area=>[area,...area.nearbyFood]).filter(item=>item.id===descriptor.id&&(['services','rest_area'].includes(item.kind)?'motorway-osm':'restaurant-osm')===descriptor.namespace);
  return matches.length>0&&matches.every(item=>JSON.stringify(venueDescriptor(item))===JSON.stringify(descriptor));
 }
 function exactReviews(item){const descriptor=venueDescriptor(item);return descriptor&&acceptsGoogleVenue(descriptor)?googleVenueButton(descriptor,language()):'';}
 function diet(item){return ['vegetarian','vegan'].map(key=>`${t(key)}: ${t(item.reportedDiet[key]??'missing')}`).join(' · ');}
 function contacts(item){return `${item.phone?`<a href="tel:${escape(item.phone)}">${icon('phone')}${escape(t('call'))}</a>`:''}${item.website?`<a href="${escape(item.website)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escape(t('website'))}</a>`:''}<a href="${escape(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escape(t('source'))} ↗</a>`;}
 function foodScore(area){const preferences=getFoodPreferences(),wanted=preferences.includes('vegan')?'vegan':preferences.includes('vegetarian')?'vegetarian':null;if(!wanted)return 0;return [area,...area.nearbyFood].some(item=>['yes','only'].includes(item.reportedDiet[wanted])||wanted==='vegetarian'&&['yes','only'].includes(item.reportedDiet.vegan))?1:0;}
 function cards(){
  if(!valid())return '';
  const rows=[...result.candidates].sort((a,b)=>foodScore(b)-foodScore(a)||personal.compare(a,b)||a.distanceMeters-b.distanceMeters||a.id.localeCompare(b.id)),capacity=(getSnapshot()?.stops?.length??0)>=8,visible=showAll?rows:rows.slice(0,3);
  return `<div class="restaurant-cards motorway-cards">${visible.map((item,index)=>`<article class="restaurant-card motorway-card" data-motorway-card="${escape(item.id)}"><div class="restaurant-heading">${icon(item.kind==='services'?'coffee':'leaf')}<div><h4>${escape(item.name)}</h4><span>${escape(t(item.kind))} · ${(item.distanceMeters/1000).toFixed(1)} km ${escape(t('distance'))}</span></div></div>${index===0?`<span class="restaurant-tag">${escape(t('first'))}</span><p class="motorway-reason">${escape(foodScore(item)?simple('Reported food preference fit; compare access and detour.','Régime alimentaire déclaré ; comparez accès et détour.'):personal.get(item)?.preference==='favourite'?simple('A personal favourite to recheck on this road.','Un favori personnel à revérifier sur cette route.'):simple('Closest mapped option to your chosen break time.','Option cartographiée la plus proche de votre pause.'))}</p>`:''}<div class="motorway-facts"><span>${icon('star')}${escape(simple('Google rating unknown','Note Google inconnue'))}</span><span>${icon('wallet')}${escape(simple('Meal price unknown','Prix du repas inconnu'))}</span>${foodScore(item)?`<span>${icon('leaf')}${escape(simple('Diet options reported','Régime déclaré'))}</span>`:''}</div><p class="restaurant-note">${escape(simple('Access and opening need checking.','Accès et ouverture à vérifier.'))}</p>${personal.html(item)}<button type="button" class="restaurant-choose" data-motorway-choose="${escape(item.id)}" ${capacity?'disabled':''}>${icon('route')}${escape(t('compare'))}</button>${capacity?`<p class="restaurant-note">${escape(t('capacity'))}</p>`:''}<details class="motorway-evidence"><summary>${escape(simple('Food, reviews & details','Restaurants, avis et détails'))}</summary><p class="restaurant-note">${escape(t('access'))}</p><p class="restaurant-note">${escape(t('unknown'))}</p><p class="restaurant-note">${escape(t('diet'))}: ${escape(diet(item))}</p>${item.openingHours?`<p class="restaurant-note">${escape(t('hours'))}: ${escape(item.openingHours)}</p>`:''}<div class="restaurant-actions">${contacts(item)}${exactReviews(item)}${reviews(item)}</div>${item.nearbyFood.length?`<h5>${escape(t('food'))} (${item.nearbyFood.length})</h5><p class="restaurant-note">${escape(t('proximity'))}</p>${item.nearbyFood.map(venue=>`<div class="motorway-food"><strong>${escape(venue.name)}</strong><p class="restaurant-note">${escape(t('diet'))}: ${escape(diet(venue))}</p>${venue.openingHours?`<p class="restaurant-note">${escape(t('hours'))}: ${escape(venue.openingHours)}</p>`:''}<div class="restaurant-actions">${contacts(venue)}${exactReviews(venue)}${reviews(venue)}</div>${personal.html(venue)}</div>`).join('')}`:''}</details></article>`).join('')}</div>${rows.length>3?`<button type="button" class="secondary-button" data-motorway-more>${escape(showAll?simple('Show fewer options','Voir moins de choix'):simple('More options','Plus de choix'))} (${rows.length})</button>`:''}<details class="motorway-evidence"><summary>${escape(simple('Search scope & sources','Périmètre et sources'))}</summary><p class="restaurant-note">${escape(t('scope'))}</p><p class="restaurant-note">${escape(t('fetched'))}: ${escape(new Date(result.fetchedAt).toLocaleString(language()==='fr'?'fr-FR':'en-GB'))}${result.fromCache?' · '+escape(t('cache')):''}${result.truncated?' · '+escape(t('truncated')):''}</p></details><a class="restaurant-source" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL</a>`;
 }
 function render(){
  if(destroyed)return;
  const snapshot=getSnapshot(),route=snapshot?.result?.routes?.find(item=>item.id===snapshot.selectedRouteId),raw=Number(getContinuousMinutes()),nextPreference=Number.isFinite(raw)?Math.max(90,Math.min(180,Math.round(raw))):150;
  if(preference!==nextPreference){preference=nextPreference;minutes=nextPreference;clear(result||controller?'expired':'');}
  if(legIndex>=(route?.legs?.length??1)){legIndex=0;clear('expired');}
  if(captured&&context()?.identity!==captured.identity||result&&!valid())clear('expired');
  releaseMilo(container);
  const focused=document.activeElement instanceof HTMLElement&&container.contains(document.activeElement)?document.activeElement:null,focusKey=focused?.hasAttribute('data-motorway-find')?'data-motorway-find':focused?.hasAttribute('data-motorway-time')?'data-motorway-time':focused?.hasAttribute('data-motorway-leg')?'data-motorway-leg':null;
  container.hidden=!snapshot;if(!snapshot){clear();container.replaceChildren();return;}
  const available=context(),fresh=freshMemoryRoad(snapshot,snapshot.stops??[]),choices=[...new Set([120,150,180,minutes])].sort((a,b)=>a-b);
  container.innerHTML=`<details class="restaurant-search" data-motorway-panel ${open?'open':''}><summary>${icon('coffee')}<span>${escape(t('title'))}</span>${icon('chevron')}</summary><div class="restaurant-body"><div class="restaurant-controls">${(route?.legs?.length??0)>1?`<label>${escape(t('leg'))}<select data-motorway-leg>${route.legs.map((_leg,index)=>`<option value="${index}" ${index===legIndex?'selected':''}>${index+1}</option>`).join('')}</select></label>`:''}<label>${escape(simple('Pause after about','Pause après environ'))}<select data-motorway-time>${choices.map(value=>`<option value="${value}" ${minutes===value?'selected':''}>${Math.floor(value/60)}h ${String(value%60).padStart(2,'0')}m</option>`).join('')}</select></label></div><button class="restaurant-find" type="button" data-motorway-find ${controller||!available?'disabled':''} aria-busy="${Boolean(controller)}">${icon('coffee')}${escape(t('find'))}</button><div role="status" aria-live="polite" data-motorway-status>${controller?miloScene('rest',48):''}<p class="restaurant-note">${escape(t(controller?'searching':status||(!fresh?'recheck':!available?'timing':'none')))}</p>${controller?`<button type="button" data-motorway-cancel>${escape(t('cancel'))}</button>`:''}</div><div data-motorway-results>${cards()}</div><details class="motorway-evidence"><summary>${escape(simple('Search scope','Périmètre de recherche'))}</summary><p class="restaurant-note">${escape(t('scope'))}</p></details></div></details>`;
  if(controller){hydrateMilo(container);setMiloState(q('[data-milo]'),'think');}
  if(focusKey&&focused&&!focused.isConnected)q(`[${focusKey}]`)?.focus({preventScroll:true});
 }
 async function search(){
  const current=context();if(!current){clear('recheck');render();return;}
  clear();captured=current;open=true;const id=++generation,active=new AbortController();controller=active;render();
  try{
   const response=await fetch('/api/motorway-areas',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({coordinates:current.coordinates,radiusMeters:15000}),signal:active.signal}),reply=await response.json();
   if(active.signal.aborted||id!==generation||context()?.identity!==current.identity)return;
   if(!response.ok)throw new Error('motorway-source');
   if(['ready','no-data'].includes(reply.status)){
    if(!replyValid(reply,Date.now()))throw new Error('motorway-source');result=reply;status=reply.status==='ready'?'ready':'empty';
    expiryTimer=setTimeout(()=>{if(id===generation){clear('expired');render();}},Math.max(1,Math.min(Date.parse(reply.expiresAt),current.expiry)-Date.now()+1));
   }else status=({disabled:'disabled',busy:'busy','budget-exhausted':'budget'})[reply.status]??'unavailable';
  }catch{if(id===generation&&!active.signal.aborted)status='unavailable';}
  finally{if(id===generation){controller=null;render();}}
 }
 function onClick(event){
  const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLElement))return;
  if(button.hasAttribute('data-google-venue')){
   let descriptor;try{descriptor=JSON.parse(button.getAttribute('data-google-venue'));}catch{}
   if(!acceptsGoogleVenue(descriptor)){event.preventDefault();clear('expired');render();}return;
  }
  if(button.hasAttribute('data-motorway-more')){showAll=!showAll;render();q('[data-motorway-more]')?.focus({preventScroll:true});return;}
  if(button.hasAttribute('data-motorway-find')){void search();return;}
  if(button.hasAttribute('data-motorway-cancel')){cancel();return;}
  if(!button.dataset.motorwayChoose)return;
  if(!valid()){clear('expired');render();return;}
  const item=result.candidates.find(candidate=>candidate.id===button.dataset.motorwayChoose);if(!item||(getSnapshot()?.stops?.length??0)>=8)return;
  const comparisonContext={...captured.comparisonContext};
  open=false;render();
  onChoose({comparisonContext,name:item.name,point:{label:item.name,coordinates:item.coordinates.slice()},phone:item.phone,sourceUrl:item.sourceUrl,listedDirection:null});
 }
 function onChange(event){const target=event.target;if(!(target instanceof HTMLSelectElement))return;if(target.hasAttribute('data-motorway-time'))minutes=Number(target.value);else if(target.hasAttribute('data-motorway-leg'))legIndex=Number(target.value);else return;clear();render();}
 function onToggle(event){if(event.target instanceof HTMLDetailsElement&&event.target.hasAttribute('data-motorway-panel'))open=event.target.open;}
 function cancel(){if(destroyed)return;clear('cancelled');render();}
 container.addEventListener('click',onClick);container.addEventListener('change',onChange);container.addEventListener('toggle',onToggle,true);
 return {revokeContext(){if(destroyed)return;clear('changed',false);container.hidden=true;},sync:render,render,cancel,acceptsGoogleVenue,destroy(){releaseMilo(container);personal.destroy();clear();destroyed=true;container.removeEventListener('click',onClick);container.removeEventListener('change',onChange);container.removeEventListener('toggle',onToggle,true);container.replaceChildren();}};
}
