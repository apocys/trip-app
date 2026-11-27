import {resolveScheduleLocal} from './trip-schedule.mjs';
import {createTripFlow,createSingleSurface} from './trip-flow.mjs';
import {createDepartureEnergyPrompt} from './departure-energy-ui.mjs';
import {createPersonalStops} from './personal-stops-ui.mjs';
import {tollCostSummaryMarkup} from './trip-cost-summary.mjs';
import {createMotorwayAreasSearch} from './motorway-areas-ui.mjs';
import {readPlannerResponse,plannerResponseError} from './planner-response.mjs';
import {createTripReadiness} from './trip-readiness-ui.mjs';
import {createNavigationJourney} from './navigation-journey-ui.mjs';
import {createTripStopChange} from './trip-stop-change-ui.mjs';
import {createTripRecheck} from './trip-recheck-ui.mjs';
import {createTripTimeline} from './trip-timeline-ui.mjs';
import {createTripQuestions} from './trip-questions.mjs';
import {readTripSession,saveTripSession,clearTripSession} from './trip-session.mjs';
import {createDeferredSave} from './deferred-save.mjs';
import {createDeferredPresentation} from './deferred-presentation.mjs';
import {projectNavigationJourney} from './navigation-progress.mjs';
import {createGuidedTripFlow} from './guided-trip-flow.mjs';
import {guidedTripMessages} from './guided-trip-i18n.mjs';
import {observeAppUpdates} from './app-updates.mjs';
import {createMobileFieldFocus} from './mobile-field-focus.mjs';
import {googleVenueButton,googleVenueDescriptor} from './google-venue-link.mjs';
import {retainEvEnergyResults,evEnergySourceMatches} from './ev-energy.mjs';
import {createGoogleVenueDetails} from './google-venue-details-ui.mjs';
import {createMealRoadSearch} from './meal-road-search-ui.mjs';
import {createRestaurantSearch} from './restaurant-search-ui.mjs';
import {createTripInputReview} from './trip-input-review-ui.mjs';
import {createTripSourcePreparation} from './trip-source-preparation-ui.mjs';
import {createTripInterface} from './trip-interface-ui.mjs';
import {prepareEasyTripDrafts,bindEasyTripAssessment} from './easy-trip-drafts.mjs';
import {prepareEasyJointDrafts,bindEasyJointAssessments,easyJointComparisonGroups} from './easy-joint-drafts.mjs';
import {createOvernightJourneys} from './overnight-journeys-ui.mjs';
import {prepareJointTripJourneys} from './joint-trip-journeys.mjs';
import {assessAutomaticTripJourneys} from './automatic-trip-assessment.mjs';
import {createOvernightAlternatives} from './overnight-alternatives-ui.mjs';
import {createItineraryComparison,itineraryComparisonRequest} from './itinerary-comparison-ui.mjs';
import {createStayComparison} from './stay-comparison-ui.mjs';
import {createAreaComparison} from './area-comparison-ui.mjs';
import {areaComparisonMessages} from './area-comparison-i18n.mjs';
import {createChargingComparison} from './charging-comparison-ui.mjs';
import {stayComparisonMessages} from './stay-comparison-i18n.mjs';
import {createFuelDetourPlanner} from './fuel-detour-ui.mjs';
import {createDrivingController} from './driving-ui.mjs';
import {drivingMessages} from './driving-i18n.mjs';
import {chargingDiscoveryMarkers} from './discovery-results.mjs';
import {chargingSearchPoints,chargingPointsMatching,chargingStationPoint,chargingStationSource,canAddChargingStop,chargingCorridorRequest,chargingCorridorCurrent} from './charging-search.mjs';
import {chargingPlanningMessages} from './charging-planning-i18n.mjs';
import {createFuelSearch} from './fuel-ui.mjs';
import {fuelMessages} from './fuel-i18n.mjs';
import {humanPlaceLabel} from './map.mjs';
import {createLivePlanner} from './live-planner.mjs';
import {liveMessages} from './live-i18n.mjs';
import {createEvQuotes} from './ev-quotes.mjs';
import {evMessages} from './ev-i18n.mjs';
import {createTripStops} from './trip-stops-ui.mjs';
import {tripStopMessages} from './trip-stops-i18n.mjs';
import {tripStopsFingerprint,tripWaypointPoints} from './trip-stops.mjs';
import {createTripSchedule} from './trip-schedule-ui.mjs';
import {scheduleMessages} from './trip-schedule-i18n.mjs';
import {createEnergyPlanner,parseEnergyDecimal,declaredJourneyActivity} from './energy-plan-ui.mjs';
import {createFuelJourneys} from './fuel-journeys-ui.mjs';
import {createEvBackupUi} from './ev-backup-ui.mjs';
let evBackup;
import {createChargingJourneys} from './charging-journeys-ui.mjs';
import {createTripExpenses} from './trip-expenses-ui.mjs';
import {tripExpensesMessages} from './trip-expenses-i18n.mjs';
import {createBreakReminder} from './break-reminder-ui.mjs';
import {energyPlanMessages} from './energy-plan-i18n.mjs';
import {mobileMessages} from './mobile-i18n.mjs';
import {shellMessages} from './shell-i18n.mjs';
import {createMobileController} from './mobile.mjs';
import {buildNavigationHandoffs} from './navigation.mjs';
import { messages } from './i18n.mjs';
import { filterCuratedPlaces, getReservationContact } from './places.mjs';
import {googleReviewSearchLink,googleReviewSearchMessages} from './google-reviews.mjs';
import {pointReportIsFresh,reportTimestampIsFresh} from './charging-status.mjs';
import {locationMessages} from './location-i18n.mjs';
import {createPrecisePlanner} from './locations.mjs';
import {icon,hydrateIcons} from './icons.mjs';
import {miloScene,hydrateMiloScenes} from './milo-scenes.mjs';
import {createMiloToast} from './milo-notifications.mjs';
import {hydrateMilo,setMiloState,resetMilo,playMiloWelcome,setMiloPaused,releaseMilo} from './motion.mjs';
import {propertyPhoto,providerBrands,watchVisualFallbacks} from './provider-visuals.mjs';
import {readRoadHistory,readRoadDrafts,saveRoadDraft,deleteRoadDraft,clearRoadDrafts,updateRoadDraftProgress} from './route-drafts.mjs';
import {readSampleDrafts,saveSampleDraft,deleteSampleDraft,clearSampleDrafts} from './sample-drafts.mjs';
import {createTravellerProfile} from './traveller-profile-ui.mjs';
import {normalizeTravellerProfile} from './traveller-profiles.mjs';

/** @typedef {ReturnType<typeof import('../shared/planner.mjs').planTrip>} PlanResponse */
/** @typedef {typeof import('./data/places.json')} PlacesData */
/** @typedef {{id:string,name:string,request:PlanResponse['request'],response:PlanResponse,selectedPlanId:string,savedAt:string}} SavedTrip */

function element(id) {
  const result = document.getElementById(id);
  if (!result) throw new Error(`Missing interface element: ${id}`);
  return result;
}
const form = /** @type {HTMLFormElement} */ (element('journey-form'));
const searchDialog = /** @type {HTMLDialogElement} */ (element('search-dialog'));
const saveDialog = /** @type {HTMLDialogElement} */ (element('save-dialog'));
/** @type {'en'|'fr'} */
let language = 'en';
/** @type {PlanResponse|null} */
let response = null;
/** @type {PlacesData|null} */
let places = null;
let selectedPlanId = '';
let currentView = 'planner';
/** @type {AbortController|null} */
let searchController = null;
/** @type {any} */
let installEvent = null;
hydrateMiloScenes();
const miloToast=createMiloToast({box:document.getElementById('toast'),text:document.getElementById('toast-text'),image:document.querySelector('#toast-milo')});
let planningMode = 'precise';
let precisePlanner;
let visuals = null;
let mobile;
let breakReminder;
let travellerProfile,tripInputReview,tripSourcePreparation,tripInterface,googleVenueDetails,guidedTripFlow,profileReviewReturn=null,tripTimeline,tripStopChange,tripRecheck;
let guidedTripState='idle';
let stopsFingerprint=tripStopsFingerprint([]);
let tripQuestions,vehicleConfirmed=false,restoringTripSession=false,sessionReady=false,completedProfileInvitation=null,dismissedProfileInvitation=null,questionPlanning=0,tripSessionStorageFailed=false;
let tripModelInputDirty=false;
const tripSessionSave=createDeferredSave(persistTripSession);
const tripBudgetPresentation=createDeferredPresentation([
 ()=>stayComparison?.syncAfterInput(),()=>areaComparison?.syncAfterInput(),()=>itineraryComparison?.syncAfterInput(),
 ()=>overnightAlternatives?.syncAfterInput(),()=>overnightJourneys?.sync(),()=>tripInputReview?.render(),
 ()=>fuelJourneys?.sync(),()=>evBackup?.render(),()=>evQuotes?.sync(),
 ()=>tripSourcePreparation?.syncAfterInput(),()=>tripReadiness?.render(),()=>renderGuidedTripControls()
].map(step=>()=>precisePlanner?precisePlanner.withSnapshotBatch(step):step()));
const tripInputPresentation=createDeferredPresentation([
 ()=>precisePlanner?.render({notify:false}),()=>tripStops?.render(),()=>tripFlow?.sync(),
 ()=>livePlanner?.syncPreferences(),()=>livePlanner?.syncTollDeparture(),()=>livePlanner?.render(),
 ()=>renderSimpleCosts(),()=>fuelDetours?.sync(),()=>tripSchedule?.render(),
 ()=>navigationJourney?.render(),()=>restaurantSearch?.sync(),()=>mealRoadSearch?.sync(),()=>motorwaySearch?.sync(),
 ()=>energyPlanner?.render(),()=>stayComparison?.syncAfterInput(),()=>areaComparison?.syncAfterInput(),()=>chargingComparison?.refresh(),
 ()=>itineraryComparison?.syncAfterInput(),()=>overnightAlternatives?.syncAfterInput(),()=>overnightJourneys?.sync(),
 ()=>tripInputReview?.render(),()=>fuelJourneys?.sync(),()=>chargingJourneys?.syncSelection(),
 ()=>evBackup?.render(),()=>evQuotes?.sync(),()=>fuelSearch?.refreshContext(),()=>refreshChargingContext(),
 ()=>tripSourcePreparation?.syncAfterInput(),()=>tripReadiness?.render(),()=>renderGuidedTripControls(),
 ()=>renderPlaces(),()=>renderServices(),()=>{tripModelInputDirty=false;}
].map(step=>()=>precisePlanner?precisePlanner.withSnapshotBatch(step):step()));
let motorwaySearch,tripFlow,departureEnergy,personalStopManager;
let livePlanner,evQuotes,tripStops,tripSchedule,energyPlanner,fuelSearch,fuelDetours,driving,stayComparison,areaComparison,itineraryComparison,chargingComparison,overnightAlternatives,overnightJourneys,fuelJourneys,chargingJourneys,tripExpenses,restaurantSearch,mealRoadSearch;
let navigationJourney,navigationRoadId=null,tripReadiness;
let chargingController = null;
let motionPaused = false;
let chargingGeneration = 0;
let chargingData = null;
let chargingVenueIdentities=[];
let chargingClearMessage='';
let chargingContextKey='',chargingQueryLabel='',chargingDisplayResetPending=false;
let chargingRoadTimer=null,chargingEvidenceTimer=null;
let activeDiscoveryKind='',selectedDiscoveryId='';
const discoveryLayers={fuel:[],charging:[],food:[],'meal-food':[]};
function updateDiscoveryMap(kind,items){
  const geometry=values=>values.map(({id,coordinates})=>({id,coordinates}));
  const changed=JSON.stringify(geometry(discoveryLayers[kind]))!==JSON.stringify(geometry(items));discoveryLayers[kind]=items;
  if(activeDiscoveryKind===kind){if(!items.some(item=>item.id===selectedDiscoveryId))selectedDiscoveryId='';precisePlanner?.setDiscoveries(items,{selectedId:selectedDiscoveryId,fit:changed&&items.length>0});}
}
function activateDiscoveryMap(kind){activeDiscoveryKind=kind;selectedDiscoveryId='';precisePlanner?.setDiscoveries(discoveryLayers[kind]??[],{fit:true});}
function showDiscoveryOnMap(id){
  const kind=id.split(':')[0];if(!discoveryLayers[kind]?.some(item=>item.id===id))return;
  activeDiscoveryKind=kind;selectedDiscoveryId=id;precisePlanner.setDiscoveries(discoveryLayers[kind],{selectedId:id});
  setSheetExpanded(false);precisePlanner.focusDiscovery(id,{focusButton:true});
}
function openDiscoveryCard(id){
  if(!discoveryLayers[activeDiscoveryKind]?.some(item=>item.id===id))return;
  selectedDiscoveryId=id;precisePlanner.setDiscoveries(discoveryLayers[activeDiscoveryKind],{selectedId:id});showView(['food','meal-food'].includes(activeDiscoveryKind)?'planner':'breaks',activeDiscoveryKind==='charging'||activeDiscoveryKind==='fuel'?activeDiscoveryKind:'');
  if(['food','meal-food'].includes(activeDiscoveryKind)){const panel=revealTripTool(activeDiscoveryKind==='food'?'restaurant-search':'meal-road-search').querySelector('details');if(panel instanceof HTMLDetailsElement)panel.open=true;}
  const card=[...document.querySelectorAll('[data-discovery-card]')].find(node=>node.getAttribute('data-discovery-card')===id);
  const sheet=window.innerWidth>800?card?.closest('.journey-sidebar'):element('trip-sheet');
  if(card instanceof HTMLElement&&sheet instanceof HTMLElement)sheet.scrollTo({top:Math.max(0,sheet.scrollTop+card.getBoundingClientRect().top-sheet.getBoundingClientRect().top-70),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  else card?.scrollIntoView({block:'center',behavior:'auto'});
  const heading=card?.querySelector('h4');if(heading instanceof HTMLElement)heading.focus({preventScroll:true});
}
function openPlannedStopCard(id){
  if(planningMode!=='precise'||!tripStops?.getStops().some(stop=>stop.id===id))return;
  showView('planner');if(tripInterface?.getMode()==='easy')revealTripTool('trip-stops');precisePlanner?.focusStop(id);tripTimeline?.selectStop(id);tripStops.focusStop(id);
}
function findRestaurantsAtStop(id){
  if(planningMode!=='precise'||!tripStops?.getStops().some(stop=>stop.id===id))return;
  showView('planner');revealTripTool('restaurant-search');setSheetExpanded(true);void restaurantSearch?.searchAt(id);
  const target=element('restaurant-search').querySelector('summary'),sheet=window.innerWidth>800?element('restaurant-search').closest('.journey-sidebar'):element('trip-sheet');
  if(target instanceof HTMLElement&&sheet instanceof HTMLElement){target.focus({preventScroll:true});sheet.scrollTo({top:Math.max(0,sheet.scrollTop+target.getBoundingClientRect().top-sheet.getBoundingClientRect().top-70),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
}
function findMealArea(windowId,{corridor=false}={}){
  if(planningMode!=='precise')return;
  if(tripSchedule.requiresMealPreferencesReview()){reviewMealPreferences();return;}
  showView('planner');revealTripTool('meal-road-search');setSheetExpanded(true);if(corridor)void mealRoadSearch?.searchCorridor(windowId);else void mealRoadSearch?.searchWindow(windowId);
  const target=element('meal-road-search').querySelector('summary'),sheet=window.innerWidth>800?element('meal-road-search').closest('.journey-sidebar'):element('trip-sheet');
  if(target instanceof HTMLElement&&sheet instanceof HTMLElement){target.focus({preventScroll:true});sheet.scrollTo({top:Math.max(0,sheet.scrollTop+target.getBoundingClientRect().top-sheet.getBoundingClientRect().top-70),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
}
function prepareRestaurantBreak(candidate){
  areaComparison.prepareBreak(candidate);showView('breaks');if(tripInterface?.getMode()==='easy')document.body.dataset.choiceReview='area';setSheetExpanded(true);
  const target=element('area-comparison').querySelector('[data-stay-query]'),sheet=window.innerWidth>800?element('area-comparison').closest('.journey-sidebar'):element('trip-sheet');
  if(target instanceof HTMLElement&&sheet instanceof HTMLElement){target.focus({preventScroll:true});sheet.scrollTo({top:Math.max(0,sheet.scrollTop+target.getBoundingClientRect().top-sheet.getBoundingClientRect().top-100),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
}
function showPlannedStopOnMap(id){
  if(planningMode!=='precise'||!tripStops?.getStops().some(stop=>stop.id===id))return;
  tripStops.selectStop(id);tripTimeline?.selectStop(id);setSheetExpanded(false);
  precisePlanner.focusStop(id,{focusButton:true});
}

function t(key) { return (['areaPlanBreak','mealPlan','mealDirectoryNote','mealTimingNote'].includes(key)?areaComparisonMessages[language][key]:key==='stayCompareProperty'?stayComparisonMessages[language][key]:undefined) ?? energyPlanMessages[language][key] ?? scheduleMessages[language][key] ?? drivingMessages[language][key] ?? chargingPlanningMessages[language][key] ?? fuelMessages[language][key] ?? tripStopMessages[language][key] ?? liveMessages[language][key] ?? evMessages[language][key] ?? shellMessages[language][key] ?? mobileMessages[language][key] ?? locationMessages[language][key] ?? messages[language][key] ?? key; }
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, character => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character])); }
function money(cents) { return new Intl.NumberFormat(language === 'fr' ? 'fr-FR' : 'en-IE', {style:'currency',currency:'EUR',maximumFractionDigits:2}).format(cents / 100); }
function duration(minutes) { const rounded = Math.round(minutes); return `${Math.floor(rounded / 60)}h${rounded % 60 ? ` ${String(rounded % 60).padStart(2,'0')}m` : ''}`; }
function safeLink(value) { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : null; } catch { return null; } }
function dateLabel(date) { return new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {day:'numeric',month:'short',year:'numeric'}).format(new Date(`${date}T12:00:00`)); }
function timestampLabel(date) { const parsed = new Date(date); return Number.isFinite(parsed.getTime()) ? new Intl.DateTimeFormat(language === 'fr' ? 'fr-FR' : 'en-GB', {dateStyle:'short',timeStyle:'short',timeZone:'Europe/Paris'}).format(parsed) : t('unknown'); }
function control(name) {
  const input = form.elements.namedItem(name);
  if (!(input instanceof HTMLInputElement || input instanceof HTMLSelectElement)) throw new Error(`Missing form control: ${name}`);
  return input;
}
function value(name) { return control(name).value; }
function checked(name) { return /** @type {HTMLInputElement} */ (control(name)).checked; }
function chosenPlan() { return response?.plans.find(plan => plan.id === selectedPlanId) ?? response?.plans[0] ?? null; }
function showRouteRecovery(reason) {
  const panel=element('route-recovery'),links=element('route-recovery-links');
  if(!reason&&panel.hidden)return;
  panel.hidden=!reason;
  links.replaceChildren();
  updateRouteSubmitLabel();
  if(!reason)return;
  const message=element('route-recovery-message');
  message.dataset.i18n=reason;message.textContent=t(reason);
  try {
    const itinerary=buildNavigationHandoffs({origin:precisePlanner.getPoint('origin'),destination:precisePlanner.getPoint('destination'),stops:tripWaypointPoints(tripStops.getStops())});
    for(const [index,part] of itinerary.google.entries()){
      const link=document.createElement('a');
      link.className='source-link';link.href=part.url;link.target='_blank';link.rel='noopener noreferrer';
      const label=document.createElement('span');
      label.dataset.i18n='routeOpenMaps';label.textContent=t('routeOpenMaps');link.append(label);
      if(itinerary.google.length>1)link.append(' ('+(index+1)+'/'+itinerary.google.length+')');
      link.insertAdjacentHTML('beforeend',icon('external'));links.append(link);
    }
  } catch { /* A location unsuitable for external handoff can still be edited or retried. */ }
  message.focus();
}
function feedback(message) {
  for (const id of ['feedback','trip-entry-feedback']) {
    const node=element(id);node.textContent=message;node.hidden=!message;
  }
}
function toast(message,kind='info') { miloToast.show(message,kind); }
function tripBudgetCents() {
  const raw=value('tripBudget').trim();return raw?parseEnergyDecimal(raw,2,10000000)??NaN:null;
}
function validateTripBudget() {
  const input=/** @type {HTMLInputElement} */(control('tripBudget')),invalid=Number.isNaN(tripBudgetCents());
  input.setCustomValidity(invalid?t('tripBudgetInvalid'):'');
  if(invalid)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
  return !invalid;
}
function formRequest() {
  const kind = value('vehicle');
  return {
    routeId: value('destination') === 'Nice' ? 'paris-nice' : 'paris-barcelona',
    origin:'Paris',destination:value('destination'),departureDate:value('departureDate'),dataMode:'demo',
    party:{adults:Number(value('adults')),children:Number(value('children')),rooms:Number(value('rooms'))},
    vehicle:{kind,consumptionPer100:kind === 'ev' ? 18 : kind === 'diesel' ? 5.7 : 6.5,fuelPriceCentsPerUnit:kind === 'ev' ? 58 : kind === 'diesel' ? 178 : 190,startingEnergyPercent:80},
    preferences:{totalBudgetCents:tripBudgetCents(),maxDailyDrivingHours:Number(value('dailyHours')),maxContinuousDrivingMinutes:Number(value('continuousMinutes')),overnightBudgetCents:Math.round(Number(value('nightBudget')) * 100),foodPreferences:value('food') ? [value('food')] : [],requiredAmenities:[...form.querySelectorAll('input[name="amenity"]:checked')].map(input => /** @type {HTMLInputElement} */ (input).value),requireEvCharging:checked('requireEv')},
    selectedStays:response?.request.selectedStays.filter(stay => stay.booked) ?? []
  };
}

async function search(request = formRequest(), options = {showLoading:true,preferredPlanId:''}) {
  searchController?.abort();
  const controller = new AbortController();
  searchController = controller;
  feedback('');
  if (options.showLoading) {
    element('search-title').textContent = `${t('loadingTo')} ${request.destination}.`;
    element('search-description').textContent = `${t('loadingFor')} ${request.party.adults + request.party.children} ${t('travellers')}. ${request.vehicle.kind === 'ev' ? t('loadingEv') : request.preferences.foodPreferences.length ? t('loadingDiet') : ''}`;
    if (!searchDialog.open) searchDialog.showModal();
    setMiloState(/** @type {HTMLImageElement} */(searchDialog.querySelector('img')),'think');
  }
  form.querySelector('button[type="submit"]')?.setAttribute('disabled','');
  try {
    const result = await fetch('/api/plan', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request),signal:controller.signal});
    const data = await result.json();
    if (!result.ok) throw new Error(data.error?.code === 'UNSUPPORTED_CORRIDOR' ? t('sampleRoutes') : t('planFailed'));
    if (!Array.isArray(data.plans) || !Array.isArray(data.stayOptions) || !['ready','infeasible'].includes(data.status)) throw new Error(t('planFailed'));
    if (controller.signal.aborted) return 'cancelled';
    response = /** @type {PlanResponse} */ (data);
    selectedPlanId = response.plans.some(plan => plan.id === options.preferredPlanId) ? options.preferredPlanId : response.recommendedPlanId ?? response.plans[0]?.id ?? '';
    renderResults();
    showView('planner');
    return 'success';
  } catch (error) {
    if (!controller.signal.aborted) feedback(navigator.onLine ? t('planFailed') : t('offline'));
    return controller.signal.aborted ? 'cancelled' : 'failed';
  } finally {
    if (searchController === controller) {
      searchController = null;
      renderResults();
      if(planningMode==='sample')searchDialog.close();
      resetMilo(/** @type {HTMLImageElement} */(searchDialog.querySelector('img')));
      if(planningMode==='sample')form.querySelector('button[type="submit"]')?.removeAttribute('disabled');
    }
  }
}

function planName(plan) { return t(plan.label === 'Balanced' ? 'balanced' : plan.label === 'Experience' ? 'experience' : plan.label === 'Lower known subtotal' ? 'subtotal' : 'budget'); }
function renderResults() {
  if (!response) return;
  element('route-title').innerHTML = `${escapeHtml(response.route.origin)} <span>→</span> ${escapeHtml(response.route.destination)}`;
  element('route-meta').textContent = `${dateLabel(response.request.departureDate)} · ${response.request.party.adults + response.request.party.children} ${t('travellers')} · ${response.route.distanceKm} km ${t('sample').toLowerCase()}`;
  element('plan-options').innerHTML = response.plans.map(plan => `<article class="plan-card ${plan.id === selectedPlanId ? 'selected' : ''}">${plan.recommended ? `<span class="pick-label">${escapeHtml(t('milosPick'))}</span>` : ''}<button class="select-plan" type="button" data-plan="${escapeHtml(plan.id)}" aria-pressed="${plan.id === selectedPlanId}"><span class="plan-name">${escapeHtml(planName(plan))}</span><span class="plan-price">${escapeHtml(money(plan.totalCost.knownCents))}${!plan.totalCost.complete ? '+' : ''}</span><span class="price-note">${escapeHtml(t(plan.totalCost.complete ? 'estimatedTrip' : 'subtotal'))}</span><span class="plan-stats"><span>${plan.days.length} ${escapeHtml(t('drivingDays'))}</span><span>· ${duration(plan.drivingMinutes)}</span></span></button><div class="plan-footer ${plan.id === selectedPlanId ? 'selected-footer' : ''}">${escapeHtml(!plan.totalCost.complete ? t('costsUnknown') : plan.id === selectedPlanId ? t('selected') : t('choose'))}</div></article>`).join('');
  element('infeasible').hidden = response.status !== 'infeasible';
  element('infeasible-reason').textContent = language === 'fr' ? 'Aucun itinéraire fictif ne respecte toutes les limites de conduite, d’énergie, d’accueil et de budget.' : response.infeasibleReasons.join(' ');
  /** @type {HTMLButtonElement} */ (element('save-trip')).disabled = !response.plans.length;
  renderPlan();
  renderFixedStays();
  renderPlaces();
  renderServices();
  hydrateMilo();
}

function renderPlan() {
  if (!response) return;
  const plan = chosenPlan();
  if (!plan) { element('plan-detail').innerHTML = ''; return; }
  const advice = language === 'fr' ? `${plan.overnightCount} ${t('nights')} · vos journées restent sous ${response.request.preferences.maxDailyDrivingHours} h de conduite. Détours et pauses sont inclus dans l’exemple.` : plan.explanation;
  element('plan-detail').innerHTML = `<div class="trip-summary"><img data-milo src="/assets/mascot/idle.png" alt="" width="64" height="64"><div><strong>${escapeHtml(t('recommendation'))}</strong><p>${escapeHtml(advice)}</p></div></div><details class="cost-details"><summary><span>${escapeHtml(t('costBreakdown'))}</span><span>＋</span></summary><div class="cost-grid">${plan.costBreakdown.map(cost => `<div class="cost-item"><span>${escapeHtml(t(cost.key))}</span><strong class="${cost.amountCents === null ? 'unknown-cost' : ''}">${cost.amountCents === null ? escapeHtml(t('unknown')) : escapeHtml(money(cost.amountCents))}</strong></div>`).join('')}</div><p class="section-description cost-basis">${escapeHtml(t('costBasis'))}</p></details><div class="timeline-heading"><h3>${escapeHtml(t('yourDays'))}</h3><span class="small-tag">${plan.days.length} ${escapeHtml(t('drivingDays'))}</span></div>${response.request.preferences.foodPreferences.length ? `<p class="inline-notice">${escapeHtml(t('mealPlanNote'))}</p>` : ''}${plan.days.map(day => {
    const stay = day.overnight;
    const alternatives = response.stayOptions.filter(option => option.eligible && stay && option.region === stay.region && option.id !== stay.id);
    const breaks = day.stops.map(stop => `<span class="road-pause" style="left:${Math.max(5,Math.min(95,Math.round((stop.drivingMinute-day.routeStartMinute)/(day.routeEndMinute-day.routeStartMinute)*100)))}%"></span>`).join('');
    return `<article class="day-card"><div class="day-number">${day.day}</div><div class="day-body"><div class="day-top"><h4>${escapeHtml(day.from)} → ${escapeHtml(day.to)}</h4><span class="driving-tag">${duration(day.drivingMinutes)} ${escapeHtml(t('driving'))}</span></div><p class="day-description">${escapeHtml(dateLabel(day.date))} · ${escapeHtml(t('departureAt'))} ${escapeHtml(day.departureTime)} · ${escapeHtml(t('arrival'))} ${escapeHtml(day.arrivalTime)}${day.arrivalDate !== day.date ? ` (${escapeHtml(dateLabel(day.arrivalDate))})` : ''}</p><div class="day-road" aria-hidden="true"><span style="width:${Math.min(100,Math.round(day.drivingMinutes/(response.request.preferences.maxDailyDrivingHours*60)*100))}%"></span>${breaks}</div><p class="day-description">${day.stops.length} ${escapeHtml(t('breaks'))} · ${day.arrivalEnergyPercent}% ${escapeHtml(t('energyAtArrival'))}</p>${response.request.preferences.foodPreferences.length && day.stops.some(stop => !stop.foodMatch) ? `<p class="service-note">${escapeHtml(t('unmatchedMeals'))}</p>` : ''}${stay ? `<div class="stay-summary"><div><h4>${escapeHtml(stay.name.replace(' — sample',''))}</h4><p>${escapeHtml(t('sampleStay'))}</p><p>${stay.quality}/5 ${escapeHtml(t('sampleRating'))} · ${escapeHtml(dateLabel(stay.date))} · ${stay.rooms} ${escapeHtml(t(stay.rooms === 1 ? 'bookingRoom' : 'bookingRooms'))}</p>${stay.checkInWaitMinutes ? `<p>${escapeHtml(t('checkInWait'))}: ${duration(stay.checkInWaitMinutes)}</p>` : ''}</div><span class="stay-price">${escapeHtml(money(stay.totalCost.knownCents))}</span></div><div class="stay-actions"><button type="button" data-toggle-stays="${day.day}" aria-expanded="false" aria-controls="alternatives-${day.day}">${escapeHtml(t('changeStay'))} ↗</button><label class="booking-check"><input type="checkbox" data-booked-day="${day.day}" ${stay.booked ? 'checked' : ''}><span>${escapeHtml(t('markedBooked'))}</span></label></div>${stay.booked ? `<p class="draft-label">${escapeHtml(t('bookingNote'))}</p>` : ''}<div id="alternatives-${day.day}" class="stay-alternatives" hidden>${alternatives.length ? alternatives.map(option => `<div class="alternative-row"><div><strong>${escapeHtml(option.name.replace(' — sample',''))}</strong><p>${option.quality}/5 ${escapeHtml(t('sampleRating'))} · ${escapeHtml(money(option.totalCost.knownCents))} · ${option.detourMinutes} min ${escapeHtml(t('detour'))}</p></div><button class="secondary-button" type="button" data-stay="${escapeHtml(option.id)}" data-day="${day.day}" ${stay.booked ? 'disabled' : ''}>${escapeHtml(t('switchStay'))}</button></div>`).join('') : `<p class="field-note">${escapeHtml(t('noAlternatives'))}</p>`}</div>` : ''}</div></article>`;
  }).join('')}<p class="field-note">${escapeHtml(t('sampleLimit'))} ${response.request.vehicle.kind === 'ev' ? escapeHtml(t('loadingEv')) : ''}</p>`;
}

function renderFixedStays() {
  const locks = response?.request.selectedStays.filter(stay => stay.booked) ?? [];
  const container = element('fixed-stays');
  container.hidden = !locks.length || response.status !== 'infeasible';
  container.innerHTML = `<p class="section-description">${escapeHtml(t('bookingNote'))}</p>${locks.map(stay => `<div class="alternative-row"><div><strong>${escapeHtml(t('day'))} ${stay.day} · ${escapeHtml(response.stayOptions.find(option => option.id === stay.stayId)?.name ?? stay.stayId)}</strong><p>${escapeHtml(t('fixedStayHelp'))}</p></div><button type="button" class="secondary-button" data-unfix-day="${stay.day}">${escapeHtml(t('unfixStay'))}</button></div>`).join('')}`;
}

function renderPlaces() {
  if (!places) return;
  const request = planningMode === 'sample' && response ? response.request : {...formRequest(),routeId:undefined,directoryMode:true};
  // The form's dietary preference concerns motorway breaks, not hotel breakfast.
  const filtered = filterCuratedPlaces(places, {...request,preferences:{...request.preferences,foodPreferences:[]}});
  const contacts = filtered.stays;
  element('contact-options').innerHTML = contacts.length ? contacts.map(place => {
    const contact = getReservationContact(place);
    const url = safeLink(place.website);
    const source = safeLink(place.sources[0]);
    const charging = place.evCharging?.status && place.evCharging.status !== 'unknown';
    const reviews = googleReviewSearchLink(place);
    const reviewText = googleReviewSearchMessages[language];
    return `<article class="contact-card">${googleVenueButton({namespace:'hotel-directory',id:place.id,name:place.name,address:place.address??place.locality,coordinates:place.coordinates},language)}${propertyPhoto(visuals,place.id,language,t)}<h4>${escapeHtml(place.name)}</h4><p class="place-town">${escapeHtml(place.locality)}</p>${providerBrands(visuals,place.id)}<div class="place-tags"><span>${escapeHtml(t('availabilityUnknown'))}</span>${charging ? `<span>${escapeHtml(t('listedCharging'))}</span>` : ''}</div><details class="place-detail"><summary>${escapeHtml(t('details'))}</summary><p class="contact-info">${escapeHtml(t(`place-${place.id}`))}</p><p class="contact-info">${escapeHtml(t('callChecklist'))}</p><a class="source-link" href="${escapeHtml(source ?? url ?? '#')}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source'))} · ${escapeHtml(t('checked'))} ${escapeHtml(dateLabel(place.checkedDate))} ↗</a></details><div class="contact-actions"><button class="secondary-button" type="button" data-compare-property="${escapeHtml(place.id)}">${icon('bed')}${escapeHtml(t('stayCompareProperty'))}</button>${contact ? `<a class="primary-button" href="${escapeHtml(contact.href)}">${icon('phone')}${escapeHtml(t('callProperty'))}</a>` : `<p class="field-note">${escapeHtml(t('noPhone'))}</p>`}${url ? `<a class="secondary-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escapeHtml(t('officialWebsite'))}</a>` : ''}${reviews ? `<a class="secondary-button" href="${escapeHtml(reviews)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escapeHtml(reviewText.label)}</a>` : ''}</div>${reviews ? `<p class="field-note">${escapeHtml(t('notRated'))} · ${escapeHtml(reviewText.note)}</p>` : ''}</article>`;
  }).join('') : `<div class="view-empty">${escapeHtml(t('noContactMatch'))}</div>`;
}

function renderServices() {
  const request = planningMode === 'sample' && response ? response.request : {...formRequest(),routeId:undefined,directoryMode:true};
  const curated = places ? filterCuratedPlaces(places, {...request,preferences:{...request.preferences,requiredAmenities:request.preferences.serviceAreaAmenities??[],requireEvCharging:false}}) : null;
  const realAreas = curated ? [...curated.areas,...curated.excludedAreas.filter(area => planningMode === 'precise' || area.routeIds.includes(request.routeId))] : [];
  const cards = realAreas.map(area => {
    const contact = getReservationContact(area);
    const source = safeLink(area.sources[0]);
    const website = safeLink(area.sources.find(url => url.includes('vinci-autoroutes.com') || url.includes('autogrill.fr') || url.includes('aires-autoroute-areas.com')) ?? area.sources[0]);
    const reasons = area.matchReasons ?? [];
    const reviewText=googleReviewSearchMessages[language];
    const meals=area.foodOutlets.map((outlet,index)=>{
      const reviews=googleReviewSearchLink({name:`${outlet} · ${area.name}`,address:area.address,locality:area.locality??`${area.motorway}, France`});
      return `<div class="contact-actions"><strong>${escapeHtml(outlet)}</strong>${planningMode==='precise'?`<button class="secondary-button" type="button" data-plan-meal-area="${escapeHtml(area.id)}" data-plan-meal="${index}">${icon('food')}${escapeHtml(t('mealPlan'))} · ${escapeHtml(outlet)}</button>`:''}${reviews?`<a class="secondary-button" href="${escapeHtml(reviews)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escapeHtml(reviewText.label)}</a>`:''}</div>`;
    }).join('');
    return `<article class="service-card"><div class="service-top"><div><h3>${escapeHtml(area.name)}</h3><p class="place-town">${escapeHtml(area.motorway)} · ${escapeHtml(t('direction'))}: ${escapeHtml(area.direction)}</p></div><span class="service-rating">${escapeHtml(t('notRated'))}</span></div>${providerBrands(visuals,area.id)}<div class="service-columns"><div><h4>${icon('food')}${escapeHtml(t('food'))}</h4>${meals}<p class="field-note">${escapeHtml(reviewText.note)}</p>${request.preferences.foodPreferences.length ? `<p class="service-note">${escapeHtml(t('noFoodMatch'))}</p>` : ''}</div><div><h4>${icon('bolt')}${escapeHtml(t('fuelCharging'))}</h4><p>${escapeHtml(area.fuel.brand ?? t('notVerified'))} · ${escapeHtml(t('listedCharging'))}${area.evCharging.operator ? ` (${escapeHtml(area.evCharging.operator)})` : ''}</p><p class="field-note">${escapeHtml(t('unknown'))}: ${escapeHtml(t('fuelGrade'))}, ${escapeHtml(t('chargingFees'))}</p></div></div><p class="service-note">${escapeHtml(t('accessUnverified'))}</p>${reasons.length ? `<p class="field-note">${escapeHtml(reasons.join(' · '))}</p>` : ''}<div class="contact-actions">${planningMode==='precise'?`<button class="secondary-button" type="button" data-plan-area="${escapeHtml(area.id)}">${icon('coffee')}${escapeHtml(t('areaPlanBreak'))}</button>`:''}${contact ? `<a class="secondary-button" href="${escapeHtml(contact.href)}">${icon('phone')}${escapeHtml(t('callServices'))}</a>` : `<span class="field-note">${escapeHtml(t('noPhone'))}</span>`}${website ? `<a class="secondary-button" href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escapeHtml(t('officialWebsite'))}</a>` : ''}</div>${contact ? `<p class="field-note">${escapeHtml(t('callNotChargingSupport'))}</p>` : ''}${source ? `<a class="source-link" href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source'))} · ${escapeHtml(t('checked'))} ${escapeHtml(dateLabel(area.checkedDate))} ↗</a>` : ''}</article>`;
  }).join('');
  const sampleCards = (planningMode === 'sample' ? response?.serviceAreas??[] : []).slice(0,3).map(area => `<article class="service-card"><div class="service-top"><div><h3>${escapeHtml(area.name)}</h3><p class="place-town">${escapeHtml(t('sample'))} · ${escapeHtml(area.directionDescription)}</p></div><span class="service-rating">${area.quality.toFixed(1)}/5 ${escapeHtml(t('sampleRating'))}</span></div>${providerBrands(visuals,area.id)}<div class="service-columns"><div><h4>${icon('food')}${escapeHtml(t('food'))}</h4><p>${escapeHtml(area.foodPreferences.map(key => t(key)).join(' · '))}</p></div><div><h4>${icon('bolt')}${escapeHtml(t('fuelCharging'))}</h4><p>${escapeHtml(area.fuelTypes.map(key => t(key)).join(' · '))} · CCS2</p><p class="field-note">${escapeHtml(t('unknown'))}: ${escapeHtml(t('chargingFees'))}</p></div></div></article>`).join('');
  element('service-options').innerHTML = `<p class="field-note">${escapeHtml(t('mealDirectoryNote'))}</p><p class="field-note">${escapeHtml(t('mealTimingNote'))}</p>${cards || ''}${planningMode === 'sample' ? `<h3>${escapeHtml(t('sampleServices'))}</h3>${sampleCards || `<div class="view-empty">${escapeHtml(t('noServicesMatch'))}</div>`}` : ''}<p class="field-note directory-brand-note">${escapeHtml(t('brandNote'))}</p>`;
}

async function loadPlaces() {
  try {
    const result = await fetch('/data/places.json');
    if (!result.ok) throw new Error('Unavailable');
    const data = await result.json();
    if (!Array.isArray(data.overnightProperties) || !Array.isArray(data.motorwayAreas)) throw new Error('Invalid directory');
    places = data;
    renderPlaces(); renderServices();
  } catch { element('contact-options').textContent = t('contactFailed'); }
}

async function openSavedTrip(trip) {
  setPlanningMode('sample',false);
  fillForm(trip.request);
  const status = navigator.onLine ? await search(trip.request,{showLoading:true,preferredPlanId:trip.selectedPlanId}) : 'failed';
  if (status === 'failed' && trip.response?.dataMode === 'demo' && Array.isArray(trip.response.plans)) {
    response=trip.response;selectedPlanId=trip.selectedPlanId;renderResults();showView('planner');feedback(t('savedUnverified'));
  }
}
function renderSaved() {
  if(personalStopManager)element('personal-stop-manager').innerHTML=personalStopManager.managerHtml();
  const sampleHistory=readSampleDrafts(),trips=sampleHistory.drafts;
  const roadHistory=readRoadHistory(),roadDrafts=roadHistory.drafts;
  element('road-saved-options').innerHTML = roadHistory.status==='unavailable'?`<p class="inline-notice" role="status">${escapeHtml(t('roadHistoryUnavailable'))}</p><button type="button" class="secondary-button" id="road-history-retry">${icon('route')}${escapeHtml(t('roadHistoryRetry'))}</button>`:roadDrafts.map(draft=>`<article class="saved-card"><div><h3>${escapeHtml(humanPlaceLabel(draft.name,t('yourTrip')))}</h3><p>${escapeHtml(humanPlaceLabel(draft.snapshot.origin.label,t('mapPin')))} → ${escapeHtml(humanPlaceLabel(draft.snapshot.destination.label,t('mapPin')))}</p><span class="draft-label">${escapeHtml(t('routeSaved'))}</span><p class="field-note" data-saved-routing-disclosure>${escapeHtml(t('savedRoadRouting'))}</p></div><div class="saved-actions"><button class="secondary-button" type="button" data-open-road="${escapeHtml(draft.id)}">${icon('route')}${escapeHtml(t('openTrip'))}</button><button class="text-button" type="button" data-delete-road="${escapeHtml(draft.id)}">${escapeHtml(t('deleteTrip'))}</button></div></article>`).join('');
  element('saved-options').innerHTML = sampleHistory.status==='unavailable'?`<p class="inline-notice" role="status">${escapeHtml(t('sampleHistoryUnavailable'))}</p><button type="button" class="secondary-button" id="sample-history-retry">${icon('route')}${escapeHtml(t('sampleHistoryRetry'))}</button>`:trips.length ? trips.map(trip => `<article class="saved-card"><div><h3>${escapeHtml(trip.name)}</h3><p>${escapeHtml(trip.request.origin ?? 'Paris')} → ${escapeHtml(trip.request.destination ?? '')} · ${escapeHtml(trip.request.departureDate ?? '')}</p><span class="draft-label">${escapeHtml(t('savedDraft'))}</span></div><div class="saved-actions"><button class="secondary-button" type="button" data-open-trip="${escapeHtml(trip.id)}">${escapeHtml(t('openTrip'))}</button><button class="text-button" type="button" data-delete-trip="${escapeHtml(trip.id)}">${escapeHtml(t('deleteTrip'))}</button></div></article>`).join('') : roadDrafts.length||roadHistory.status==='unavailable' ? '' : `<div class="empty-state"><span class="empty-symbol">↝</span><p>${escapeHtml(t('noSaved'))}</p></div>`;
}
function showView(view,category='') {
  document.body.dataset.exploreCategory=category;
  document.querySelectorAll('[data-category]').forEach(button=>{
    if(/** @type {HTMLElement} */(button).dataset.category===category)button.setAttribute('aria-current','true');
    else button.removeAttribute('aria-current');
  });
  if(view==='breaks'&&category==='food')/** @type {HTMLDetailsElement} */(element('area-directory')).open=planningMode==='sample';
  delete document.body.dataset.choiceReview;
  if(view!==currentView)cancelProfileReviewReturn('changed');
  currentView = view;guidedTripFlow?.refresh();
  const sheetTitle=element('sheet-title');sheetTitle.dataset.i18n=view==='breaks'?'navBreaks':view==='saved'?'navSaved':'yourTrip';sheetTitle.textContent=t(sheetTitle.dataset.i18n);
  document.body.dataset.view=view;setSheetExpanded(true);
  document.querySelectorAll('button[data-view]').forEach(button => { button.classList.toggle('active', /** @type {HTMLElement} */ (button).dataset.view === view); button.setAttribute('aria-current',/** @type {HTMLElement} */ (button).dataset.view === view ? 'page' : 'false'); });
  ['planner','breaks','saved'].forEach(name => { element(`${name}-view`).hidden = view !== name; });
  if (view === 'saved') renderSaved();
  tripFlow?.render();
  if(view==='planner'&&planningMode==='precise')requestAnimationFrame(()=>precisePlanner?.fit());
}
function translate() {
  tripFlow?.render();departureEnergy?.render();renderSimpleCosts();
  breakReminder?.render();
  tripTimeline?.render();travellerProfile?.render();tripInputReview?.render();tripSourcePreparation?.render();tripInterface?.render();renderGuidedTripControls();googleVenueDetails?.render();
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(/** @type {HTMLElement} */ (node).dataset.i18n); });
  element('language-switch').textContent = language === 'en' ? 'FR' : 'EN';
  element('language-switch').setAttribute('aria-label',language === 'en' ? 'Passer en français' : 'Switch to English');
  validateTripBudget();updateRange(); renderResults(); renderSaved();
  updateModeLabels();tripExpenses?.render();precisePlanner?.refresh({fit:false});livePlanner?.render();evQuotes?.render();tripStops?.render();tripSchedule?.render();energyPlanner?.render();stayComparison?.render();areaComparison?.render();motorwaySearch?.render();chargingComparison?.render();itineraryComparison?.render();overnightAlternatives?.render();overnightJourneys?.render();fuelJourneys?.render();chargingJourneys?.render();fuelSearch?.refreshContext();fuelDetours?.sync();fuelDetours?.render();restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();refreshChargingContext();renderPlaces();renderServices();renderCharging();driving?.refresh();hydrateIcons();hydrateMilo();
}
function updateRange() {
  element('daily-hours-value').textContent = `${value('dailyHours')} h`;
  const count=(name,singular,plural)=>`${value(name)} ${t(value(name)==='1'?singular:plural)}`;
  const budget=control('nightBudget'),budgetLabel=budget.value!==''&&budget.validity.valid?`${money(Number(budget.value)*100)} ${t('summaryMaxNight')}`:t('unknown');
  const facts=[['party','users',`${count('adults','summaryAdult','summaryAdults')} · ${count('children','summaryChild','summaryChildren')}`],['rooms','bed',`${value('rooms')} ${t(value('rooms')==='1'?'bookingRoom':'bookingRooms')}`],['vehicle',value('vehicle')==='ev'?'bolt':'car',t(value('vehicle')==='ev'?'electric':value('vehicle'))],['budget','wallet',budgetLabel],['driving','clock',`≤ ${value('dailyHours')} ${t('perDay')}`]];
  element('preferences-summary').innerHTML=facts.map(([key,symbol,label])=>`<span class="preference-fact" data-preference-fact="${key}">${icon(symbol)}<span>${escapeHtml(label)}${key==='budget'?`<small>${escapeHtml(t('allRooms'))}</small>`:''}</span></span>`).join('');
}
function defaultDate() { const date = new Date(); date.setDate(date.getDate() + 7); const parts = new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Paris',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date); return `${parts.find(part => part.type === 'year').value}-${parts.find(part => part.type === 'month').value}-${parts.find(part => part.type === 'day').value}`; }
function fillForm(request) {
  control('destination').value = request.destination;
  control('departureDate').value = request.departureDate;
  control('adults').value = String(request.party.adults);
  control('children').value = String(request.party.children);
  control('rooms').value = String(request.party.rooms);
  control('vehicle').value = request.vehicle.kind;
  control('dailyHours').value = String(request.preferences.maxDailyDrivingHours);
  control('nightBudget').value = String(request.preferences.overnightBudgetCents / 100);
  const cap=request.preferences.totalBudgetCents;control('tripBudget').value=Number.isSafeInteger(cap)&&cap>=0&&cap<=10000000?(cap/100).toFixed(2):'';validateTripBudget();
  control('continuousMinutes').value = String(request.preferences.maxContinuousDrivingMinutes);
  control('food').value = request.preferences.foodPreferences[0] ?? '';
  /** @type {HTMLInputElement} */ (control('requireEv')).checked = request.preferences.requireEvCharging;
  form.querySelectorAll('input[name="amenity"]').forEach(input => { /** @type {HTMLInputElement} */ (input).checked = request.preferences.requiredAmenities.includes(/** @type {HTMLInputElement} */ (input).value); });
  updateRange();fuelSearch?.refreshContext();fuelDetours?.sync();restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();refreshChargingContext();
}


function renderGuidedTripControls(){
  const messages=guidedTripMessages[language],settings=tripSchedule?.getSettings();
  tripQuestions?.render();
  document.body.dataset.questionStep=tripQuestions?.getState().step??'';document.body.dataset.vehicleConfirmed=String(vehicleConfirmed);
  document.body.dataset.hasTripDraft=String(Boolean(value('locationOrigin')||value('locationDestination')));
  element('reset-form').querySelector('[data-reset-label]').textContent=language==='fr'?'Recommencer':'Start again';
  element('profile-onboarding').textContent=language==='fr'?'Préparer mon profil (facultatif)':'Set up my profile (optional)';
  const revisit=element('revisit-trip-questions');if(revisit){revisit.hidden=!precisePlanner?.snapshot();revisit.textContent=language==='fr'?'Détails du trajet':'Trip details';}
  element('question-find-stops').textContent=language==='fr'?'Trouver des arrêts (facultatif)':'Find stops (optional)';
  element('question-explore-stops').textContent=language==='fr'?'Explorer les lieux moi-même':'Explore places myself';
  renderCompletedProfileInvitation();
  element('guided-trip-controls').hidden=planningMode!=='precise'||tripInterface?.getMode()!=='easy';
  for(const name of ['time','zone']){
    element('guided-trip-controls').querySelector(`[data-guided-label="${name}"]`).textContent=messages[name];
    element(`guided-trip-${name}`).setAttribute('aria-label',messages[name]);
  }
  const date=value('departureDate');element('guided-trip-date').setAttribute('aria-label',`${messages.dateEdit} · ${date}`);
  element('guided-trip-date').querySelector('[data-guided-date]').textContent=/^\d{4}-\d{2}-\d{2}$/.test(date)?new Intl.DateTimeFormat(language==='fr'?'fr-FR':'en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(`${date}T12:00:00Z`)):messages.date;
  if(settings){
    const time=/** @type {HTMLInputElement} */(element('guided-trip-time')),zone=/** @type {HTMLSelectElement} */(element('guided-trip-zone'));
    if(document.activeElement!==time)time.value=settings.departureTime??'';
    if(document.activeElement!==zone)zone.value=settings.timeZone;
  }
  const status=element('guided-trip-status'),busy=['routing','stops'].includes(guidedTripState);
  status.hidden=planningMode!=='precise'||tripInterface?.getMode()!=='easy'||!messages[guidedTripState];
  status.querySelector('[data-guided-status-text]').textContent=messages[guidedTripState]??'';
  element('guided-trip-cancel').hidden=!busy;element('guided-trip-cancel').textContent=messages.cancel;
  const vehicle=/** @type {HTMLButtonElement} */(element('guided-trip-vehicle'));vehicle.querySelector('[data-guided-vehicle-label]').textContent=messages.vehicleShort;vehicle.setAttribute('aria-label',messages.vehicle);
  vehicle.hidden=!precisePlanner?.snapshot();
  vehicle.disabled=busy||Boolean(livePlanner?.getPreparationContext().busy);
}
function updateRouteSubmitLabel(){
  if(!element('route-recovery').hidden){element('submit-label').textContent=t('routeRetry');return;}
  element('submit-label').textContent=planningMode==='precise'&&tripInterface?.getMode()==='easy'?(language==='fr'?'Voir la route':'Show route'):t(planningMode==='precise'?'compareRoutes':'findRhythm');
}
function updateModeLabels() {
  // A road needs confirmed endpoints; optional stay/date fields must not block its native submit.
  /** @type {HTMLButtonElement} */(form.querySelector('.plan-submit')).formNoValidate=planningMode==='precise';
  element('search-scope').dataset.i18n=planningMode==='precise'?'routeSearchScope':'sampleSearch';element('search-scope').textContent=t(element('search-scope').dataset.i18n);
  updateRouteSubmitLabel();
  renderGuidedTripControls();
  element('contact-note').textContent=t(planningMode==='precise'?'directoryNote':'contactNote');
  element('motion-toggle').setAttribute('aria-label',t(motionPaused?'motionResume':'motionPause'));
  for(const [id,key] of [['use-location','useLocation'],['map-locate','centerLocation'],['swap-locations','swapLocations'],['notifications-toggle','notifications'],['notifications-close','close'],['navigation-close','close'],['reset-form','resetJourney']])element(id).setAttribute('aria-label',t(key));
  element('sheet-toggle').setAttribute('aria-label',t(element('sheet-toggle').getAttribute('aria-expanded')==='true'?'collapsePanel':'expandPanel'));
  for (const key of ['origin','destination']) {
    element(`location-${key}`).setAttribute('placeholder',t(key==='origin'?'preciseOrigin':'preciseDestination'));
    document.querySelector(`[data-lookup-point="${key}"]`).setAttribute('aria-label',`${t('lookupAddress')} · ${t(key==='origin'?'preciseOrigin':'preciseDestination')}`);
  }
}
function setPlanningMode(mode,autoSearch=true) {
  delete document.body.dataset.journeyFocus;
  guidedTripFlow?.cancel();
  if(!['precise','sample'].includes(mode))return;
  searchController?.abort();precisePlanner?.cancel();searchDialog.close();
  planningMode=mode;document.body.dataset.planningMode=mode;/** @type {HTMLDetailsElement} */(element('area-directory')).open=mode==='sample';/** @type {HTMLButtonElement} */(form.querySelector('button[type="submit"]')).disabled=mode==='precise'&&precisePlanner?.isRateLimited()===true;precisePlanner?.setActive?.(mode==='precise');mobile?.cancelLocation();element('map-locate').hidden=mode==='sample';feedback('');
  element('precise-fields').hidden=mode!=='precise';element('precise-results').hidden=mode!=='precise';
  element('sample-fields').hidden=mode!=='sample';element('sample-results').hidden=mode!=='sample';
  element('precise-preferences-note').hidden=mode!=='precise';
  document.querySelectorAll('button[data-planning-mode]').forEach(button=>button.setAttribute('aria-pressed',String(/** @type {HTMLElement} */(button).dataset.planningMode===mode)));
  updateModeLabels();renderPlaces();renderServices();tripTimeline?.render();navigationJourney?.render();
  if(mode==='sample' && !response && autoSearch)void search();
  if(mode==='precise')requestAnimationFrame(()=>precisePlanner?.fit());
  livePlanner?.setSnapshot(mode==='precise'?precisePlanner?.snapshot():null);energyPlanner?.setSnapshot(mode==='precise'?precisePlanner?.snapshot():null);stayComparison?.sync();areaComparison?.sync();chargingComparison?.refresh();itineraryComparison?.sync();overnightAlternatives?.sync();overnightJourneys?.sync();tripInputReview?.render();tripSourcePreparation?.render();fuelJourneys?.sync();chargingJourneys?.syncSelection();evBackup?.render();fuelSearch?.refreshContext();fuelDetours?.sync();restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();refreshChargingContext();
}
function currentChargingRoad(){return planningMode==='precise'?chargingCorridorRequest(precisePlanner?.snapshot(),{online:navigator.onLine!==false}):null;}
function chargingIsCorridor(){return /** @type {HTMLSelectElement} */(element('charging-location')).value==='corridor';}
function chargingSearchDisabled(){const select=/** @type {HTMLSelectElement} */(element('charging-location'));return Boolean(chargingController)||select.disabled||(chargingIsCorridor()&&!currentChargingRoad())||navigator.onLine===false;}
function clearCharging(message='',{revoke=true}={}) {
  chargingDisplayResetPending=false;if(revoke)chargingGeneration++;chargingController?.abort();chargingController=null;chargingData=null;clearTimeout(chargingEvidenceTimer);chargingEvidenceTimer=null;updateDiscoveryMap('charging',[]);
  chargingClearMessage=typeof message==='string'?message:'';
  releaseMilo(element('charging-options'));element('charging-options').textContent=chargingClearMessage?t(chargingClearMessage):'';
  const button=/** @type {HTMLButtonElement} */(element('find-charging'));button.disabled=chargingSearchDisabled();button.setAttribute('aria-busy','false');
  evQuotes?.setStations([], '');chargingComparison?.refresh();
}
function chargingFilters(){return {connector:/** @type {HTMLSelectElement} */(element('charging-connector')).value,minPowerKw:Number(/** @type {HTMLSelectElement} */(element('charging-power')).value)};}
function chargingContextPoints(){return chargingSearchPoints({origin:precisePlanner?.getPoint('origin'),destination:precisePlanner?.getPoint('destination'),stops:tripStops?.getStops()??[]});}
function refreshChargingContext(){
  const points=chargingContextPoints(),road=currentChargingRoad(),key=JSON.stringify({points,road,mode:planningMode,vehicle:value('vehicle')});
  // Model typing already revoked this discovery. Draining its display must not
  // revoke a source review captured from those same current facts a second time.
  if(chargingDisplayResetPending){chargingContextKey=key;clearCharging('',{revoke:false});}
  else if(key!==chargingContextKey){chargingContextKey=key;clearCharging();}
  const select=/** @type {HTMLSelectElement} */(element('charging-location')),previous=select.value;
  select.innerHTML=planningMode==='precise'?`<option value="corridor" ${road?'':'disabled'}>${escapeHtml(t('chargingAlongRoad'))}</option>`+points.map(item=>`<option value="${escapeHtml(item.id)}">${escapeHtml(t(item.id==='origin'?'chargingAtOrigin':item.id==='destination'?'chargingAtDestination':'chargingAround'))} · ${escapeHtml(item.point.label)}</option>`).join(''):'';
  select.value=previous==='corridor'||points.some(point=>point.id===previous)?previous:points[0]?.id??'';
  select.disabled=planningMode!=='precise'||!points.length;select.setAttribute('aria-label',t('chargingSearchPoint'));
  /** @type {HTMLButtonElement} */(element('find-charging')).disabled=chargingSearchDisabled();
  if(select.disabled)element('charging-options').textContent=t(planningMode==='precise'?'chargingSelectPoint':'chargingPreciseOnly');
  else if(chargingIsCorridor()&&!road)element('charging-options').textContent=t('chargingRoadMissing');
  clearTimeout(chargingRoadTimer);chargingRoadTimer=null;
  if(road){const result=precisePlanner.snapshot().result,expiry=Math.min(Date.parse(result.quoteExpiresAt),Date.parse(result.fetchedAt)+900000);chargingRoadTimer=setTimeout(()=>{if(chargingIsCorridor()||chargingData?.searchMode==='corridor')clearCharging('chargingRoadExpired');refreshChargingContext();},Math.max(1,expiry-Date.now()+1));}
}
function filteredChargingStations(){return (chargingData?.stations??[]).slice(0,12).filter(station=>chargingPointsMatching(station,chargingFilters()).length>0);}
function currentChargingEvidence(){const road=currentChargingRoad();return chargingCorridorCurrent(chargingData)&&road?.routeId===chargingData?.routeId;}
function updateChargingQuoteStations(){const usable=planningMode==='precise'&&(chargingData?.searchMode!=='corridor'||currentChargingEvidence());evQuotes?.setStations(usable?filteredChargingStations().map(station=>({...station,name:humanPlaceLabel(station.name,t('unknown'))})):[],usable?chargingData?.stationToken??'':'');}
function scheduleChargingEvidenceExpiry(){
  clearTimeout(chargingEvidenceTimer);chargingEvidenceTimer=null;
  if(chargingData?.searchMode!=='corridor'||!chargingData.stationToken)return;
  const expiry=Math.min(Date.parse(chargingData.stationExpiresAt),Date.parse(chargingData.fetchedAt)+600000,...chargingData.stations.map(station=>Date.parse(station.fetchedAt)+600000));
  if(Number.isFinite(expiry))chargingEvidenceTimer=setTimeout(()=>clearCharging('chargingReportsExpired'),Math.max(1,expiry-Date.now()+1));
}
function connectorConditions(point) {
  const fresh=reportTimestampIsFresh(point);
  return (point.connectors??[]).map(connector=>{
    const state=fresh&&['functional','unavailable'].includes(point.connectorStates?.[connector])?point.connectorStates[connector]:'unknown';
    const name=({ccs:'CCS',type2:'Type 2',chademo:'CHAdeMO',domestic:t('domestic'),other:t('otherConnector')}[connector]??connector);
    return `${name}: ${t('connector-'+state)}`;
  }).join(' · ');
}
function renderCharging() {
  chargingComparison?.refresh();const container=element('charging-options');
  if(!chargingData){if(chargingClearMessage&&!chargingController)container.textContent=t(chargingClearMessage);return;}
  chargingClearMessage='';const data=chargingData;updateDiscoveryMap('charging',['ready','partial','stale-cache','no-data'].includes(data.status)?chargingDiscoveryMarkers(filteredChargingStations(),chargingFilters()):[]);
  if(!['ready','partial','stale-cache','no-data'].includes(data.status)){container.textContent=t(data.status==='busy'?'locationBusy':data.status==='no-coverage'?'chargingCoverage':'chargingUnavailable');return;}
  const corridor=data.searchMode==='corridor',stations=filteredChargingStations(),filters=chargingFilters(),count=stations.reduce((total,station)=>total+chargingPointsMatching(station,filters).length,0);
  const reviewText=googleReviewSearchMessages[language];
  container.innerHTML=`<p class="charging-area-label">${icon('pin')}${escapeHtml(corridor?t('chargingAlongRoad'):t('chargingAround'))} ${escapeHtml(corridor?'':chargingQueryLabel)}</p>${corridor?`<p class="charging-corridor-note">${icon('route')}${escapeHtml(t('chargingCorridorNote'))}</p>`:''}<p class="charging-result-count">${stations.length} ${escapeHtml(t('chargingShown'))} · ${count} ${escapeHtml(t('chargingMatched'))}</p>${data.status==='partial'?`<p class="inline-notice">${escapeHtml(t('chargingCorridorPartial'))}</p>`:''}${data.status==='stale-cache'?`<p class="inline-notice">${escapeHtml(t('chargingStale'))}</p>`:''}<div class="charging-grid">${stations.map((station,index)=>{const reviews=googleReviewSearchLink({name:station.name,address:station.address,locality:station.city,coords:station.coordinates});const canSelect=canAddChargingStop(station,tripStops.getStops(),filters),blocked=!chargingStationPoint(station)?t('chargingLocationUnknown'):!canSelect?(tripStops.getStops().length>=8?t('tripStopMax'):areaComparisonMessages[language].duplicate):data.status!=='ready'?t(data.status==='partial'?'chargingCorridorPartial':'chargingReportsExpired'):corridor&&!currentChargingEvidence()?t('chargingReportsExpired'):!currentChargingRoad()?areaComparisonMessages[language].need:'';return `<article class="charging-card" data-discovery-card="charging:${index}"><h4 tabindex="-1">${icon('bolt')}${escapeHtml(humanPlaceLabel(station.name,t('unknown')))}</h4><p>${escapeHtml(humanPlaceLabel(station.operator,t('unknown')))}</p><p>${escapeHtml(humanPlaceLabel(station.address,''))} · ${escapeHtml(humanPlaceLabel(station.city,''))}${!corridor&&Number.isFinite(station.distanceKm)?` · ${escapeHtml(station.distanceKm)} ${escapeHtml(t('chargingDistanceKind'))}`:''}</p>${corridor&&Number.isFinite(station.distanceAlongRouteMeters)?`<p class="charging-road-progress">${icon('route')}≈ ${new Intl.NumberFormat(language==='fr'?'fr-FR':'en-GB',{maximumFractionDigits:1}).format(station.distanceAlongRouteMeters/1000)} ${escapeHtml(t('chargingFromStart'))}</p>`:''}<p>${escapeHtml(t('chargingUnknown'))}</p><div class="charger-points">${chargingPointsMatching(station,filters).map(point=>{const fresh=pointReportIsFresh(point);return `<div class="charger-point" data-charging-point="${escapeHtml(point.id)}"><strong>${escapeHtml(point.connectors.map(connector=>({ccs:'CCS',type2:'Type 2',chademo:'CHAdeMO',domestic:t('domestic'),other:t('otherConnector')}[connector]??connector)).join(' · '))} · ${point.powerKw===null?escapeHtml(t('unknown')):escapeHtml(point.powerKw)+' kW'}</strong><span class="availability ${fresh?escapeHtml(point.availability):''}">${escapeHtml(t(fresh?'charging-'+point.availability:'chargingAvailabilityUnknown'))}</span><p class="connector-condition">${escapeHtml(connectorConditions(point))}</p><p>${escapeHtml(t('chargingReported'))}: ${point.reportedUpdatedAt?escapeHtml(timestampLabel(point.reportedUpdatedAt)):escapeHtml(t('chargingUnknownTime'))}</p>${point.availabilityObservedAt?`<p class="charging-observation">${escapeHtml(t('chargingObservation'))}: ${escapeHtml(timestampLabel(point.availabilityObservedAt))} · ${escapeHtml(t('chargingFreshness-'+(point.availabilityFreshness==='fresh'&&!fresh?'stale':point.availabilityFreshness)))}</p>`:''}<p>${escapeHtml(t('chargingPointId'))}: ${escapeHtml(humanPlaceLabel(point.id,t('unknown')))}</p></div>`;}).join('')}</div>${chargingStationPoint(station)?`<button class="secondary-button discovery-show" type="button" data-discovery-show="charging:${index}">${icon('pin')}${escapeHtml(t('showOnMap'))}</button>`:''}<button class="secondary-button" type="button" data-charging-compare="${index}" ${!blocked?'':'disabled'}>${icon('route')}${escapeHtml(t('chargingCompareRoad'))}</button>${blocked?`<p class="field-note" data-charging-choice-blocked>${escapeHtml(blocked)}</p>`:''}${corridor?'':`<button class="secondary-button charging-stop-add" type="button" data-charging-add="${index}" ${canAddChargingStop(station,tripStops.getStops(),filters)?'':'disabled'}>${icon('pin')}${escapeHtml(t('chargingAddBreak'))}</button>`}${!chargingStationPoint(station)?`<p class="field-note">${escapeHtml(t('chargingLocationUnknown'))}</p>`:''}${googleVenueButton({namespace:'charging-irve',id:station.id,name:station.name,address:station.address,coordinates:station.coordinates},language)}${reviews?`<div class="contact-actions"><a class="secondary-button" href="${escapeHtml(reviews)}" target="_blank" rel="noopener noreferrer">${icon('external')}${escapeHtml(reviewText.label)}</a></div><p class="field-note">${escapeHtml(reviewText.note)}</p>`:''}<details class="charging-card-details"><summary>${escapeHtml(t('details'))}</summary><p>${escapeHtml(humanPlaceLabel(station.reportedOpeningHours,t('unknown')))} · ${escapeHtml(humanPlaceLabel(station.reportedAccessConditions,t('unknown')))}</p><p>${escapeHtml(t('chargingFiltersUnverified'))}</p></details><a class="source-link" href="${escapeHtml(chargingStationSource(station)??'https://odre.opendatasoft.com/explore/dataset/bornes-irve/')}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source'))} ↗</a></article>`;}).join('')}</div>${!stations.length?`<p class="field-note">${escapeHtml(t(data.stations?.length?'chargingNoMatch':'chargingEmpty'))}</p>`:''}${corridor?`<details class="charging-corridor-coverage"><summary>${escapeHtml(t('details'))}</summary><p>${escapeHtml(t('chargingCorridorBounded'))}</p>${(data.sampledAreas??[]).map(area=>`<p>${Math.round(area.progress*100)}% · ${escapeHtml(t(area.status==='ready'?'chargingAreaReady':area.status==='no-data'?'chargingAreaEmpty':area.status==='stale-cache'?'chargingAreaStale':area.status==='no-coverage'?'chargingAreaNoCoverage':'chargingAreaUnavailable'))}</p>`).join('')}</details>`:''}${data.truncated?`<p class="field-note">${escapeHtml(t('chargingTruncated'))}</p>`:''}<p class="field-note">${escapeHtml(t('fetched'))}: ${escapeHtml(timestampLabel(data.fetchedAt))}</p>${data.dynamicFetchedAt?`<p class="field-note">${escapeHtml(t('chargingFeedRetrieved'))}: ${escapeHtml(timestampLabel(data.dynamicFetchedAt))}</p>`:''}<a class="source-link" href="https://transport.data.gouv.fr/datasets/beta-bases-nationales-des-points-de-recharge-pour-vehicules-electriques-en-france-irve" target="_blank" rel="noopener noreferrer">PAN / IRVE ↗</a>`;
}
function ageChargingReports() {
  if(!chargingData)return;
  if(chargingData.searchMode==='corridor'&&chargingData.stationToken&&!currentChargingEvidence()){clearCharging('chargingReportsExpired');refreshChargingContext();return;}
  const points=new Map((chargingData.stations??[]).flatMap(station=>(station.points??[]).map(point=>[point.id,point])));
  element('charging-options').querySelectorAll('[data-charging-point]').forEach(node=>{
    const point=points.get(/** @type {HTMLElement} */(node).dataset.chargingPoint);if(!point)return;
    const fresh=pointReportIsFresh(point),status=node.querySelector('.availability'),observation=node.querySelector('.charging-observation');
    if(status){status.textContent=t(fresh?'charging-'+point.availability:'chargingAvailabilityUnknown');status.className=`availability ${fresh?point.availability:''}`;}
    const connectors=node.querySelector('.connector-condition');if(connectors)connectors.textContent=connectorConditions(point);
    if(observation)observation.textContent=`${t('chargingObservation')}: ${timestampLabel(point.availabilityObservedAt)} · ${t('chargingFreshness-'+(point.availabilityFreshness==='fresh'&&!fresh?'stale':point.availabilityFreshness))}`;
  });
}
async function loadCharging() {
  refreshChargingContext();if(planningMode!=='precise'||navigator.onLine===false)return;
  const corridor=chargingIsCorridor(),road=currentChargingRoad(),point=chargingContextPoints().find(item=>item.id===/** @type {HTMLSelectElement} */(element('charging-location')).value)?.point;
  if(corridor?!road:!point){element('charging-options').textContent=t(corridor?'chargingRoadMissing':'chargingSelectPoint');return;}
  clearCharging();activateDiscoveryMap('charging');const generation=chargingGeneration,key=chargingContextKey;const controller=new AbortController();chargingController=controller;chargingQueryLabel=corridor?t('chargingAlongRoad'):point.label;
  const container=element('charging-options'),button=/** @type {HTMLButtonElement} */(element('find-charging'));
  container.innerHTML=`<div class="charging-query-status" role="status">${miloScene('charging',40)}<span>${escapeHtml(t('chargingLoading'))}</span><button type="button" class="text-button" data-charging-cancel>${escapeHtml(t('chargingCancel'))}</button></div>`;hydrateMilo(container);setMiloState(container.querySelector('[data-milo]'),'think');button.disabled=true;button.setAttribute('aria-busy','true');
  try {
    const result=corridor?await fetch('/api/charging-corridor',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(road),signal:controller.signal}):await fetch(`/api/charging?lon=${point.coordinates[0].toFixed(8)}&lat=${point.coordinates[1].toFixed(8)}&radiusKm=10`,{signal:controller.signal});
    const data=await result.json();if(generation!==chargingGeneration||controller.signal.aborted||key!==chargingContextKey||planningMode!=='precise'||corridor&&JSON.stringify(currentChargingRoad())!==JSON.stringify(road))return;
    if(!result.ok)throw plannerResponseError(result,data,'charging-response');
    if(corridor&&(data.searchMode!=='corridor'||data.scope!=='sampled-road-areas'||data.coverageComplete!==false||data.routeId!==road.routeId||!Array.isArray(data.stations)||data.stations.length>12))throw new Error('charging scope');
    releaseMilo(container);chargingData=data;renderCharging();updateChargingQuoteStations();scheduleChargingEvidenceExpiry();
  } catch(error) {if(!controller.signal.aborted&&generation===chargingGeneration){releaseMilo(container);container.textContent=t(error.code==='PLANNER_CAPACITY'?'planningBusy':error.code==='RATE_LIMITED'?'planningRateLimited':'chargingUnavailable');}}
  finally {if(chargingController===controller){chargingController=null;button.disabled=chargingSearchDisabled();button.setAttribute('aria-busy','false');}}
}
function refreshEnergyContext() {
  tripBudgetPresentation.cancel();tripInputPresentation.cancel();tripModelInputDirty=false;
  const refresh=()=>{tripFlow?.sync();livePlanner?.syncPreferences();livePlanner?.syncTollDeparture();renderSimpleCosts();fuelDetours?.sync();navigationJourney?.render();renderGuidedTripControls();guidedTripFlow?.refresh();tripSchedule?.clearAssessedJourney();tripSchedule?.render();restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();energyPlanner?.render();stayComparison?.sync();areaComparison?.sync();chargingComparison?.refresh();itineraryComparison?.sync();overnightAlternatives?.sync();overnightJourneys?.sync();tripInputReview?.render();tripSourcePreparation?.render();fuelJourneys?.sync();chargingJourneys?.syncSelection();evBackup?.render();evQuotes?.sync();};
  if(precisePlanner)return precisePlanner.withSnapshotBatch(refresh);
  refresh();
}
function refreshTripBudgetContext({present=true}={}) {
  // Revoke authority before returning to the browser. No road/context reads or
  // presentation callbacks belong in the typing task, even for edit then revert.
  energyPlanner?.clearAssessment();
  if(guidedTripFlow?.revokeContext())guidedTripState='changed';
  if(profileReviewReturn){if(profileReviewReturn.purpose==='fresh')guidedTripState='changed';profileReviewReturn=null;}
  stayComparison?.revokeContext();areaComparison?.revokeContext();itineraryComparison?.revokeContext();
  overnightAlternatives?.revokeContext();overnightJourneys?.revokeContext();tripInputReview?.revokeContext();
  tripSourcePreparation?.revokeContext();fuelJourneys?.revokeContext();evBackup?.revokeContext();evQuotes?.revokeContext();
  tripReadiness?.revokeContext();tripRecheck?.revokeContext();tripStopChange?.revokeContext();
  if(present){if(tripModelInputDirty){tripBudgetPresentation.cancel();tripInputPresentation.queue();}else tripBudgetPresentation.queue();}
}
function refreshTripModelInputContext(){
  refreshTripBudgetContext({present:false});tripBudgetPresentation.cancel();
  tripSchedule?.revokeContext();livePlanner?.revokeContext();fuelSearch?.revokeContext();fuelDetours?.revokeContext();
  restaurantSearch?.revokeContext();mealRoadSearch?.revokeContext();motorwaySearch?.revokeContext();
  chargingComparison?.revokeContext();chargingJourneys?.revokeContext();
  chargingGeneration++;chargingController?.abort();chargingController=null;chargingData=null;chargingDisplayResetPending=true;
  clearTimeout(chargingEvidenceTimer);clearTimeout(chargingRoadTimer);
  tripModelInputDirty=true;tripInputPresentation.queue();
}

function energyPlanningContext() {
  const request=formRequest();
  return {budgetInput:value('tripBudget'),departureDate:request.departureDate,schedule:tripSchedule.getSettings(),party:request.party,preferences:request.preferences,stops:tripStops.getStops()};
}
function editTripTiming() {
  tripFlow?.setStage('choose');
  const panel=revealTripTool('trip-schedule').querySelector('details');if(!panel)return;
  panel.open=true;panel.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  /** @type {HTMLInputElement|null} */(panel.querySelector('#schedule-time'))?.focus({preventScroll:true});
}
function tripReviewInput() {
  if(planningMode!=='precise'||!precisePlanner?.snapshot())return null;
  return {snapshot:precisePlanner.snapshot(),kind:value('vehicle'),stops:tripStops.getStops(),draft:energyPlanner.snapshotDraft(),context:energyPlanningContext()};
}
function tripSourceGuard(){return {nightRevision:overnightJourneys?.getAutomaticRevision(),fuel:fuelJourneys?.getReviewKey(),charging:chargingJourneys?.getReviewKey(),discovery:chargingGeneration,meals:mealRoadSearch?.getPreparationGuard()};}
function tripSourceEntryInput(){
  if(planningMode!=='precise'||tripSchedule.requiresMealPreferencesReview())return null;
  const current=currentItineraryPlan();if(!current)return null;
  const stay=livePlanner.getPreparationContext(),collector=value('vehicle')==='ev'?chargingJourneys:fuelJourneys;
  return {current:{snapshot:current.snapshot},areas:stay.areas,sourceBusy:stay.busy||Boolean(mealRoadSearch?.isBusy())||collector?.isBusy()||Boolean(chargingController)||Boolean(fuelSearch?.getPreparationState().busy)};
}
function rememberChargingVenueSources(data){
  const now=Date.now(),qualified=retainEvEnergyResults([],data,{now});
  if(!qualified.length||chargingData?.status!=='ready')return;
  chargingVenueIdentities=chargingVenueIdentities.filter(row=>row.expiry>now);
  if(chargingVenueIdentities.some(row=>row.sessionToken===data.sessionToken))return;
  const rows=[];
  for(const station of (chargingData.stations??[]).slice(0,200).filter(row=>row.id===data.stationId)){
    const venue=googleVenueDescriptor({namespace:'charging-irve',id:station.id,name:station.name,address:station.address,coordinates:station.coordinates}),sourceUrl=chargingStationSource(station),fetched=Date.parse(station.fetchedAt??chargingData.fetchedAt??'');
    const expiry=Math.min(qualified[0].expiry,fetched+600000,...['expiry','expiresAt','stationExpiresAt'].filter(field=>station[field]!==undefined).map(field=>typeof station[field]==='number'?station[field]:Date.parse(station[field])));
    if(!venue||!sourceUrl||JSON.stringify(venue.coordinates)!==JSON.stringify(data.sessionPoint.coordinates)||!Number.isSafeInteger(fetched)||fetched>now||!Number.isSafeInteger(expiry)||expiry<=now)return;
    rows.push(Object.freeze({id:venue.id,name:venue.name,address:venue.address,coordinates:Object.freeze(venue.coordinates),sourceUrl,fetchedAt:new Date(fetched).toISOString(),expiresAt:expiry}));
  }
  if(!rows.length)return;
  const record=Object.freeze({sessionToken:data.sessionToken,stationId:data.stationId,expiry:Math.min(...rows.map(row=>row.expiresAt)),rows:Object.freeze(rows)});
  chargingVenueIdentities=[...chargingVenueIdentities.filter(row=>row.expiry>now&&row.sessionToken!==record.sessionToken).slice(-23),record];
  while(chargingVenueIdentities.reduce((total,row)=>total+row.rows.length,0)>200)chargingVenueIdentities.shift();
}
function currentChargingVenueSources(current){
  const ready=chargingData?.status==='ready'?(chargingData.stations??[]).slice(0,200).map(station=>Object.fromEntries(['id','name','address','coordinates','fetchedAt','sourceUrl'].filter(field=>station[field]!==undefined).map(field=>[field,structuredClone(station[field])]))):[];
  const now=Date.now();chargingVenueIdentities=chargingVenueIdentities.filter(row=>row.expiry>now);
  const selected=(current?.snapshot?.stops??[]).flatMap(stop=>(current.energyDraft?.stops??[]).filter(row=>row.id===stop.id).flatMap(row=>(row.offers??[]).filter(offer=>offer.sourceMode==='ev-session'&&evEnergySourceMatches(offer.evSource,stop,'ev',{now})).map(offer=>offer.evSource)));
  return [...ready,...chargingVenueIdentities.filter(record=>selected.some(source=>source.sessionToken===record.sessionToken&&source.stationId===record.stationId&&record.rows.every(row=>JSON.stringify(row.coordinates)===JSON.stringify(source.point.coordinates)))).flatMap(record=>record.rows.map(row=>structuredClone(row)))];
}
function tripSourceInput(){
  if(planningMode!=='precise'||tripSchedule.requiresMealPreferencesReview())return null;
  const current=currentItineraryPlan();if(!current)return null;
  const stay=livePlanner.getPreparationContext(),collector=JSON.parse((value('vehicle')==='ev'?chargingJourneys:fuelJourneys)?.getReviewKey()??'{}');
  const retainedEnergy=Boolean(collector.selected?.length||collector.lost||current.energyDraft.stops.some(row=>row.offers?.some(offer=>['reported','ev-session'].includes(offer.sourceMode))));
  const mealState=mealRoadSearch?.getPreparationState(),mealInput={snapshot:current.snapshot,schedule:current.schedule,departureDate:current.settings.departureDate,mealPreferences:tripSchedule.getMealPreferences(),foodPreferences:current.settings.preferences.foodPreferences,meals:tripSchedule.getMeals(),radiusMeters:mealState?.radiusMeters??1000};
  return {current,...stay,mealInput,hotelRecords:itineraryComparison?.getHotelRecords()??[],chargingVenueSources:currentChargingVenueSources(current),fuelSearchState:fuelSearch?.getPreparationState(),sourceBusy:stay.busy||Boolean(mealState?.busy)||Boolean(collector.busy)||Boolean(chargingController)||Boolean(fuelSearch?.getPreparationState().busy),kind:vehicleConfirmed?value('vehicle'):null,fuelGrade:vehicleConfirmed?(fuelSearch?.getProfileDefaults().fuelGrade??null):null,chargingFilters:chargingFilters(),...(value('vehicle')==='ev'?{evOptions:evQuotes?.getVehicleOptions()??{vehicleId:'',vehicles:[]}}:{}),retainedEnergy,energyChoicesLost:Boolean(collector.lost),retainedRecords:overnightJourneys.getSourceRecords()};
}
function revealTripTool(id) {document.body.dataset.exploreStops='true';element('question-explore-stops').setAttribute('aria-expanded','true');tripFlow?.setStage('choose');tripInterface?.reveal(id);return element(id);}
function reviewMealPreferences(){
  showView('planner');setSheetExpanded(true);
  miloToast.hide();
  const target=revealTripTool('meal-agenda');for(const details of target.querySelectorAll('details'))details.open=true;
  document.body.dataset.journeyFocus='true';
  requestAnimationFrame(()=>{
    const notice=target.querySelector('[data-meal-review]:not([hidden])')??target;
    const action=/** @type {HTMLElement|null} */(notice===target?target.querySelector('[data-meal-config="minimumMinutes"]'):target.querySelector('[data-meal-review-confirm]'));
    const sheet=window.innerWidth>800?target.closest('.journey-sidebar'):element('trip-sheet');
    if(sheet instanceof HTMLElement){
      const handle=window.innerWidth>800?0:element('sheet-toggle').getBoundingClientRect().height;
      sheet.scrollTop+=notice.getBoundingClientRect().top-sheet.getBoundingClientRect().top-handle-12;
    }else notice.scrollIntoView({block:'center',behavior:'auto'});
    action?.focus({preventScroll:true});
  });
}
function reviewSourceInputs({vehicle=false}={}) {
  if(tripSchedule.requiresMealPreferencesReview()){reviewMealPreferences();return;}
  if(['routing','stops'].includes(guidedTripState)||livePlanner.getPreparationContext().busy)return;
  guidedTripFlow?.cancel();
  showView('planner');setSheetExpanded(true);
  if(!vehicle&&tripInterface?.getMode()==='easy'&&!energyPlanner.snapshotDraft().joint&&tripSchedule.getSettings().departureTime===null){editTripTiming();return;}
  if(tripInterface?.getMode()==='easy'){tripInputReview.open({purpose:'fresh'});return;}
  tripInterface?.reveal('trip-input-checks');tripInputReview.open();
}
function profileReviewTripContext(){
  return JSON.stringify({mode:planningMode,interface:tripInterface?.getMode(),view:currentView,road:precisePlanner?.snapshot(),labels:[value('locationOrigin'),value('locationDestination')],date:value('departureDate'),schedule:tripSchedule.getSettings()});
}
function profileReviewReturnContext(){
  return JSON.stringify([profileReviewTripContext(),formRequest(),energyPlanner.snapshotDraft(),tripSchedule.getMealPreferences(),tripExpenses.getExpenses()]);
}
function cancelProfileReviewReturn(state='idle'){
  if(!profileReviewReturn)return;
  const fresh=profileReviewReturn.purpose==='fresh';profileReviewReturn=null;
  if(fresh){guidedTripState=state;renderGuidedTripControls();}
}
function refreshProfileReviewReturn(){
  if(!profileReviewReturn)return;
  let current;try{current=profileReviewReturnContext();}catch{cancelProfileReviewReturn('inputs');return;}
  if(navigator.onLine===false||current!==profileReviewReturn.context||document.querySelector('dialog[open]')){cancelProfileReviewReturn('changed');return;}
  const road=precisePlanner.snapshot(),expiry=Math.min(Date.parse(road?.result?.quoteExpiresAt??''),Date.parse(road?.result?.fetchedAt??'')+900000);
  if(!road||road.historical||!Number.isFinite(expiry)||expiry<=Date.now()){cancelProfileReviewReturn('unavailable');return;}
  if(livePlanner.getPreparationContext().busy)return;
  const purpose=profileReviewReturn.purpose;cancelProfileReviewReturn();
  if(purpose==='fresh')reviewSourceInputs({vehicle:true});else tripInputReview.open();
}
function openTripReviewProfile({purpose}){
  cancelProfileReviewReturn();const original=profileReviewTripContext();
  travellerProfile.open({onApplied:()=>{
    if(navigator.onLine===false||profileReviewTripContext()!==original||['routing','stops'].includes(guidedTripState)||document.querySelector('dialog[open]'))return;
    let context;try{context=profileReviewReturnContext();}catch{return;}
    profileReviewReturn={purpose,context};
    if(purpose==='fresh'&&livePlanner.getPreparationContext().busy){guidedTripState='stops';renderGuidedTripControls();}
    refreshProfileReviewReturn();
  }});
}
function freshTripReviewState(){
  if(tripSchedule.requiresMealPreferencesReview())return {ready:false,reason:'meal-settings'};
  if(planningMode!=='precise'||tripInterface?.getMode()!=='easy'||currentView!=='planner'||navigator.onLine===false)return {ready:false,reason:'inputs'};
  let input;try{tripExpenses.getExpenses();input=tripSourceInput();}catch{return {ready:false,reason:'inputs'};}
  if(!input?.areas||!Number.isFinite(input.areas.expiry)||input.areas.expiry<=Date.now())return {ready:false,reason:'road'};
  return {ready:!input.sourceBusy,busy:Boolean(input.sourceBusy),reason:input.sourceBusy?'busy':'ready'};
}
function editTripReview(panel,path=null) {
  if(panel==='meal-settings'){reviewMealPreferences();return;}
  showView('planner');setSheetExpanded(true);
  if(panel==='timing'){
    editTripTiming();const match=/^stop\.(\d+)\.(breakMinutes|nextDepartureLocal)$/.exec(path??'');
    const fieldNode=match?element('trip-schedule').querySelector(`[data-schedule-${match[2]==='breakMinutes'?'break':'next'}="${match[1]}"]`):null;
    if(fieldNode){fieldNode.scrollIntoView({block:'center',behavior:'auto'});/** @type {HTMLElement} */(fieldNode).focus({preventScroll:true});}return;
  }
  if(panel==='trip'){tripQuestions?.close();tripFlow?.setStage('trip');const details=/** @type {HTMLDetailsElement} */(element('trip-preferences'));details.open=true;const fieldNode=control(path==='tripBudget'?'tripBudget':'departureDate');fieldNode.scrollIntoView({block:'center',behavior:'auto'});fieldNode.focus({preventScroll:true});return;}
  if(panel==='expenses'){const target=revealTripTool('trip-expenses');validateTripExpenses();target.scrollIntoView({block:'start',behavior:'auto'});/** @type {HTMLElement|null} */(target.querySelector('[aria-invalid="true"]')??target.querySelector('[data-trip-expenses-input]')??target.querySelector('[data-trip-expenses-enabled]'))?.focus({preventScroll:true});return;}
  if(panel==='fuel'||panel==='charging'){
    showView('breaks',panel);activateDiscoveryMap(panel);
    const target=element(panel==='fuel'?'fuel-journeys':'charging-journeys'),details=/** @type {HTMLDetailsElement|null} */(target.querySelector('details'));if(details)details.open=true;target.scrollIntoView({block:'start',behavior:'auto'});/** @type {HTMLElement|null} */(target.querySelector('button,input,select'))?.focus({preventScroll:true});return;
  }
  const target=revealTripTool(panel==='nights'||panel==='limit'?'overnight-journeys':panel==='road'?'live-planning':'energy-planning'),details=/** @type {HTMLDetailsElement|null} */(target.querySelector('details'));if(details)details.open=true;target.scrollIntoView({block:'start',behavior:'auto'});
  const fieldNode=path?[...target.querySelectorAll('[data-energy-path]')].find(node=>node.getAttribute('data-energy-path')===path):null;
  const windowPanel=/** @type {HTMLDetailsElement|null|undefined} */(fieldNode?.closest('[data-energy-window]'));if(windowPanel)windowPanel.open=true;
  const focusNode=/** @type {HTMLElement|null} */(fieldNode??target.querySelector('input,select,button'));focusNode?.scrollIntoView({block:'center',behavior:'auto'});focusNode?.focus({preventScroll:true});
}
function currentItineraryPlan() {
  if(planningMode!=='precise')return null;
  const snapshot=precisePlanner.snapshot();if(!snapshot)return null;
  const settings=formRequest(),schedule=tripSchedule.getSettings(),energyDraft=energyPlanner.snapshotDraft();
  // The explicit advanced switch keeps its strict energy validation. Ordinary
  // planning binds roads and stays without inventing a vehicle or range model.
  const basic=!energyDraft.joint,expenses=tripExpenses?.getExpenses();
  const journey=basic?{road:{quoteToken:snapshot.result.quoteToken,routeId:snapshot.selectedRouteId},context:{...(settings.preferences.totalBudgetCents!==null?{totalBudgetCents:settings.preferences.totalBudgetCents}:{}),departureDate:settings.departureDate,schedule:structuredClone(schedule),party:structuredClone(settings.party),stops:structuredClone(snapshot.stops)}}:energyPlanner.getJourneyRequest();
  return {...(basic?{mode:'roads-stays'}:{}),...(expenses===undefined?{}:{expenses}),journey,snapshot:{...snapshot,meals:tripSchedule.getMeals()},settings,schedule,sourceExpiry:snapshot.result.quoteExpiresAt,...(basic?{}:{fuelExpiry:energyPlanner.getFuelExpiry(),evExpiry:energyPlanner.getEvExpiry()}),energyDraft,staySelections:itineraryComparison?.getStaySelections()??{}};
}
function validateTripExpenses(){
  try{tripExpenses?.getExpenses();return true;}catch{
    const invalid=revealTripTool('trip-expenses').querySelector('[aria-invalid="true"]')??element('trip-expenses').querySelector('[data-trip-expenses-input]');
    showView('planner');setSheetExpanded(true);invalid?.scrollIntoView({block:'center',behavior:'auto'});/** @type {HTMLInputElement|null} */(invalid)?.focus({preventScroll:true});feedback(tripExpensesMessages[language==='fr'?'fr':'en'].invalid);return false;
  }
}
function initializePreciseExperience() {
  let stopReplacement=null;
  watchVisualFallbacks();
  tripExpenses=createTripExpenses({container:element('trip-expenses'),getLanguage:()=>language,onFeedback:feedback,onChange:()=>{tripReadiness?.render();itineraryComparison?.sync();overnightAlternatives?.sync();overnightJourneys?.sync();tripInputReview?.render();tripSourcePreparation?.render();fuelJourneys?.sync();chargingJourneys?.syncSelection();evBackup?.render();evQuotes?.sync();}});
  function applyItineraryOption(option){
    const next=option.snapshot?.stops??option.journey?.context?.stops;
    if(!Array.isArray(next))return false;
    // New stops may precede an intact reservation. Removing or reordering
    // its existing predecessors still changes the traveller's commitment.
    const currentStops=tripStops.getStops(),currentIds=new Set(currentStops.map(stop=>stop.id));
    const lockedStops=stops=>stops.flatMap((stop,index)=>stop.reservation==='confirmed'?[{stop,precedingIds:stops.slice(0,index).filter(row=>currentIds.has(row.id)).map(row=>row.id)}]:[]);
    const fixed=lockedStops(currentStops),nextFixed=lockedStops(next);
    if(JSON.stringify(fixed)!==JSON.stringify(nextFixed)&&!confirm(t('stopConfirmReset')))return false;
    const assessed=option.appliedJourney?tripSchedule.prepareAssessedJourney(option):null;
    if(option.appliedJourney&&!assessed){toast(t('energyCheckSource'),'warning');return false;}
    setPlanningMode('precise',false);fillForm(option.settings);tripStops.setStops(next);tripSchedule.setSettings(option.schedule);tripSchedule.setMeals(option.snapshot?.meals);
    stopsFingerprint=tripStopsFingerprint(tripStops.getStops());precisePlanner.refreshStops();precisePlanner.restore(option.snapshot,{fromFreshMemory:true});energyPlanner.restoreDraft(option.energyDraft);departureEnergy?.sync();tripExpenses.setExpenses(option.expenses);if(assessed)tripSchedule.installPreparedJourney(assessed);tripSchedule.render();itineraryComparison?.sync();overnightAlternatives?.sync();overnightJourneys?.sync();tripInputReview?.render();tripSourcePreparation?.render();fuelJourneys?.sync();chargingJourneys?.syncSelection();evBackup?.render();
    showView('planner');if(tripInterface?.getMode()==='easy')tripFlow?.setStage('ready');setSheetExpanded(true);precisePlanner.fit();return true;
  }
  tripStops=createTripStops({container:element('trip-stops'),t,getLanguage:()=>language,getParty:()=>formRequest().party,getDepartureDate:()=>formRequest().departureDate,getDailyHours:()=>Number(formRequest().preferences.maxDailyDrivingHours),getContinuousMinutes:()=>Number(formRequest().preferences.maxContinuousDrivingMinutes),onShowOnMap:showPlannedStopOnMap,onPrepareBreak:(stop,next,meal)=>{if(meal!==undefined)tripSchedule.prepareMealBreak(stop,next,meal);return true;},onFeedback:feedback,onChange:stops=>{
    const next=tripStopsFingerprint(stops),changed=next!==stopsFingerprint;stopsFingerprint=next;
    precisePlanner?.refreshStops({invalidateRoad:changed});fuelSearch?.refreshContext();fuelDetours?.sync();restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();refreshChargingContext();
    tripSchedule?.render();energyPlanner?.setSnapshot(planningMode==='precise'?precisePlanner?.snapshot():null);if(changed)feedback(t('stopRouteChanged'));
  }});
  tripSchedule=createTripSchedule({container:element('trip-schedule'),mealContainer:element('meal-agenda'),getFoodPreferences:()=>formRequest().preferences.foodPreferences,onShowMealStop:showPlannedStopOnMap,onFindRestaurants:findRestaurantsAtStop,onFindMealRoad:findMealArea,onFindMealCorridor:id=>findMealArea(id,{corridor:true}),onMealPreferencesChange:()=>mealRoadSearch?.sync(),onBrowseFood:()=>document.querySelector('[data-category="food"]')?.dispatchEvent(new MouseEvent('click',{bubbles:true})),onEditTiming:editTripTiming,t,getLanguage:()=>language,getStops:()=>tripStops.getStops(),getDepartureDate:()=>value('departureDate'),getActivitySeconds:()=>declaredJourneyActivity(energyPlanner?.snapshotDraft(),tripStops.getStops()),onDepartureDate:date=>{control('departureDate').value=date;},onDraftInput:refreshTripModelInputContext,onChange:refreshEnergyContext,onAssessmentChange:()=>{tripTimeline?.render();navigationJourney?.render();}});
  energyPlanner=createEnergyPlanner({container:element('energy-planning'),t,getLanguage:()=>language,getKind:()=>value('vehicle'),getStops:()=>tripStops.getStops(),getPlanningContext:energyPlanningContext,onDraftInput:refreshTripModelInputContext,onEditTiming:editTripTiming,onFeedback:feedback,onContextChange:()=>{tripSchedule?.clearAssessedJourney();tripSchedule?.render();mealRoadSearch?.sync();motorwaySearch?.sync();itineraryComparison?.sync();overnightAlternatives?.sync();overnightJourneys?.sync();tripInputReview?.render();tripSourcePreparation?.render();fuelJourneys?.sync();chargingJourneys?.syncSelection();evBackup?.render();evQuotes?.sync();}});
  livePlanner=createLivePlanner({getTollDepartureAt:simpleTollDeparture,onCostChange:renderSimpleCosts,container:element('live-planning'),t,getLanguage:()=>language,getPreferences:formRequest,getVehicleKind:()=>value('vehicle'),onFeedback:feedback,onNavigateStop:point=>{
    const snapshot=precisePlanner.snapshot();if(!snapshot)return;
    try{openNavigationHandoffs(buildNavigationHandoffs({origin:snapshot.origin,destination:point}));}catch{toast(t('locationMissing'),'warning');}
  },onPreparationChange:()=>{tripSourcePreparation?.render();guidedTripFlow?.refresh();renderGuidedTripControls();refreshProfileReviewReturn();},onStayAreas:areas=>{overnightJourneys?.setStayAreas(areas);tripSourcePreparation?.render();refreshProfileReviewReturn();},onHotelGuestsChange:()=>overnightJourneys?.clearGuestQuotes(),onHotelQuotes:(data,query)=>{itineraryComparison?.setHotelQuotes(data,query);overnightAlternatives?.setHotelQuotes(data,query);overnightJourneys?.setHotelQuotes(data,query);},onAddStay:candidate=>tripStops.addStay(candidate),onCompareStay:candidate=>{tripInterface?.reveal('real-stays');stayComparison?.prepareStay(candidate);showView('planner');setSheetExpanded(true);element('stay-comparison').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}});
  evQuotes=createEvQuotes({container:element('ev-quotes'),t,getLanguage:()=>language,getArrivalInput:()=>{try{return currentItineraryPlan();}catch{return null;}},onData:data=>{rememberChargingVenueSources(data);energyPlanner.setEvResult(data);chargingJourneys?.setEvResult(data);},onBusy:value=>chargingJourneys?.setBusy(value)});evQuotes.render();
  precisePlanner=createPrecisePlanner({t,onRouteRecovery:showRouteRecovery,onDiscoverySelected:openDiscoveryCard,onStopSelected:openPlannedStopCard,getLanguage:()=>language,getPreferences:()=>formRequest().preferences,getStops:()=>tripStops.getStops(),onFeedback:feedback,onPointConfirmed:()=>setMiloState(document.querySelector('#input-milo'),'confirm'),
    onBusy:(busy,destination)=>{
      if(planningMode!=='precise')return;
      /** @type {HTMLButtonElement} */(form.querySelector('button[type="submit"]')).disabled=busy||precisePlanner?.isRateLimited()===true;
      if(busy){element('search-title').textContent=`${t('routeSearching')} · ${destination}`;element('search-description').textContent=t('routeSearchNote');if(!searchDialog.open)searchDialog.showModal();setMiloState(/** @type {HTMLImageElement} */(searchDialog.querySelector('img')),'think');}
      else{searchDialog.close();resetMilo(/** @type {HTMLImageElement} */(searchDialog.querySelector('img')));}
    },onDrivingFollowChanged:value=>driving?.followChanged(value),onChange:snapshot=>{tripFlow?.sync();renderSimpleCosts();if(!snapshot)delete document.body.dataset.journeyFocus;driving?.syncSnapshot(snapshot);document.body.dataset.routeReady=String(Boolean(snapshot));renderNavigation(snapshot);tripStops.setRouteSnapshot(snapshot);tripSchedule.setSnapshot(snapshot);energyPlanner.setSnapshot(planningMode==='precise'?snapshot:null);livePlanner.setSnapshot(planningMode==='precise'?snapshot:null);/** @type {HTMLButtonElement} */(element('save-road')).disabled=!snapshot;hydrateMilo(element('road-details'));if(!snapshot)clearCharging();fuelSearch?.refreshContext();fuelDetours?.sync();restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();stayComparison?.sync();areaComparison?.sync();chargingComparison?.refresh();itineraryComparison?.sync();overnightAlternatives?.sync();overnightJourneys?.sync();tripInputReview?.render();tripSourcePreparation?.render();fuelJourneys?.sync();chargingJourneys?.syncSelection();evBackup?.render();refreshChargingContext();},
    onReady:kind=>{if(kind==='route'){tripFlow?.sync({newRoad:true});setSheetExpanded(true);/** @type {HTMLDetailsElement} */(element('trip-preferences')).open=false;if(!tripSchedule.requiresMealPreferencesReview()&&tripInterface?.getMode()!=='easy')toast(t('routeReady'),'success');tripAlert({title:t('routeReadyAlert'),body:t('routeReadyBody'),kind:'success'});}else setMiloState(/** @type {HTMLImageElement} */(element('road-details').querySelector('img')),'hop');}
  });
  fuelDetours=createFuelDetourPlanner({container:element('fuel-detours'),getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getKind:()=>value('vehicle'),getEnergyDraft:()=>energyPlanner.snapshotDraft(),onFeedback:toast,onAddBreak:(candidate,options)=>{const added=tripStops.addBreak(candidate,options);if(added){showView('planner');element('trip-stops').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return added;}});
  chargingComparison=createChargingComparison({container:element('charging-comparison'),getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getStations:()=>({...chargingData,...chargingFilters()}),onFeedback:toast,onAddStop:(candidate,options)=>{const added=tripStops.addBreak(candidate,options);if(added){showView('planner');setSheetExpanded(true);toast(t('chargingStopAdded'),'success');element('trip-stops').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return added;}});
  areaComparison=createAreaComparison({container:element('area-comparison'),getLanguage:()=>language,getSnapshot:()=>{const snapshot=planningMode==='precise'?precisePlanner.snapshot():null;return snapshot?{...snapshot,planningContext:formRequest()}:null;},onFeedback:toast,onAddBreak:(candidate,options)=>{const added=tripStops.addBreak(candidate,options);if(added){showView('planner');setSheetExpanded(true);element('trip-stops').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return added;}});
  motorwaySearch=createMotorwayAreasSearch({container:element('motorway-discovery'),getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getContinuousMinutes:()=>Number(value('continuousMinutes')),getFoodPreferences:()=>formRequest().preferences.foodPreferences,onReviewInvalidated:()=>googleVenueDetails?.sync(),onChoose:prepareRestaurantBreak});
  tripTimeline=createTripTimeline({container:element('trip-timeline'),getLanguage:()=>language,getInput:tripTimelineInput,onRecheck:()=>{cancelProfileReviewReturn();guidedTripFlow?.cancel();tripRecheck?.open();},onShowMap:showPlannedStopOnMap,onDetails:openPlannedStopCard,onEditTiming:editTripTiming,onFocusJourney:()=>{document.body.dataset.journeyFocus='true';showView('planner');element('trip-timeline').scrollIntoView({block:'start',behavior:'auto'});},onEditTrip:()=>{delete document.body.dataset.journeyFocus;showView('planner');if(tripInterface?.getMode()==='easy')tripFlow?.setStage('trip');element('location-origin').focus({preventScroll:true});},onChangeStop:id=>{precisePlanner.focusStop(id);tripStops.selectStop(id);tripStopChange?.open(id);},canUndo:()=>tripStopChange?.canUndo()??false,onUndo:()=>tripStopChange?.undoLast()});tripTimeline.render();
  tripStopChange=createTripStopChange({dialog:element('trip-stop-change-dialog'),getLanguage:()=>language,getState:()=>{if(planningMode!=='precise')return null;const snapshot=precisePlanner.snapshot();if(!snapshot)return null;return {snapshot,settings:formRequest(),schedule:tripSchedule.getSettings(),meals:tripSchedule.getMeals(),energyDraft:energyPlanner.snapshotDraft(),expenses:tripExpenses.getExpenses()};},onApply:state=>{const applied=applyItineraryOption({...state,snapshot:{...state.snapshot,meals:state.meals}});if(applied){document.body.dataset.journeyFocus='true';tripTimeline.render();element('trip-timeline').scrollIntoView({block:'start',behavior:'auto'});}return applied;},onDetails:openPlannedStopCard,onFeedback:toast,onUndoChange:()=>tripTimeline.render(),onReturnFocus:id=>{precisePlanner.focusStop(id);tripStops.selectStop(id);tripTimeline.selectStop(id);const action=[...element('trip-timeline').querySelectorAll('[data-timeline-change]')].find(button=>button.getAttribute('data-timeline-id')===id);action?.scrollIntoView({block:'center',behavior:'auto'});/** @type {HTMLElement|null} */(action)?.focus({preventScroll:true});}});
  tripRecheck=createTripRecheck({dialog:element('trip-recheck-dialog'),getLanguage:()=>language,getState:()=>{if(planningMode!=='precise')return null;const snapshot=precisePlanner.snapshot();if(!snapshot)return null;return {snapshot,settings:formRequest(),schedule:tripSchedule.getSettings(),meals:tripSchedule.getMeals(),energyDraft:energyPlanner.snapshotDraft(),expenses:tripExpenses.getExpenses()};},onApply:state=>{const selected=tripTimeline.getSelectedStop();const applied=applyItineraryOption({...state,snapshot:{...state.snapshot,meals:state.meals}});if(applied){document.body.dataset.journeyFocus='true';tripTimeline.render();if(selected){precisePlanner.focusStop(selected);tripStops.selectStop(selected);tripTimeline.selectStop(selected);}}return applied;},onFeedback:toast,onReturnFocus:()=>{const action=element('trip-timeline').querySelector('[data-timeline-recheck]');action?.scrollIntoView({block:'center',behavior:'auto'});/** @type {HTMLElement|null} */(action)?.focus({preventScroll:true});}});
  restaurantSearch=createRestaurantSearch({container:element('restaurant-search'),getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getFoodPreferences:()=>formRequest().preferences.foodPreferences,onShowMap:showDiscoveryOnMap,onDiscoveries:items=>{updateDiscoveryMap('food',items);if(items.length)activateDiscoveryMap('food');},onChoose:prepareRestaurantBreak});restaurantSearch.sync();
  mealRoadSearch=createMealRoadSearch({onPreparationChange:()=>tripSourcePreparation?.render(),container:element('meal-road-search'),getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getSchedule:()=>tripSchedule.getSettings(),getDepartureDate:()=>value('departureDate'),getMealPreferences:()=>tripSchedule.requiresMealPreferencesReview()?null:tripSchedule.getMealPreferences(),getFoodPreferences:()=>formRequest().preferences.foodPreferences,onShowMap:showDiscoveryOnMap,onDiscoveries:items=>{updateDiscoveryMap('meal-food',items);if(items.length)activateDiscoveryMap('meal-food');},onChoose:prepareRestaurantBreak});mealRoadSearch.sync();
  stayComparison=createStayComparison({container:element('stay-comparison'),getLanguage:()=>language,getSnapshot:()=>{const snapshot=planningMode==='precise'?precisePlanner.snapshot():null;return snapshot?{...snapshot,planningContext:formRequest()}:null;},onFeedback:toast,onAddStay:(candidate,options)=>{const added=tripStops.addStay(candidate,options);if(added){showView('planner');setSheetExpanded(true);element('trip-stops').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return added;}});
  itineraryComparison=createItineraryComparison({container:element('itinerary-comparison'),getLanguage:()=>language,isVisible:()=>planningMode==='precise'&&Boolean(precisePlanner.snapshot()),canApplyPlan:()=>planningMode==='precise'&&Boolean(precisePlanner.snapshot()),getCurrentPlan:currentItineraryPlan,onFeedback:toast,onApplyPlan:applyItineraryOption});
  overnightAlternatives=createOvernightAlternatives({container:element('overnight-alternatives'),getLanguage:()=>language,getCurrentPlan:currentItineraryPlan,getExistingPlans:()=>itineraryComparison.getPlans(),onFeedback:toast,onPreparedPlans:plans=>{
    tripInterface?.reveal('itinerary-comparison');const retained=itineraryComparison.retainPreparedPlans(plans);if(!retained)return false;
    showView('planner');setSheetExpanded(true);element('itinerary-comparison').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return true;
  }});
  overnightJourneys=createOvernightJourneys({container:element('overnight-journeys'),getLanguage:()=>language,getCurrentPlan:currentItineraryPlan,getExistingPlans:()=>itineraryComparison.getPlans(),getFuelSelection:()=>fuelJourneys?.getSelection()??null,getFuelPool:()=>fuelJourneys?.getAutomaticSelection()??{status:'unavailable',reason:'need'},getChargingPool:()=>chargingJourneys?.getAutomaticSelection()??{status:'unavailable',reason:'need'},prepareCombined:prepareJointTripJourneys,prepareAutomatic:assessAutomaticTripJourneys,onApplyPlan:applyItineraryOption,onEditProfile:()=>tripInputReview?.open(),onFeedback:toast,onPreparedPlans:plans=>{
    tripInterface?.reveal('itinerary-comparison');const retained=itineraryComparison.retainPreparedPlans(plans);if(!retained)return false;
    showView('planner');setSheetExpanded(true);element('itinerary-comparison').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return true;
  }});
  fuelJourneys=createFuelJourneys({container:element('fuel-journeys'),getLanguage:()=>language,getCurrentPlan:currentItineraryPlan,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getKind:()=>value('vehicle'),getExistingPlans:()=>itineraryComparison.getPlans(),getHotelOptions:()=>itineraryComparison.getHotelOptions(),onSelectionChange:()=>overnightJourneys?.sync(),onFeedback:toast,onEditProfile:()=>{
    showView('planner');setSheetExpanded(true);const panel=revealTripTool('energy-planning'),details=/** @type {HTMLDetailsElement|null} */(panel.querySelector('[data-energy-panel]'));if(details)details.open=true;
    const joint=/** @type {HTMLInputElement|null} */(panel.querySelector('[data-energy-path="joint"]'));(joint&&!joint.checked?joint:panel.querySelector('[data-energy-path="capacity"]'))?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});/** @type {HTMLElement|null} */(joint&&!joint.checked?joint:panel.querySelector('[data-energy-path="capacity"]'))?.focus({preventScroll:true});
  },onPreparedPlans:plans=>{
    tripInterface?.reveal('itinerary-comparison');const retained=itineraryComparison.retainPreparedPlans(plans);if(!retained)return false;
    showView('planner');setSheetExpanded(true);element('itinerary-comparison').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});return true;
  }});
  chargingJourneys=createChargingJourneys({container:element('charging-journeys'),getLanguage:()=>language,getCurrent:currentItineraryPlan,onChange:()=>{overnightJourneys?.sync();evBackup?.render();}});chargingJourneys.render();
  const backupContainer=document.createElement('section');backupContainer.id='ev-backup';element('charging-journeys').after(backupContainer);
  const backupNotice=document.createElement('p');backupNotice.id='ev-backup-applied-note';backupNotice.className='field-note';backupNotice.hidden=true;backupNotice.setAttribute('role','status');element('trip-stops').after(backupNotice);
  evBackup=createEvBackupUi({container:backupContainer,noticeContainer:backupNotice,getKind:()=>value('vehicle'),getCurrent:currentItineraryPlan,getSelection:()=>chargingJourneys.getAutomaticSelection(),getHotelOptions:()=>itineraryComparison.getHotelOptions(),getLanguage:()=>language,route:async(body,{signal})=>readPlannerResponse(await fetch('/api/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal})),request:async(path,body,{signal})=>readPlannerResponse(await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal})),onApply:(plan,result,plans,options)=>itineraryComparison.applyAssessedPreparedPlan(plan,result,plans,options)});
  tripInputReview=createTripInputReview({container:element('trip-input-checks'),dialog:/** @type {HTMLDialogElement} */(element('trip-input-review-dialog')),getLanguage:()=>language,getInput:tripReviewInput,getGuard:()=>({presentation:[planningMode,tripInterface?.getMode(),currentView],preparation:livePlanner.getPreparationContext(),automatic:overnightJourneys?.getAutomaticState(),revision:overnightJourneys?.getAutomaticRevision(),fuel:fuelJourneys?.getAutomaticSelection(),charging:chargingJourneys?.getAutomaticSelection(),fuelKey:fuelJourneys?.getReviewKey(),chargingKey:chargingJourneys?.getReviewKey()}),getAutomaticState:()=>{try{tripExpenses?.getExpenses();}catch{return {ready:false,reason:'expenses'};}return overnightJourneys?.getAutomaticState()??{ready:false,reason:'road'};},onSave:(prepared,original)=>{
    if(JSON.stringify(tripReviewInput())!==JSON.stringify(original)||navigator.onLine===false)return false;
    // Both detached declarations were validated before either controller changes.
    energyPlanner.restoreDraft(prepared.draft);tripSchedule.setSettings(prepared.schedule);refreshEnergyContext();return true;
  },getFreshState:freshTripReviewState,onFreshContinue:()=>{if(freshTripReviewState().ready)tripSourcePreparation.open();},onFindOptions:()=>{showView('planner');setSheetExpanded(true);const target=revealTripTool('overnight-journeys'),details=/** @type {HTMLDetailsElement|null} */(target.querySelector('details'));if(details)details.open=true;target.scrollIntoView({block:'start',behavior:'auto'});void overnightJourneys.findAutomatic();},onEdit:editTripReview,onProfile:openTripReviewProfile});

  tripSourcePreparation=createTripSourcePreparation({deferInputPresentation:true,withSnapshotBatch:run=>precisePlanner.withSnapshotBatch(run),container:element('trip-source-preparation'),dialog:/** @type {HTMLDialogElement} */(element('trip-source-dialog')),getLanguage:()=>language,getInput:tripSourceInput,getEntryInput:tripSourceEntryInput,getGuard:tripSourceGuard,getBlockedReview:()=>planningMode==='precise'&&precisePlanner.snapshot()&&tripSchedule.requiresMealPreferencesReview()?'meal-settings':null,beginOperation:async(body,{signal})=>(await import('./planning-operation-request.mjs')).beginPlanningOperation(body,{signal,protocolVersion:body.binding.originalStops?2:1}),loadEvModels:async({signal})=>{const response=await fetch('/api/ev/vehicles',{signal});return readPlannerResponse(response);},request:async(path,body,{signal})=>{const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});return readPlannerResponse(response,'source');},onPrepared:(prepared,original)=>{
    const inputsCurrent=()=>navigator.onLine!==false&&JSON.stringify(tripSourceInput())===JSON.stringify(original)&&prepared.expiry>Date.now();
    if(!inputsCurrent())return false;
    const acceptStays=prepared.stays?livePlanner.prepareStaySourceAcceptance(prepared.stays,prepared.guests):null;
    const discovery=prepared.energy?.results,hasDiscovery=discovery&&['ready','partial','stale-cache','no-data'].includes(discovery.status)&&Array.isArray(discovery.stations);
    const acceptFuel=original.kind!=='ev'&&hasDiscovery?fuelSearch.prepareResultAcceptance(discovery):null;
    const acceptMeals=prepared.meals?.observations.length?mealRoadSearch.prepareSourceAcceptance(prepared.meals):null;
    if(prepared.meals?.observations.length&&!acceptMeals||prepared.stays&&!acceptStays||original.kind!=='ev'&&hasDiscovery&&!acceptFuel)return false;
    // Preflight every consumer before the first synchronous publication.
    if(!inputsCurrent())return false;
    acceptStays?.();acceptFuel?.();acceptMeals?.();
    if(original.kind==='ev'&&hasDiscovery){clearCharging();/** @type {HTMLSelectElement} */(element('charging-location')).value='corridor';chargingQueryLabel=t('chargingAlongRoad');chargingData=structuredClone(discovery);renderCharging();updateChargingQuoteStations();scheduleChargingEvidenceExpiry();}

    return true;
  },onVenueDetails:(venue,trigger,options)=>{void googleVenueDetails?.open(venue,trigger,options);},onGenerate:async(prepared,input,{signal,isCurrent,onProgress,request,onStage,startup,startedAt})=>{
    stopReplacement?.dispose();stopReplacement=null;
    const guard=()=>{if(signal.aborted)throw new TypeError('cancelled');if(!isCurrent())throw new TypeError('changed');};
    guard();
    const joint=input.current.mode===undefined&&input.current.energyDraft?.joint===true;
    /** @type {(input:any,prepared:any,dependencies:any)=>Promise<any>} */
    const compose=joint?prepareEasyJointDrafts:prepared.nightDepartures?.length?(await import('./easy-hotel-drafts.mjs')).prepareEasyHotelDrafts:prepareEasyTripDrafts;
    guard();
    if(typeof request!=='function')throw new TypeError('planning-operation');
    const dispatch=async(path,body,options,fallback='source',stage='route')=>{guard();onStage?.(stage);const result=await request(path,body,{signal:options?.signal??signal,fallback});guard();return result;};
    const energyReviews=new Map();
    const drafts=await compose({current:input.current,mealInput:input.mealInput,areas:input.areas,hotelRecords:input.hotelRecords},prepared,{signal,isCurrent,onProgress,onReviewBranch:(planId,proof)=>{guard();energyReviews.set(planId,proof);},
      searchCorridor:(body,options)=>dispatch('/api/meal-corridor/search',body,options,'source','meals'),
      searchBatch:(body,options)=>dispatch('/api/meal-corridor/batch',body,options,'source','meals'),
      admitBranches:(body,options)=>dispatch('/api/meal-corridor/admit',body,options,'source','meals'),
      evArrival:(body,options)=>dispatch('/api/ev/arrival-preview',body,options,'ev-incomplete','energy'),
      sessionEstimates:(body,options)=>dispatch('/api/ev/session-estimates',body,options,'ev-incomplete','energy'),
      planFuelPurchases:(body,options)=>dispatch('/api/fuel-purchase-plan',body,options,'fuel-incomplete','energy'),
      route:(body,options)=>dispatch('/api/route',body,options)
    });
    const assessmentGuard=()=>{guard();if(!Number.isSafeInteger(drafts.expiry)||drafts.expiry<=Date.now())throw new TypeError('expired');};
    assessmentGuard();const groups=joint?easyJointComparisonGroups(drafts):[drafts.plans],assessments=[];
    for(const plans of groups){
      assessmentGuard();const body=itineraryComparisonRequest(plans,{online:navigator.onLine!==false});
      assessments.push(await dispatch('/api/itinerary-comparison',body,{signal},'source','comparison'));assessmentGuard();
    }
    const bound=joint?bindEasyJointAssessments(assessments,drafts):bindEasyTripAssessment(assessments[0],drafts);guard();
    const bundle={...drafts,...bound};
    if(startup?.binding?.originalStops){const {createEasyStopReplacement}=await import('./easy-stop-replacement.mjs');guard();stopReplacement=createEasyStopReplacement({input,prepared,bundle,startup,startedAt,energyReviews},{beginOperation:async(body,options)=>(await import('./planning-operation-request.mjs')).beginPlanningOperation(body,options),beginChoice:async(body,options)=>(await import('./planning-operation-request.mjs')).beginPlanningChoice(body,options),publishChoice:async(body,options)=>(await import('./planning-operation-request.mjs')).publishPlanningChoice(body,options)});await stopReplacement.register(request);guard();}
    return bundle;
  },hotelReplacementChoices:(planId,stopId)=>stopReplacement?.choices(planId,stopId)??null,onCheckHotelReplacement:(choice,options)=>stopReplacement.check(choice,options),onUseHotelReplacement:(token,options)=>stopReplacement.use(token,options),onCancelHotelReplacement:()=>stopReplacement?.cancel(),onClearDrafts:()=>{stopReplacement?.dispose();stopReplacement=null;},onApplyDraft:(plan,assessment,plans,options)=>{const applied=assessment?itineraryComparison.applyAssessedPreparedPlan(plan,assessment,plans,options):itineraryComparison.applyPreparedPlan(plan);if(applied===true)tripReadiness?.markReviewed();return applied;},onReview:(panel,options=/** @type {{path?:string,vehicle?:boolean}} */({}))=>{if(panel==='timing')editTripReview('timing',options.path??null);else if(panel==='inputs')reviewSourceInputs({vehicle:options.vehicle===true});else if(panel==='meal-settings')reviewMealPreferences();else if(panel==='meal-plans'){showView('planner');setSheetExpanded(true);const target=revealTripTool('meal-agenda'),panel=/** @type {HTMLDetailsElement|null} */(target.querySelector('[data-meal-panel]'));if(panel)panel.open=true;target.scrollIntoView({block:'start',behavior:'auto'});const action=/** @type {HTMLElement|null} */(target.querySelector('[data-meal-edit-stop]'));action?.focus({preventScroll:true});}else if(panel==='meals'){showView('planner');setSheetExpanded(true);const target=revealTripTool('meal-road-search'),panel=/** @type {HTMLDetailsElement|null} */(target.querySelector('[data-meal-road-panel]'));if(panel)panel.open=true;const visible=target.hidden?element('meal-agenda'):target;visible.scrollIntoView({block:'start',behavior:'auto'});const action=/** @type {HTMLElement|null} */(visible.querySelector('button:not([disabled])'));action?.focus({preventScroll:true});}else if(panel==='fuel-discovery'){showView('breaks');activateDiscoveryMap('fuel');element('fuel-options').scrollIntoView({block:'start',behavior:'auto'});}else if(panel==='charging'){showView('breaks');activateDiscoveryMap('charging');element('charging-options').scrollIntoView({block:'start',behavior:'auto'});}else editTripReview(panel);}});

  element('service-options').addEventListener('click',event=>{
    const button=event.target instanceof Element?event.target.closest('[data-plan-area],[data-plan-meal-area]'):null;
    if(!(button instanceof HTMLButtonElement)||planningMode!=='precise')return;
    const area=places?.motorwayAreas.find(area=>area.id===(button.dataset.planArea??button.dataset.planMealArea));if(!area)return;
    const contact=getReservationContact(area),sourceUrl=safeLink(contact?.source.url??area.sources.find(url=>url.includes('vinci-autoroutes.com')||url.includes('autogrill.fr')||url.includes('aires-autoroute-areas.com'))??area.sources[0]);
    const mealIndex=button.dataset.planMeal,meal=mealIndex!==undefined&&/^\d+$/.test(mealIndex)?area.foodOutlets[Number(mealIndex)]:null;
    if(mealIndex!==undefined&&!meal)return;
    areaComparison.prepareBreak({name:area.name,address:area.address??null,query:area.address??`${area.name}, ${area.motorway}, ${area.locality??'France'}`,listedDirection:area.direction,phone:meal?null:contact?.href?.slice(4)??null,sourceUrl,...(meal?{mealIntent:{outlet:meal,areaName:area.name,listedDirection:area.direction,sourceUrl}}:{})});
    showView('breaks');setSheetExpanded(true);
    const target=element('area-comparison').querySelector('[data-stay-query]'),sheet=window.innerWidth>800?element('area-comparison').closest('.journey-sidebar'):element('trip-sheet');
    if(target instanceof HTMLElement&&sheet instanceof HTMLElement){target.focus({preventScroll:true});sheet.scrollTo({top:Math.max(0,sheet.scrollTop+target.getBoundingClientRect().top-sheet.getBoundingClientRect().top-100),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
  });
  element('contact-options').addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('[data-compare-property]'):null;if(!(button instanceof HTMLButtonElement))return;const place=places?.overnightProperties.find(place=>place.id===button.dataset.compareProperty);if(!place)return;const contact=getReservationContact(place);tripInterface?.reveal('real-stays');stayComparison.prepareStay({name:place.name,address:place.address,phone:contact?.href?.slice(4)??null,sourceUrl:safeLink(place.sources[0])});showView('planner');setSheetExpanded(true);element('stay-comparison').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
  fuelSearch=createFuelSearch({container:element('fuel-options'),controls:element('fuel-controls'),button:element('refresh-fuel'),onResults:items=>updateDiscoveryMap('fuel',items),onData:data=>{fuelDetours.setFuelResult(data);energyPlanner.setFuelResult(data);fuelJourneys.setFuelResult(data);},onSearch:()=>activateDiscoveryMap('fuel'),onCompareStation:id=>fuelDetours.chooseStation(id),onShowMap:showDiscoveryOnMap,t,getLanguage:()=>language,getContext:()=>({origin:precisePlanner.getPoint('origin'),destination:precisePlanner.getPoint('destination'),stops:tripStops.getStops(),vehicle:value('vehicle'),sample:planningMode==='sample',snapshot:planningMode==='precise'?precisePlanner.snapshot():null}),onAddBreak:candidate=>{const added=tripStops.addBreak(candidate);if(added){showView('planner');element('trip-stops').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}return added;},onFeedback:toast});
  document.querySelectorAll('button[data-planning-mode]').forEach(button=>button.addEventListener('click',()=>setPlanningMode(/** @type {HTMLElement} */(button).dataset.planningMode)));
  element('save-road').addEventListener('click',()=>{if(tripSchedule.requiresMealPreferencesReview()){reviewMealPreferences();return;}if(!validateTripExpenses())return;if(!validateTripBudget()){/** @type {HTMLDetailsElement} */(element('trip-preferences')).open=true;control('tripBudget').focus();return;}const snapshot=precisePlanner.snapshot();if(!snapshot)return;/** @type {HTMLInputElement} */(element('trip-name')).value=`${snapshot.origin.label} → ${snapshot.destination.label}`.slice(0,70);saveDialog.showModal();});
  element('road-saved-options').addEventListener('click',async event=>{
    const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement))return;
    if(button.id==='road-history-retry'){renderSaved();const target=element('road-saved-options').querySelector('[data-open-road]')??document.getElementById('road-history-retry')??element('clear-trips');if(target instanceof HTMLElement)target.focus();return;}
    if(button.dataset.deleteRoad&&confirm(t('confirmDelete'))){if(deleteRoadDraft(button.dataset.deleteRoad)){if(navigationRoadId===button.dataset.deleteRoad)navigationRoadId=null;renderSaved();toast(t('deleted'));}else{renderSaved();toast(t('storageUnavailable'),'error');}}
    if(button.dataset.openRoad){try{const draft=readRoadDrafts().find(item=>item.id===button.dataset.openRoad);if(!draft)return;navigationRoadId=null;navigationJourney?.reset();setPlanningMode('precise');energyPlanner.reset();fillForm(draft.preferences);departureEnergy?.sync();tripStops.setStops(draft.snapshot.stops??[]);tripSchedule.restoreMealPreferences(draft.snapshot.mealPreferences);tripSchedule.setSettings(draft.snapshot.schedule);tripSchedule.setMeals(draft.snapshot.meals);tripExpenses.setExpenses(draft.snapshot.expenses);stopsFingerprint=tripStopsFingerprint(tripStops.getStops());precisePlanner.refreshStops();precisePlanner.restore(draft.snapshot);navigationJourney?.restore(draft.snapshot.navigationProgress);navigationRoadId=draft.id;showView('planner');const status=navigator.onLine?await precisePlanner.plan({preferredId:draft.snapshot.selectedRouteId}):'failed';if(status!=='success'&&planningMode==='precise'&&precisePlanner.snapshot())feedback(t('routeRecheckFailed'));}catch{feedback(t('savedRoadInvalid'));showView('planner');}}
  });
  element('find-charging').addEventListener('click',()=>{void loadCharging();});element('charging-location').addEventListener('change',()=>{clearCharging();refreshChargingContext();});
  for(const id of ['charging-connector','charging-power'])element(id).addEventListener('change',()=>{if(chargingController&&chargingIsCorridor())clearCharging();renderCharging();updateChargingQuoteStations();});
  element('charging-options').addEventListener('click',event=>{const button=event.target instanceof Element?event.target.closest('button'):null;if(!(button instanceof HTMLButtonElement))return;if(button.dataset.discoveryShow){showDiscoveryOnMap(button.dataset.discoveryShow);return;}if(button.hasAttribute('data-charging-cancel')){clearCharging();return;}if(button.dataset.chargingCompare!==undefined){const station=filteredChargingStations()[Number(button.dataset.chargingCompare)];if(station){setSheetExpanded(true);chargingComparison?.selectStation(station,{requireInsertion:chargingData?.searchMode==='corridor'});}return;}if(button.dataset.chargingAdd!==undefined){const station=filteredChargingStations()[Number(button.dataset.chargingAdd)];if(planningMode!=='precise'||chargingData?.searchMode==='corridor'||!station||!canAddChargingStop(station,tripStops.getStops(),chargingFilters()))return;const added=tripStops.addBreak({point:chargingStationPoint(station),sourceUrl:chargingStationSource(station)});if(added){showView('planner');toast(t('chargingStopAdded'),'success');element('trip-stops').scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}}});
  const contextInputValues=new WeakMap();
  form.addEventListener('reset',()=>queueMicrotask(updateRange));
  form.addEventListener('input',event=>{
    const field=event.target;if(!(field instanceof HTMLInputElement||field instanceof HTMLSelectElement))return;
    if(['adults','children','rooms','vehicle','dailyHours','nightBudget'].includes(field.name))updateRange();
    if(['dailyHours','continuousMinutes','adults','children','rooms','departureDate','vehicle','tripBudget','nightBudget','food','requireEv','amenity'].includes(field.name)){
      if(field.name==='tripBudget'){validateTripBudget();refreshTripBudgetContext();}
      else refreshTripModelInputContext();
      contextInputValues.set(field,field.value);
    }
  });
  form.addEventListener('change',event=>{
    const field=event.target,handled=field instanceof HTMLInputElement||field instanceof HTMLSelectElement?contextInputValues.get(field)===field.value:false;
    if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement)contextInputValues.delete(field);
    if(field instanceof HTMLInputElement&&field.name==='tripBudget'){validateTripBudget();if(!handled)refreshTripBudgetContext();if(tripModelInputDirty)tripInputPresentation.expedite();else tripBudgetPresentation.expedite();return;}
    updateRange();if(!handled)refreshTripModelInputContext();tripInputPresentation.expedite();
  });
  element('motion-toggle').addEventListener('click',()=>{motionPaused=!motionPaused;document.documentElement.dataset.motionPaused=String(motionPaused);setMiloPaused(motionPaused);element('motion-toggle').setAttribute('aria-pressed',String(motionPaused));updateModeLabels();});
  hydrateIcons();hydrateMilo();translate();playMiloWelcome();
  setInterval(()=>{if(!document.hidden){if(chargingData)ageChargingReports();fuelSearch?.ageMarkers();}},30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){ageChargingReports();fuelSearch?.ageMarkers();}});
  fetch('/data/visuals.json').then(result=>{if(!result.ok)throw new Error('visuals');return result.json();}).then(data=>{visuals=data;renderPlaces();renderServices();}).catch(()=>{});
}

form.addEventListener('submit',event => {
  event.preventDefault();
  if(!validateTripBudget()){/** @type {HTMLDetailsElement} */(element('trip-preferences')).open=true;control('tripBudget').focus();return;}
  const request = formRequest();
  if (planningMode === 'precise') { showView('planner');if(tripInterface?.getMode()==='easy'){cancelProfileReviewReturn();void startQuestionRoad();}else{guidedTripFlow?.cancel();void precisePlanner.plan({recoverAtForm:true});}return; }
  if (request.party.rooms > request.party.adults) { feedback(t('roomsTooMany')); control('rooms').focus(); return; }
  if (request.selectedStays.some(stay => stay.booked) && response && (request.departureDate !== response.request.departureDate || request.routeId !== response.request.routeId || JSON.stringify(request.party) !== JSON.stringify(response.request.party))) { feedback(t('bookingChanged')); return; }
  void search(request);
});
element('reset-form').addEventListener('click',() => {
  if(planningMode === 'precise'){if(tripStops.getStops().some(stop=>stop.reservation==='confirmed')&&!confirm(t('stopConfirmReset')))return;questionPlanning++;tripQuestions?.close();completedProfileInvitation=null;dismissedProfileInvitation=null;vehicleConfirmed=false;clearTripSession();navigationRoadId=null;navigationJourney?.reset();tripStops.setStops([],{notify:true});tripSchedule.reset();tripExpenses?.reset();energyPlanner.reset();departureEnergy?.sync();itineraryComparison?.reset();overnightAlternatives?.reset();overnightJourneys?.reset();fuelJourneys?.reset();chargingJourneys?.syncSelection();evBackup?.render();precisePlanner.reset();feedback('');return;}
  if (response?.request.selectedStays.some(stay => stay.booked)) { feedback(t('bookingChanged')); return; }
  form.reset();tripExpenses?.reset();validateTripBudget(); control('departureDate').value = defaultDate(); response = null; updateRange(); void search();
});
element('language-switch').addEventListener('click',() => { miloToast.hide();language = language === 'en' ? 'fr' : 'en'; translate(); });
document.querySelectorAll('button[data-view]').forEach(button => button.addEventListener('click',() => showView(/** @type {HTMLElement} */ (button).dataset.view)));
form.addEventListener('input',()=>resetMilo(document.querySelector('#input-milo')));
element('cancel-search').addEventListener('click',() => { guidedTripFlow?.cancel();searchController?.abort();precisePlanner?.cancel(); searchDialog.close(); resetMilo(/** @type {HTMLImageElement} */(searchDialog.querySelector('img'))); toast(t('cancelled')); });
searchDialog.addEventListener('cancel',() => { guidedTripFlow?.cancel();searchController?.abort();precisePlanner?.cancel();resetMilo(/** @type {HTMLImageElement} */(searchDialog.querySelector('img'))); });
element('plan-options').addEventListener('click',event => {
  const button = event.target instanceof Element ? event.target.closest('button[data-plan]') : null;
  if (!(button instanceof HTMLButtonElement)) return;
  selectedPlanId = button.dataset.plan;
  renderResults();
});
element('plan-detail').addEventListener('click',event => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!(button instanceof HTMLButtonElement) || !response) return;
  if (button.dataset.toggleStays) {
    const panel = element(`alternatives-${button.dataset.toggleStays}`); panel.hidden = !panel.hidden; button.setAttribute('aria-expanded',String(!panel.hidden));
  }
  if (button.dataset.stay) {
    const day = Number(button.dataset.day);
    const request = structuredClone(response.request);
    fillForm(request);
    request.selectedStays = chosenPlan().days.filter(item => item.overnight).map(item => ({day:item.day,stayId:item.day === day ? button.dataset.stay : item.overnight.id,booked:item.overnight.booked,bookingDate:item.overnight.date,bookingRooms:response.request.party.rooms,bookingGuests:response.request.party.adults + response.request.party.children}));
    void search(request);
  }
});
element('plan-detail').addEventListener('change',event => {
  if (!(event.target instanceof HTMLInputElement) || !event.target.dataset.bookedDay || !response) return;
  const input = event.target;
  const day = Number(input.dataset.bookedDay);
  const request = structuredClone(response.request);
  fillForm(request);
  request.selectedStays = chosenPlan().days.filter(item => item.overnight).map(item => ({day:item.day,stayId:item.overnight.id,booked:item.day === day ? input.checked : item.overnight.booked,bookingDate:item.overnight.date,bookingRooms:response.request.party.rooms,bookingGuests:response.request.party.adults + response.request.party.children}));
  void search(request);
});
element('fixed-stays').addEventListener('click',event => {
  const button = event.target instanceof Element ? event.target.closest('button[data-unfix-day]') : null;
  if (!(button instanceof HTMLButtonElement) || !response) return;
  const request = structuredClone(response.request);
  request.selectedStays = request.selectedStays.filter(stay => stay.day !== Number(button.dataset.unfixDay));
  fillForm(request);
  void search(request);
});
element('save-trip').addEventListener('click',() => { /** @type {HTMLInputElement} */ (element('trip-name')).value = `${response?.route.origin ?? 'Paris'} → ${response?.route.destination ?? ''}`; saveDialog.showModal(); });
function resetSaveFailure(){element('save-status').hidden=true;element('trip-name').removeAttribute('aria-describedby');}
function showSaveFailure(){element('save-status').hidden=false;element('trip-name').setAttribute('aria-describedby','save-status');}
saveDialog.addEventListener('close',resetSaveFailure);
element('cancel-save').addEventListener('click',() => saveDialog.close());
element('save-form').addEventListener('submit',event => {
  event.preventDefault();
  const name = /** @type {HTMLInputElement} */ (element('trip-name')).value.trim(); if (!name) return;
  resetSaveFailure();
  if(planningMode === 'precise'){if(!validateTripExpenses()){saveDialog.close();return;}const snapshot=precisePlanner.snapshot(),expenses=tripExpenses.getExpenses(),savedSnapshot=snapshot?{...snapshot,schedule:tripSchedule.getSettings(),meals:tripSchedule.getMeals(),mealPreferences:tripSchedule.getMealPreferences()}:null;if(savedSnapshot){savedSnapshot.navigationProgress=navigationJourney?.getProgress();delete savedSnapshot.expenses;if(expenses!==undefined)savedSnapshot.expenses=expenses;}if(snapshot && saveRoadDraft({name,snapshot:savedSnapshot,preferences:formRequest()})){navigationRoadId=readRoadDrafts()[0]?.id??null;saveDialog.close();toast(t('saved'),'success');tripAlert({title:t('savedTripAlert'),body:t('savedTripBody'),kind:'success'});renderSaved();}else showSaveFailure();return;}
  if (!response || !chosenPlan()) return;
  const record = {id:crypto.randomUUID(),name,request:response.request,response,selectedPlanId,savedAt:new Date().toISOString()};
  if (saveSampleDraft(record)) { saveDialog.close(); toast(t('saved'),'success'); renderSaved(); }else showSaveFailure();
});
element('saved-options').addEventListener('click',event => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!(button instanceof HTMLButtonElement)) return;
  if(button.id==='sample-history-retry'){renderSaved();/** @type {HTMLElement|null} */(element('saved-options').querySelector('[data-open-trip]')??document.getElementById('sample-history-retry')??element('clear-trips'))?.focus();return;}
  if (button.dataset.deleteTrip && confirm(t('confirmDelete'))) { const deleted=deleteSampleDraft(button.dataset.deleteTrip);renderSaved();toast(t(deleted?'deleted':'storageUnavailable'),deleted?'info':'error'); }
  if (button.dataset.openTrip) {
    const trip = readSampleDrafts().drafts.find(item => item.id === button.dataset.openTrip);
    if (trip) void openSavedTrip(trip).catch(()=>feedback(t('planFailed')));
  }
});
element('clear-trips').addEventListener('click',() => {
  if(!confirm(t('confirmClear')))return;
  const sampleCleared=clearSampleDrafts(),roadsCleared=clearRoadDrafts();
  if(roadsCleared)navigationRoadId=null;
  renderSaved();toast(t(sampleCleared&&roadsCleared?'cleared':'clearTripsFailed'),sampleCleared&&roadsCleared?'info':'error');
});
window.addEventListener('offline',() => { feedback(t('offline')); });
window.addEventListener('online',() => { feedback(''); });
window.addEventListener('beforeinstallprompt',event => { event.preventDefault();installEvent = event;element('install-app').hidden = false; });
element('install-app').addEventListener('click',async() => { if (installEvent) { await installEvent.prompt();installEvent = null;element('install-app').hidden = true; } else toast(t('installManual')); });
element('app-update-ready').addEventListener('click',()=>toast(t('appUpdateHint')));
if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/sw.js').then(registration=>{
    observeAppUpdates(registration,{onChange:({pending})=>{
      element('app-update-ready').hidden=!pending;
      if(pending)document.body.dataset.appUpdate='ready';else delete document.body.dataset.appUpdate;
    }});
  }).catch(()=>{});
}
control('departureDate').value = defaultDate();
/** @type {HTMLInputElement} */ (control('departureDate')).min = new Date().toLocaleDateString('en-CA');
updateRange(); renderSaved();
void loadPlaces();
initializePreciseExperience();
tripInterface=createTripInterface({container:element('trip-interface'),root:document.body,getLanguage:()=>language,onChange:()=>{cancelProfileReviewReturn('changed');guidedTripFlow?.cancel();updateModeLabels();tripFlow?.render();}});
tripFlow=createTripFlow({container:element('trip-flow-steps'),summary:element('trip-flow-summary'),actions:element('trip-flow-actions'),getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,getCompleted:()=>navigationJourney?.isComplete()??false,onStage:()=>{delete document.body.dataset.journeyFocus;setSheetExpanded(true);element('trip-sheet').scrollTop=0;requestAnimationFrame(()=>precisePlanner.fit());},onMap:()=>{setSheetExpanded(false);precisePlanner.fit();}});tripFlow.sync();
createSingleSurface({notifications:element('notifications-panel'),notificationToggle:element('notifications-toggle')});
departureEnergy=createDepartureEnergyPrompt({container:element('departure-energy-prompt'),getKind:()=>value('vehicle'),getLanguage:()=>language,getEnergyDraft:()=>energyPlanner.snapshotDraft(),onApply:patch=>{energyPlanner.restoreDraft({...energyPlanner.snapshotDraft(),...patch});refreshEnergyContext();},onDraftInput:()=>{energyPlanner.clearStartingEnergy();refreshTripModelInputContext();},onChange:()=>{energyPlanner.restoreDraft({...energyPlanner.snapshotDraft(),initial:''});refreshEnergyContext();}});
personalStopManager=createPersonalStops({container:element('personal-stop-manager'),getLanguage:()=>language,onChange:()=>{renderSaved();motorwaySearch?.render();}});
guidedTripFlow=createGuidedTripFlow({getContext:()=>{
  if(planningMode!=='precise'||tripInterface.getMode()!=='easy'||currentView!=='planner'||navigator.onLine===false)return null;
  return {settings:formRequest(),origin:precisePlanner.getPoint('origin'),destination:precisePlanner.getPoint('destination'),labels:[value('locationOrigin'),value('locationDestination')],stops:tripStops.getStops(),schedule:tripSchedule.getSettings(),energy:energyPlanner.snapshotDraft(),expenses:tripExpenses.getExpenses()};
},getSources:()=>{try{const input=tripSourceInput();if(input)return input;}catch{}return livePlanner.getPreparationContext().busy?{sourceBusy:true}:null;},planRoad:()=>precisePlanner.plan(),onContinue:()=>{
  if(tripSchedule.requiresMealPreferencesReview()){reviewMealPreferences();return false;}
  if(/** @type {HTMLDialogElement} */(element('trip-input-review-dialog')).open)return false;
  if(tripSchedule.getSettings().departureTime===null){element('guided-trip-time').focus({preventScroll:true});return false;}
  if(!tripSourceInput())return false;
  tripSourcePreparation.open();return /** @type {HTMLDialogElement} */(element('trip-source-dialog')).open;
},onState:state=>{guidedTripState=state;renderGuidedTripControls();if(state==='inputs'){if(tripSchedule.requiresMealPreferencesReview()){reviewMealPreferences();return;}if(!validateTripExpenses())return;if(tripSchedule.getSettings().departureTime===null){tripFlow?.setStage('trip');element('guided-trip-time').focus({preventScroll:true});}else if(energyPlanner.snapshotDraft().joint)reviewSourceInputs();}}});
element('guided-trip-date').addEventListener('click',()=>editTripReview('trip','departureDate'));
element('guided-trip-vehicle').addEventListener('click',()=>reviewSourceInputs({vehicle:true}));
for(const id of ['guided-trip-time','guided-trip-zone'])element(id).addEventListener('change',()=>{
  const departureTime=/** @type {HTMLInputElement} */(element('guided-trip-time')).value||null;
  const timeZone=/** @type {HTMLSelectElement} */(element('guided-trip-zone')).value;
  tripSchedule.setDraftSettings({...tripSchedule.getSettings(),departureTime,timeZone});
});
element('guided-trip-cancel').addEventListener('click',()=>{cancelProfileReviewReturn();guidedTripFlow.cancel();precisePlanner.cancel();});
for(const event of ['input','change'])document.addEventListener(event,eventObject=>{if(eventObject.target instanceof Element&&eventObject.target.id==='vehicle'){if(event==='change')vehicleConfirmed=true;departureEnergy?.render();}if(event==='input'){if(eventObject.target instanceof Element&&eventObject.target.hasAttribute('data-recheck-reviewed'))return;if(guidedTripFlow?.revokeContext())guidedTripState='changed';if(profileReviewReturn){if(profileReviewReturn.purpose==='fresh')guidedTripState='changed';profileReviewReturn=null;}tripRecheck?.revokeContext();}else{guidedTripFlow?.refresh();refreshProfileReviewReturn();tripRecheck?.sync();}});
for(const event of ['offline','pagehide'])window.addEventListener(event,()=>{cancelProfileReviewReturn();guidedTripFlow?.cancel();});
updateModeLabels();
googleVenueDetails=createGoogleVenueDetails({dialog:/** @type {HTMLDialogElement} */(element('google-venue-dialog')),getLanguage:()=>language});
document.addEventListener('click',event=>{
 const button=event.target instanceof Element?event.target.closest('[data-google-venue]'):null;
 if(event.defaultPrevented||!(button instanceof HTMLButtonElement)||!button.isConnected||button.disabled)return;
 try{
  const venue=JSON.parse(button.getAttribute('data-google-venue'));
  const isCurrent=button.closest('#motorway-discovery')?()=>motorwaySearch?.acceptsGoogleVenue(venue)===true:undefined;
  if(isCurrent&&!isCurrent())return;
  void googleVenueDetails.open(venue,button,isCurrent?{isCurrent}:{});
 }catch{toast(t('notRated'));}
});
for(const id of ['traveller-profile-button','saved-profile-button'])element(id).addEventListener('click',()=>cancelProfileReviewReturn());
travellerProfile=createTravellerProfile({buttons:[element('traveller-profile-button'),element('saved-profile-button')],dialog:/** @type {HTMLDialogElement} */(element('traveller-profile-dialog')),getLanguage:()=>language,isVehicleConfirmed:()=>vehicleConfirmed,getDraftContext:()=>JSON.stringify([precisePlanner.getPoint('origin'),precisePlanner.getPoint('destination'),value('departureDate')]),getCurrent:()=>{
  const request=formRequest(),draft=energyPlanner.snapshotDraft(),energy=Object.fromEntries(['capacity','reserve','consumption','minimum','timeValue','maxExtra'].map(key=>[key,draft[key]]));
  const restMinutes=raw=>raw.trim()===''?null:/^\d{1,4}$/.test(raw.trim())?Number(raw):NaN;
  const profile=normalizeTravellerProfile({version:1,name:'Profile',party:request.party,vehicle:{kind:request.vehicle.kind,energy:{},...(request.vehicle.kind==='ev'?{charging:chargingFilters()}:fuelSearch.getProfileDefaults())},preferences:request.preferences,mealPreferences:tripSchedule.getMealPreferences(),driverRest:{minimumBreakMinutes:restMinutes(draft.minimumBreak),minimumOvernightRestMinutes:restMinutes(draft.minimumOvernight)}});
  profile.vehicle.energy=energy;return profile;
},onApply:profile=>{
  // Reuse only declarations. Addresses, dates, stops and reservations stay trip-specific.
  vehicleConfirmed=true;const request=formRequest();fillForm({...request,party:profile.party,vehicle:{kind:profile.vehicle.kind},preferences:profile.preferences});
  energyPlanner.applyProfile(profile.vehicle.energy??{},profile.driverRest);departureEnergy?.sync();
  if(profile.mealPreferences!==undefined)tripSchedule.setMealPreferences(profile.mealPreferences);
  fuelSearch.applyProfileDefaults(profile.vehicle);
  if(profile.vehicle.charging!==undefined){
    /** @type {HTMLSelectElement} */(element('charging-connector')).value=profile.vehicle.charging.connector;
    /** @type {HTMLSelectElement} */(element('charging-power')).value=String(profile.vehicle.charging.minPowerKw);
    clearCharging();
  }
  showView('planner');updateRange();precisePlanner.render();tripStops.render();tripSchedule.render();refreshEnergyContext();livePlanner.render();fuelSearch.refreshContext();fuelDetours.sync();refreshChargingContext();renderPlaces();renderServices();return true;
},onEditOptions:()=>{
  showView('planner');tripQuestions?.close();tripFlow?.setStage('trip');const panel=/** @type {HTMLDetailsElement} */(element('trip-preferences'));panel.open=true;panel.scrollIntoView({block:'center',behavior:'auto'});control('vehicle').focus({preventScroll:true});
},onFeedback:message=>toast(message)});
initializeMobileExperience();
initializeTripQuestions();
createMobileFieldFocus();
if(matchMedia('(max-width:800px)').matches)setSheetExpanded(document.body.dataset.routeReady==='true');

function setSheetExpanded(expanded) {
  element('trip-sheet').classList.toggle('sheet-collapsed',!expanded);
  element('sheet-toggle').setAttribute('aria-expanded',String(expanded));
  element('sheet-toggle').setAttribute('aria-label',t(expanded?'collapsePanel':'expandPanel'));
  if(planningMode==='precise')requestAnimationFrame(()=>precisePlanner?.fit());
}
/** Shared chosen-trip presentation context; no discovery or mutation. */
function tripTimelineInput() {
  if(planningMode!=='precise'||!precisePlanner||!tripStops||!tripSchedule||!energyPlanner)return null;
  return {snapshot:precisePlanner.snapshot(),origin:precisePlanner.getPoint('origin'),destination:precisePlanner.getPoint('destination'),stops:tripStops.getStops(),schedule:tripSchedule.getSettings(),assessment:tripSchedule.getTimelineAssessment(),meals:tripSchedule.getMeals(),energyDraft:energyPlanner.snapshotDraft(),vehicleKind:value('vehicle'),departureDate:value('departureDate'),online:navigator.onLine!==false};
}
function simpleTollDeparture(){
  const settings=tripSchedule?.getSettings(),resolved=resolveScheduleLocal(`${value('departureDate')}T${settings?.departureTime??''}`,settings?.timeZone);
  return resolved.status==='ready'?new Date(resolved.instant).toISOString():null;
}
function renderSimpleCosts(){
  const box=document.getElementById('trip-cost-summary');if(!box||!livePlanner)return;
  const current=livePlanner.getCostSummary();box.hidden=!precisePlanner?.snapshot();box.innerHTML=tollCostSummaryMarkup(current.tolls,{language,compact:true})+`<button type="button" class="secondary-button" data-check-simple-costs ${current.busy?'disabled':''}>${icon('wallet')}${language==='fr'?'Vérifier les péages':'Check toll prices'}</button>`;
}
document.addEventListener('click',event=>{
  if(event.target instanceof Element&&event.target.closest('[data-simple-choice-back]')){showView('planner');tripFlow?.setStage('choose');setSheetExpanded(true);return;}
  if(!(event.target instanceof Element)||!event.target.closest('[data-check-simple-costs]'))return;
  const departureAt=simpleTollDeparture();
  if(!departureAt){const box=element('trip-cost-summary');let note=box.querySelector('[data-simple-toll-timing]');if(!note){note=document.createElement('p');note.setAttribute('data-simple-toll-timing','');note.setAttribute('role','status');box.append(note);}note.textContent=language==='fr'?'Choisissez une heure de départ valide dans Trajet pour vérifier les péages.':'Choose a valid departure time in Trip to check toll prices.';return;}
  void livePlanner?.estimateTolls({departureAt});
});
function renderNavigation(snapshot) {
  tripReadiness??=createTripReadiness({container:element('trip-readiness'),getLanguage:()=>language,getInput:()=>{if(planningMode!=='precise')return null;let expenses,expensesInvalid=false;try{expenses=tripExpenses?.getExpenses();}catch{expensesInvalid=true;}return {...tripTimelineInput(),party:formRequest().party,preferences:formRequest().preferences,expenses,expensesInvalid};},onFixExpenses:()=>{validateTripExpenses();},onDetails:openPlannedStopCard});tripReadiness.render();
  /** @type {HTMLElement} */(document.querySelector('[data-i18n="precisionText"]')).hidden=Boolean(snapshot);
  navigationJourney??=createNavigationJourney({container:element('navigation-actions'),dialog:/** @type {HTMLDialogElement} */(element('navigation-dialog')),linksContainer:element('navigation-links'),getTimelineInput:()=>{tripReadiness?.render();return tripTimelineInput();},onDetails:id=>{const dialog=/** @type {HTMLDialogElement} */(element('navigation-dialog'));if(dialog.open&&dialog.dataset.navigationJourney==='true'){dialog.dataset.navigationJourney='false';dialog.close();}openPlannedStopCard(id);},getLanguage:()=>language,getInput:()=>planningMode==='precise'?{snapshot:precisePlanner?.snapshot(),departureDate:value('departureDate')}:null,onTripChanged:()=>{navigationRoadId=null;},onFullRoute:selected=>openNavigationHandoffs(selected,true),onShowStop:showPlannedStopOnMap,onFeedback:toast,onProgress:progress=>{const snapshot=precisePlanner.snapshot(),current=projectNavigationJourney(snapshot,value('departureDate'),progress);completedProfileInvitation=current.complete&&current.itineraryKey!==dismissedProfileInvitation?current.itineraryKey:null;renderCompletedProfileInvitation();tripFlow?.render();persistTripSession();return navigationRoadId?updateRoadDraftProgress(navigationRoadId,progress,snapshot,value('departureDate')):null;},onCopy:text=>{void mobile.copy(text);},onShare:(selected,text)=>{void mobile.share({title:'Miloroute',text,url:selected.google[0].url,copyText:selected.google.length===1?selected.google[0].url:text});}});
  navigationJourney.render();
}
function openNavigationHandoffs(selected,previewAvailable=false) {
  element('navigation-dialog').dataset.navigationJourney='false';
  element('navigation-links').innerHTML=selected.google.map((part,index)=>`<a class="navigation-provider navigation-recommended" href="${escapeHtml(part.url)}" target="_blank" rel="noopener noreferrer">${icon('route')}<span><strong>Google Maps${selected.google.length>1?' · '+escapeHtml(t('navigationPart'))+' '+(index+1):''}</strong><small>${escapeHtml(part.origin.label)} → ${escapeHtml(part.destination.label)}</small></span>${icon('external')}</a>`).join('')+selected.legs.map((leg,index)=>`<div class="navigation-leg"><p>${selected.legs.length>1?escapeHtml(t('navigationLeg'))+' '+(index+1)+' · ':''}${escapeHtml(leg.destination.label)}</p><div class="navigation-button-row"><a class="secondary-button" href="${escapeHtml(leg.wazeUrl)}" target="_blank" rel="noopener noreferrer">${icon('car')}Waze</a><a class="secondary-button" href="${escapeHtml(leg.appleUrl)}" target="_blank" rel="noopener noreferrer">${icon('compass')}Apple Maps</a></div>${leg.organicUrl?`<a class="secondary-button navigation-organic" href="${escapeHtml(leg.organicAppUrl)}" data-organic-universal="${escapeHtml(leg.organicUrl)}">${icon('leaf')}Organic Maps${icon('external')}</a>`:`<p class="field-note">${escapeHtml(t('organicPointMissing'))}</p>`}</div>`).join('')+`<p class="field-note organic-note">${escapeHtml(t('organicHandoffNote'))} <a href="https://omaps.app/get?api" target="_blank" rel="noopener noreferrer">${escapeHtml(t('organicGetApp'))}</a></p>`;
  element('navigation-links').querySelectorAll('[data-organic-universal]').forEach(link=>link.addEventListener('click',event=>{
    const bridge=/** @type {any} */(window).MilorouteNative;
    if(!bridge?.supports?.includes('external')||typeof bridge.openExternal!=='function')return;
    event.preventDefault();
    const unavailable=()=>{if(!link.isConnected)return;let note=link.nextElementSibling;if(!note?.classList.contains('organic-feedback')){note=document.createElement('p');note.className='field-note organic-feedback';note.setAttribute('role','alert');link.insertAdjacentElement('afterend',note);}note.textContent=t('organicAppMissing');note.scrollIntoView({block:'nearest'});};
    try{void Promise.resolve(bridge.openExternal({url:link.getAttribute('data-organic-universal')})).then(result=>{if(result?.opened!==true)unavailable();},unavailable);}catch{unavailable();}
  }));
  if(previewAvailable){const current=precisePlanner.snapshot(),stamp=Date.parse(current?.result?.fetchedAt??''),hasGuidance=current?.result?.routes?.find(route=>route.id===current.selectedRouteId)?.guidance?.status==='ready',ready=hasGuidance&&Number.isFinite(stamp)&&Date.now()-stamp<=900000&&stamp<=Date.now()+2000;element('navigation-links').insertAdjacentHTML('beforeend',`<details class="navigation-preview"><summary>${escapeHtml(t('navigationPreviewTitle'))}</summary><section class="drive-launch"><div class="drive-launch-actions"><button type="button" class="secondary-button" data-driving-preview ${ready?'':'disabled'}>${icon('route')}${escapeHtml(t('drivePreview'))}</button></div>${ready?'':`<p>${escapeHtml(t(hasGuidance?'driveOld':'driveMissing'))}</p>`}<p>${escapeHtml(t('driveReplayNote'))}</p></section></details>`);element('navigation-links').querySelector('[data-driving-preview]').addEventListener('click',()=>{if(driving.start({simulated:true}))/** @type {HTMLDialogElement} */(element('navigation-dialog')).close();});}
  /** @type {HTMLDialogElement} */(element('navigation-dialog')).showModal();mobile?.vibrate();
}
function renderAlerts(items) {
  const unread=items.filter(item=>!item.read).length;
  element('notification-count').hidden=!unread;element('notification-count').textContent=String(unread);
  element('notification-items').innerHTML=items.length?items.map(item=>`<article class="notification-item ${item.read?'read':''}"><span>${icon(item.kind==='success'?'check':item.kind==='warning'?'info':'bell')}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.body)}</p><small>${escapeHtml(timestampLabel(item.createdAt))}</small></div></article>`).join(''):`<div class="view-empty">${icon('check')}<p>${escapeHtml(t('noAlerts'))}</p></div>`;
  element('notification-items').insertAdjacentHTML('beforeend',`<p class="field-note">${escapeHtml(t('alertsLocalOnly'))}</p>`);
}
function initializeMobileExperience() {
  mobile=createMobileController({t,reverseGeocode:async(coordinates,{signal})=>{
    const result=await fetch(`/api/reverse?lon=${coordinates[0].toFixed(8)}&lat=${coordinates[1].toFixed(8)}`,{signal});
    if(!result.ok)return null;const data=await result.json();const address=data.status==='ready'?data.candidates?.[0]:null;return address?{...address,label:`${t('currentLocation')} · ${t('nearPlace')} ${address.label}`.slice(0,240)}:null;
  },onLocation:(target,point)=>{if(target==='map')precisePlanner.focusUserLocation(point,point.accuracyMeters);else{precisePlanner.setPoint(target,point);precisePlanner.setUserLocation(point,point.accuracyMeters);}mobile.vibrate();},onFeedback:toast,onNotifications:renderAlerts,onBusy:busy=>{
    for(const id of ['use-location','map-locate']){/** @type {HTMLButtonElement} */(element(id)).disabled=busy;element(id).setAttribute('aria-busy',String(busy));}
  },onReminderBusy:busy=>{breakReminder?.setBusy(busy);for(const id of ['native-reminder','native-clear-reminder']){/** @type {HTMLButtonElement} */(element(id)).disabled=busy;element(id).setAttribute('aria-busy',String(busy));}}});
  breakReminder=createBreakReminder({dialog:/** @type {HTMLDialogElement} */(element('break-reminder-dialog')),getLanguage:()=>language,canSchedule:()=>mobile.canScheduleReminder(),schedule:payload=>mobile.scheduleLocalNotification(payload)});
  driving=createDrivingController({container:element('driving-ui'),t,getLanguage:()=>language,getSnapshot:()=>planningMode==='precise'?precisePlanner.snapshot():null,onMapState:value=>precisePlanner.setDrivingState(value),onMapRoute:(route,context)=>precisePlanner.setDrivingRoute(route,context),onMapFocus:()=>precisePlanner.focusDriving(),onFeedback:toast});
  renderAlerts(mobile.listNotifications());
  for(const id of ['use-location','map-locate'])element(id).addEventListener('click',()=>{void mobile.locate(id==='map-locate'?'map':'origin');});
  // A typed address, new pin or swap supersedes a pending device location.
  for(const id of ['location-origin','location-destination'])element(id).addEventListener('input',()=>mobile.cancelLocation());
  document.querySelectorAll('[data-pick-point]').forEach(button=>button.addEventListener('click',()=>mobile.cancelLocation()));
  document.addEventListener('click',event=>{if(event.target instanceof Element&&event.target.closest('.location-match'))mobile.cancelLocation();});
  element('swap-locations').addEventListener('click',()=>{mobile.cancelLocation();precisePlanner.swap();mobile.vibrate();});
  element('reset-form').addEventListener('click',()=>mobile.cancelLocation());
  element('sheet-toggle').addEventListener('click',()=>{setSheetExpanded(element('sheet-toggle').getAttribute('aria-expanded')!=='true');});
  const refreshReminderActions=()=>{element('native-reminder').hidden=!mobile.canScheduleReminder();element('native-clear-reminder').hidden=!mobile.canClearReminder();element('enable-notifications').hidden=mobile.canScheduleReminder();};
  window.addEventListener('miloroute-native-ready',refreshReminderActions);refreshReminderActions();
  const closeAlerts=()=>{element('notifications-panel').hidden=true;element('notifications-toggle').setAttribute('aria-expanded','false');element('notifications-toggle').focus();};
  element('notifications-toggle').addEventListener('click',()=>{const opening=element('notifications-panel').hidden;element('notifications-panel').hidden=!opening;element('notifications-toggle').setAttribute('aria-expanded',String(opening));if(opening){refreshReminderActions();mobile.markRead();element('notifications-close').focus();}});
  element('notifications-close').addEventListener('click',closeAlerts);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!document.querySelector('dialog[open]')&&!element('notifications-panel').hidden)closeAlerts();});
  element('clear-notifications').addEventListener('click',()=>mobile.clearNotifications());
  element('enable-notifications').addEventListener('click',async()=>{const result=await mobile.requestSystemNotifications();element('native-reminder').hidden=result.status!=='requires-schedule';refreshReminderActions();});
  element('native-reminder').addEventListener('click',()=>{breakReminder.open();});
  element('native-clear-reminder').addEventListener('click',()=>{void mobile.clearLocalReminder();});
  element('navigation-close').addEventListener('click',()=>/** @type {HTMLDialogElement} */(element('navigation-dialog')).close());
  element('food-route-action').addEventListener('click',()=>{
    showView('planner');
    if(precisePlanner.snapshot()){
      const panel=revealTripTool('meal-agenda').querySelector('details');
      if(panel){panel.open=true;panel.querySelector('summary')?.focus();}
    }else{
      tripFlow?.setStage('trip');
      const input=element(precisePlanner.getPoint('origin')?'location-destination':'location-origin');
      input.focus();
    }
  });
  document.querySelectorAll('[data-category]').forEach(button=>button.addEventListener('click',()=>{
    const category=/** @type {HTMLElement} */(button).dataset.category;activateDiscoveryMap(category==='fuel'||category==='charging'?category:'');
    showView(category==='stays'?'planner':'breaks',category);setSheetExpanded(true);
    const section=category==='stays'?revealTripTool('real-stays'):category==='charging'?document.querySelector('.charging-section'):category==='fuel'?element('explore-fuel'):element('explore-food');
    const target=category==='food'?section?.querySelector('[data-meal-directory-heading]'):section?.querySelector('h2,h3,h4');
    const sheet=window.innerWidth>800?section?.closest('.journey-sidebar'):element('trip-sheet');
    if(target instanceof HTMLElement&&sheet instanceof HTMLElement){target.setAttribute('tabindex','-1');target.focus({preventScroll:true});sheet.scrollTo({top:Math.max(0,sheet.scrollTop+target.getBoundingClientRect().top-sheet.getBoundingClientRect().top-52),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}
    else section?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }));
  form.addEventListener('invalid',()=>{/** @type {HTMLDetailsElement} */(element('trip-preferences')).open=true;},true);
  window.addEventListener('offline',()=>{fuelSearch?.cancel();fuelDetours?.cancel();restaurantSearch?.cancel();mealRoadSearch?.cancel();motorwaySearch?.cancel();clearCharging();mobile.notify({title:t('offlineAlert'),body:t('offlineAlertBody'),kind:'warning'});});
  window.addEventListener('online',()=>{restaurantSearch?.sync();mealRoadSearch?.sync();motorwaySearch?.sync();refreshChargingContext();mobile.notify({title:t('onlineAlert'),body:t('onlineAlertBody')});});
  window.addEventListener('pagehide',()=>{restaurantSearch?.cancel();mealRoadSearch?.cancel();motorwaySearch?.cancel();mobile.cancelLocation();clearTimeout(chargingRoadTimer);clearCharging();});
}

function tripAlert(item) {mobile?.notify(item);if(mobile)void mobile.showSystemNotification(item);}


// Progressive questions edit the established trip model; the road remains useful when skipped.
function questionValues(){return {date:value('departureDate'),time:tripSchedule.getSettings().departureTime??'',zone:tripSchedule.getSettings().timeZone,adults:value('adults'),children:value('children'),rooms:value('rooms'),food:value('food'),vehicle:vehicleConfirmed?value('vehicle'):''};}
/** @param {Event} [event] */
function queueTripSession(event){
 // Mode changes replace their control before bubbling. The original event path
 // still identifies this unsaved prompt. Keep earlier pending saves and Apply.
 const path=event?.composedPath()??[];
 if(path.includes(element('departure-energy-prompt'))&&!(event?.type==='click'&&path.some(node=>node instanceof Element&&node.hasAttribute('data-departure-apply'))))return;
 document.body.dataset.hasTripDraft=String(Boolean(value('locationOrigin')||value('locationDestination')));tripSessionSave.queue();
}
function persistTripSession(){
 tripSessionSave.cancel();
 if(!sessionReady||restoringTripSession||planningMode!=='precise')return;
 const snapshot=precisePlanner.snapshot();
 let expenses;try{expenses=tripExpenses.getExpenses();}catch{}
 const draft={origin:precisePlanner.getPoint('origin'),destination:precisePlanner.getPoint('destination'),stops:tripStops.getStops(),schedule:tripSchedule.getSettings(),meals:tripSchedule.getMeals(),mealPreferences:tripSchedule.getMealPreferences(),expenses};
 const stored=snapshot?{...snapshot,schedule:tripSchedule.getSettings(),meals:tripSchedule.getMeals(),mealPreferences:tripSchedule.getMealPreferences(),navigationProgress:navigationJourney?.getProgress(),expenses}:null;
 const values=Object.fromEntries([...form.elements].filter(node=>node instanceof HTMLInputElement||node instanceof HTMLSelectElement).filter(node=>node.name).map(node=>[node.name,node.value]));
 const storedSuccessfully=saveTripSession({form:values,amenities:[...form.querySelectorAll('[name=amenity]:checked')].map(node=>/** @type {HTMLInputElement} */(node).value),requireEv:/** @type {HTMLInputElement} */(control('requireEv')).checked,snapshot:stored,draft,energy:energyPlanner.snapshotDraft(),schedule:tripSchedule.getSettings(),questions:tripQuestions?.getState(),vehicleConfirmed,dismissedProfileInvitation,stage:tripFlow.getStage()});
 if(!storedSuccessfully&&!tripSessionStorageFailed){tripSessionStorageFailed=true;const message=language==='fr'?'Le brouillon reste ouvert, mais cet onglet ne peut pas le conserver après rechargement.':'Your trip stays open, but this tab cannot keep the draft after reload.';for(const note of document.querySelectorAll('[data-trip-session-status]')){/** @type {HTMLElement} */(note).hidden=false;note.textContent=message;}}
}
async function startQuestionRoad(){
 const generation=++questionPlanning;guidedTripFlow.cancel();tripQuestions.close();
 const status=await precisePlanner.plan({recoverAtForm:true});
 if(status==='success'&&generation===questionPlanning){tripFlow.setStage('choose',{focus:true});renderGuidedTripControls();setSheetExpanded(true);persistTripSession();}
}
function renderCompletedProfileInvitation(){
 const box=document.getElementById('trip-profile-invitation');if(!box)return;
 const current=navigationJourney?.getProgress();box.hidden=!completedProfileInvitation||current?.itineraryKey!==completedProfileInvitation;
 if(box.hidden)return;
 box.innerHTML=`<h3>${language==='fr'?'Trajet terminé':'Trip completed'}</h3><p>${language==='fr'?'Garder ou mettre à jour vos préférences pour la prochaine fois ?':'Save or update your preferences for next time?'}</p><div class="trip-profile-actions"><button type="button" class="secondary-button" data-completed-profile>${language==='fr'?'Vérifier mon profil':'Review my profile'}</button><button type="button" class="text-button" data-dismiss-profile>${language==='fr'?'Plus tard':'Not now'}</button></div>`;
}
function initializeTripQuestions(){
 tripQuestions=createTripQuestions({container:element('trip-questions'),getLanguage:()=>language,getValues:questionValues,getBusy:()=>['routing','stops'].includes(guidedTripState)||Boolean(livePlanner.getPreparationContext().busy),onReviewVehicle:()=>reviewSourceInputs({vehicle:true}),getSnapshot:()=>precisePlanner.snapshot(),onAnswer:(key,answer)=>{
  if(key==='time'||key==='zone'){tripSchedule.setDraftSettings({...tripSchedule.getSettings(),[key==='time'?'departureTime':'timeZone']:answer||null});}
  else if(key==='vehicle'){vehicleConfirmed=answer!=='';if(answer){control('vehicle').value=answer;control('vehicle').dispatchEvent(new Event('input',{bubbles:true}));}}
  else{const field=control(key==='date'?'departureDate':key);field.value=answer;field.dispatchEvent(new Event('input',{bubbles:true}));}
  queueTripSession();
 },onChange:()=>{document.body.dataset.questionStep=tripQuestions?.getState().step??'';document.body.dataset.vehicleConfirmed=String(vehicleConfirmed);queueTripSession();},onFinish:purpose=>{
  renderGuidedTripControls();if(purpose==='profile'){travellerProfile.open();return;}
  tripFlow.setStage('choose');setSheetExpanded(true);persistTripSession();
 },onClose:()=>{renderGuidedTripControls();tripFlow.setStage(precisePlanner.snapshot()?'choose':'trip');setSheetExpanded(true);persistTripSession();}});
 const open=purpose=>{showView('planner');tripFlow.setStage('trip');tripQuestions.start({purpose});renderGuidedTripControls();};
 element('profile-onboarding').addEventListener('click',()=>open('profile'));
 element('revisit-trip-questions').addEventListener('click',()=>open('trip'));
 element('question-find-stops').addEventListener('click',()=>{if(!value('departureDate')||tripSchedule.getSettings().departureTime===null){open('trip');return;}void guidedTripFlow.start();});
 element('question-explore-stops').addEventListener('click',()=>{const expanded=document.body.dataset.exploreStops!=='true';document.body.dataset.exploreStops=String(expanded);element('question-explore-stops').setAttribute('aria-expanded',String(expanded));});
 element('navigation-dialog').addEventListener('close',()=>{if(!completedProfileInvitation)return;requestAnimationFrame(()=>{const invitation=element('trip-profile-invitation');if(completedProfileInvitation&&!invitation.hidden&&!document.querySelector('dialog[open]'))invitation.scrollIntoView({block:'center',behavior:'auto'});});});
 element('trip-profile-invitation').addEventListener('click',event=>{if(!(event.target instanceof Element))return;if(event.target.closest('[data-completed-profile]'))travellerProfile.open();if(event.target.closest('[data-dismiss-profile]')){dismissedProfileInvitation=completedProfileInvitation;completedProfileInvitation=null;renderCompletedProfileInvitation();queueTripSession();}});
 const saved=readTripSession();
 if(saved){restoringTripSession=true;try{
  for(const [name,answer]of Object.entries(saved.form)){const field=control(name);if(field instanceof HTMLInputElement||field instanceof HTMLSelectElement)field.value=answer;}
  for(const node of form.querySelectorAll('[name=amenity]')){const field=/** @type {HTMLInputElement} */(node);field.checked=saved.amenities.includes(field.value);}/** @type {HTMLInputElement} */(control('requireEv')).checked=saved.requireEv;
  dismissedProfileInvitation=saved.dismissedProfileInvitation;vehicleConfirmed=saved.vehicleConfirmed;energyPlanner.restoreDraft({...energyPlanner.snapshotDraft(),...saved.energy,initial:''});departureEnergy.sync();
  const draft=saved.draft;
  tripStops.setStops(draft.stops);stopsFingerprint=tripStopsFingerprint(tripStops.getStops());tripSchedule.restoreMealPreferences(draft.mealPreferences);tripSchedule.setSettings(draft.schedule);tripSchedule.setMeals(draft.meals);tripExpenses.setExpenses(draft.expenses);precisePlanner.refreshStops();
  if(saved.snapshot){precisePlanner.restore(saved.snapshot);navigationJourney?.restore(saved.snapshot.navigationProgress);const restored=projectNavigationJourney(precisePlanner.snapshot(),value('departureDate'),saved.snapshot.navigationProgress);completedProfileInvitation=restored.complete&&restored.itineraryKey!==dismissedProfileInvitation?restored.itineraryKey:null;}
  else for(const key of ['origin','destination'])if(draft[key])precisePlanner.setPoint(key,draft[key],false);
  tripFlow.setStage(saved.stage);tripQuestions.restore(saved.questions);if(saved.questions.step)tripFlow.setStage('trip');updateRange();
  element('trip-session-note').hidden=false;element('trip-session-note').textContent=language==='fr'?'Brouillon repris dans cet onglet. Revérifiez la route et le niveau de départ.':'Draft restored in this tab. Recheck the road and starting fuel or battery.';
 }catch{clearTripSession();}finally{restoringTripSession=false;}}
 sessionReady=true;renderGuidedTripControls();
 for(const event of ['input','change'])document.addEventListener(event,queueTripSession);
 document.addEventListener('click',event=>{if(event.target instanceof Element&&event.target.closest('#trip-sheet,#journey-form,#trip-flow-navigation,#navigation-dialog,#trip-input-review-dialog'))queueTripSession(event);});
 window.addEventListener('pagehide',persistTripSession);
}
