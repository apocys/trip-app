import { messages } from './i18n.mjs';
import { filterCuratedPlaces, getReservationContact } from './places.mjs';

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
let toastTimer;
const storageKey = 'miloroute.saved-trips.v1';

function t(key) { return messages[language][key] ?? key; }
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
function feedback(message) { element('feedback').textContent = message; element('feedback').hidden = !message; }
function toast(message) { clearTimeout(toastTimer); element('toast').textContent = message; element('toast').hidden = false; toastTimer = setTimeout(() => { element('toast').hidden = true; }, 3800); }
function formRequest() {
  const kind = value('vehicle');
  return {
    routeId: value('destination') === 'Nice' ? 'paris-nice' : 'paris-barcelona',
    origin:'Paris',destination:value('destination'),departureDate:value('departureDate'),dataMode:'demo',
    party:{adults:Number(value('adults')),children:Number(value('children')),rooms:Number(value('rooms'))},
    vehicle:{kind,consumptionPer100:kind === 'ev' ? 18 : kind === 'diesel' ? 5.7 : 6.5,fuelPriceCentsPerUnit:kind === 'ev' ? 58 : kind === 'diesel' ? 178 : 190,startingEnergyPercent:80},
    preferences:{maxDailyDrivingHours:Number(value('dailyHours')),maxContinuousDrivingMinutes:Number(value('continuousMinutes')),overnightBudgetCents:Math.round(Number(value('nightBudget')) * 100),foodPreferences:value('food') ? [value('food')] : [],requiredAmenities:[...form.querySelectorAll('input[name="amenity"]:checked')].map(input => /** @type {HTMLInputElement} */ (input).value),requireEvCharging:checked('requireEv')},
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
      searchDialog.close();
      form.querySelector('button[type="submit"]')?.removeAttribute('disabled');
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
}

function renderPlan() {
  if (!response) return;
  const plan = chosenPlan();
  if (!plan) { element('plan-detail').innerHTML = ''; return; }
  const advice = language === 'fr' ? `${plan.overnightCount} ${t('nights')} · vos journées restent sous ${response.request.preferences.maxDailyDrivingHours} h de conduite. Détours et pauses sont inclus dans l’exemple.` : plan.explanation;
  element('plan-detail').innerHTML = `<div class="trip-summary"><img src="/assets/milo.png" alt=""><div><strong>${escapeHtml(t('recommendation'))}</strong><p>${escapeHtml(advice)}</p></div></div><details class="cost-details"><summary><span>${escapeHtml(t('costBreakdown'))}</span><span>＋</span></summary><div class="cost-grid">${plan.costBreakdown.map(cost => `<div class="cost-item"><span>${escapeHtml(t(cost.key))}</span><strong class="${cost.amountCents === null ? 'unknown-cost' : ''}">${cost.amountCents === null ? escapeHtml(t('unknown')) : escapeHtml(money(cost.amountCents))}</strong></div>`).join('')}</div><p class="section-description cost-basis">${escapeHtml(t('costBasis'))}</p></details><div class="timeline-heading"><h3>${escapeHtml(t('yourDays'))}</h3><span class="small-tag">${plan.days.length} ${escapeHtml(t('drivingDays'))}</span></div>${response.request.preferences.foodPreferences.length ? `<p class="inline-notice">${escapeHtml(t('mealPlanNote'))}</p>` : ''}${plan.days.map(day => {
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
  if (!places || !response) return;
  // The form's dietary preference concerns motorway breaks, not hotel breakfast.
  const filtered = filterCuratedPlaces(places, {...response.request,preferences:{...response.request.preferences,foodPreferences:[]}});
  const contacts = filtered.stays;
  element('contact-options').innerHTML = contacts.length ? contacts.map(place => {
    const contact = getReservationContact(place);
    const url = safeLink(place.website);
    const source = safeLink(place.sources[0]);
    const charging = place.evCharging?.status && place.evCharging.status !== 'unknown';
    return `<article class="contact-card"><h4>${escapeHtml(place.name)}</h4><p class="place-town">${escapeHtml(place.locality)}</p><div class="place-tags"><span>${escapeHtml(t('availabilityUnknown'))}</span>${charging ? `<span>${escapeHtml(t('listedCharging'))}</span>` : ''}</div><p class="contact-info">${escapeHtml(t(`place-${place.id}`))}</p><p class="contact-info">${escapeHtml(t('callChecklist'))}</p><a class="source-link" href="${escapeHtml(source ?? url ?? '#')}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source'))} · ${escapeHtml(t('checked'))} ${escapeHtml(dateLabel(place.checkedDate))} ↗</a><div class="contact-actions">${contact ? `<a class="primary-button" href="${escapeHtml(contact.href)}">${escapeHtml(t('callProperty'))} ↗</a>` : `<p class="field-note">${escapeHtml(t('noPhone'))}</p>`}${url ? `<a class="secondary-button" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('officialWebsite'))}</a>` : ''}</div></article>`;
  }).join('') : `<div class="view-empty">${escapeHtml(t('noContactMatch'))}</div>`;
}

function renderServices() {
  if (!response) return;
  const curated = places ? filterCuratedPlaces(places, {...response.request,preferences:{...response.request.preferences,requiredAmenities:response.request.preferences.serviceAreaAmenities,requireEvCharging:false}}) : null;
  const realAreas = curated ? [...curated.areas,...curated.excludedAreas.filter(area => area.routeIds.includes(response.request.routeId))] : [];
  const cards = realAreas.map(area => {
    const contact = getReservationContact(area);
    const source = safeLink(area.sources[0]);
    const website = safeLink(area.sources.find(url => url.includes('vinci-autoroutes.com') || url.includes('autogrill.fr') || url.includes('aires-autoroute-areas.com')) ?? area.sources[0]);
    const reasons = area.matchReasons ?? [];
    return `<article class="service-card"><div class="service-top"><div><h3>${escapeHtml(area.name)}</h3><p class="place-town">${escapeHtml(area.motorway)} · ${escapeHtml(t('direction'))}: ${escapeHtml(area.direction)}</p></div><span class="service-rating">${escapeHtml(t('notRated'))}</span></div><div class="service-columns"><div><h4>${escapeHtml(t('food'))}</h4><p>${escapeHtml(area.foodOutlets.join(' · '))}</p>${response.request.preferences.foodPreferences.length ? `<p class="service-note">${escapeHtml(t('noFoodMatch'))}</p>` : ''}</div><div><h4>${escapeHtml(t('fuelCharging'))}</h4><p>${escapeHtml(area.fuel.brand ?? t('notVerified'))} · ${escapeHtml(t('listedCharging'))}${area.evCharging.operator ? ` (${escapeHtml(area.evCharging.operator)})` : ''}</p><p class="field-note">${escapeHtml(t('unknown'))}: ${escapeHtml(t('fuelGrade'))}, ${escapeHtml(t('chargingFees'))}</p></div></div><p class="service-note">${escapeHtml(t('accessUnverified'))}</p>${reasons.length ? `<p class="field-note">${escapeHtml(reasons.join(' · '))}</p>` : ''}<div class="contact-actions">${contact ? `<a class="secondary-button" href="${escapeHtml(contact.href)}">${escapeHtml(t('callServices'))} ↗</a>` : `<span class="field-note">${escapeHtml(t('noPhone'))}</span>`}${website ? `<a class="secondary-button" href="${escapeHtml(website)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('officialWebsite'))}</a>` : ''}</div>${contact ? `<p class="field-note">${escapeHtml(t('callNotChargingSupport'))}</p>` : ''}${source ? `<a class="source-link" href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t('source'))} · ${escapeHtml(t('checked'))} ${escapeHtml(dateLabel(area.checkedDate))} ↗</a>` : ''}</article>`;
  }).join('');
  const sampleCards = response.serviceAreas.slice(0,3).map(area => `<article class="service-card"><div class="service-top"><div><h3>${escapeHtml(area.name)}</h3><p class="place-town">${escapeHtml(t('sample'))} · ${escapeHtml(area.directionDescription)}</p></div><span class="service-rating">${area.quality.toFixed(1)}/5 ${escapeHtml(t('sampleRating'))}</span></div><div class="service-columns"><div><h4>${escapeHtml(t('food'))}</h4><p>${escapeHtml(area.foodPreferences.map(key => t(key)).join(' · '))}</p></div><div><h4>${escapeHtml(t('fuelCharging'))}</h4><p>${escapeHtml(area.fuelTypes.map(key => t(key)).join(' · '))} · CCS2</p><p class="field-note">${escapeHtml(t('unknown'))}: ${escapeHtml(t('chargingFees'))}</p></div></div></article>`).join('');
  element('service-options').innerHTML = `${cards || ''}<h3>${escapeHtml(t('sampleServices'))}</h3>${sampleCards || `<div class="view-empty">${escapeHtml(t('noServicesMatch'))}</div>`}`;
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

async function loadFuel() {
  const container = element('fuel-options');
  if (value('vehicle') === 'ev') { container.innerHTML = `<div class="view-empty">${escapeHtml(t('fuelNoEv'))}</div>`; return; }
  container.textContent = t('fuelLoading');
  /** @type {HTMLButtonElement} */ (element('refresh-fuel')).disabled = true;
  try {
    const grade = value('vehicle') === 'diesel' ? 'Gazole' : 'E10';
    const result = await fetch(`/api/fuel?city=lyon&fuel=${encodeURIComponent(grade)}`);
    const data = await result.json();
    if (!result.ok || !['ready','no-data'].includes(data.status)) throw new Error('Unavailable');
    const stations = data.stations ?? [];
    container.innerHTML = stations.length ? stations.map(station => `<article class="fuel-row"><div><h4>${escapeHtml(station.address ?? station.name ?? station.id)}</h4><p>${escapeHtml(station.city ?? 'Lyon')} · ${escapeHtml(station.fuel ?? grade)}</p><p>${escapeHtml(t('observed'))}: ${station.observedAt ? escapeHtml(timestampLabel(station.observedAt)) : escapeHtml(t('unknown'))}</p><p>${escapeHtml(t('fetched'))}: ${escapeHtml(timestampLabel(data.fetchedAt))}</p><p>${escapeHtml(t('notVerified'))}: ${escapeHtml(t('fuelConditionsUnknown'))}</p>${station.stockStatus === 'reported-shortage' ? `<p class="service-note">${escapeHtml(t('shortage'))}</p>` : ''}${station.freshness === 'older-than-24h' || station.freshness === 'future-timestamp' ? `<p class="service-note">${escapeHtml(t('olderPrice'))}</p>` : ''}</div><span class="fuel-price">${station.pricePerLitre === null ? escapeHtml(t('unknown')) : escapeHtml(new Intl.NumberFormat(language === 'fr' ? 'fr-FR' : 'en-IE',{minimumFractionDigits:3,maximumFractionDigits:3}).format(station.pricePerLitre)) + ' €/L'}</span></article>`).join('') : `<p class="field-note">${escapeHtml(t('fuelEmpty'))}</p>`;
    container.innerHTML += `<a class="source-link" href="https://www.prix-carburants.gouv.fr/rubrique/opendata/" target="_blank" rel="noopener noreferrer">${escapeHtml(t('fuelSource'))}</a>`;
  } catch { container.innerHTML = `<div class="view-empty">${escapeHtml(t('fuelUnavailable'))}</div><a class="source-link" href="https://www.prix-carburants.gouv.fr/" target="_blank" rel="noopener noreferrer">${escapeHtml(t('fuelSource'))}</a>`; }
  finally { /** @type {HTMLButtonElement} */ (element('refresh-fuel')).disabled = false; }
}

/** @returns {SavedTrip[]} */
function savedTrips() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    if (!Array.isArray(data)) return [];
    return data.filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' && item.name.length <= 70 && typeof item.savedAt === 'string' && item.request && typeof item.request === 'object' && ['paris-barcelona','paris-nice'].includes(item.request.routeId)).slice(0,20);
  } catch { return []; }
}
async function openSavedTrip(trip) {
  fillForm(trip.request);
  const status = navigator.onLine ? await search(trip.request,{showLoading:true,preferredPlanId:trip.selectedPlanId}) : 'failed';
  if (status === 'failed' && trip.response?.dataMode === 'demo' && Array.isArray(trip.response.plans)) {
    response=trip.response;selectedPlanId=trip.selectedPlanId;renderResults();showView('planner');feedback(t('savedUnverified'));
  }
}
function storeTrips(trips) { try { localStorage.setItem(storageKey,JSON.stringify(trips)); return true; } catch { toast(t('storageUnavailable')); return false; } }
function renderSaved() {
  const trips = savedTrips();
  element('saved-options').innerHTML = trips.length ? trips.map(trip => `<article class="saved-card"><div><h3>${escapeHtml(trip.name)}</h3><p>${escapeHtml(trip.request.origin ?? 'Paris')} → ${escapeHtml(trip.request.destination ?? '')} · ${escapeHtml(trip.request.departureDate ?? '')}</p><span class="draft-label">${escapeHtml(t('savedDraft'))}</span></div><div class="saved-actions"><button class="secondary-button" type="button" data-open-trip="${escapeHtml(trip.id)}">${escapeHtml(t('openTrip'))}</button><button class="text-button" type="button" data-delete-trip="${escapeHtml(trip.id)}">${escapeHtml(t('deleteTrip'))}</button></div></article>`).join('') : `<div class="empty-state"><span class="empty-symbol">↝</span><p>${escapeHtml(t('noSaved'))}</p></div>`;
}
function showView(view) {
  currentView = view;
  document.querySelectorAll('[data-view]').forEach(button => { button.classList.toggle('active', /** @type {HTMLElement} */ (button).dataset.view === view); button.setAttribute('aria-current',/** @type {HTMLElement} */ (button).dataset.view === view ? 'page' : 'false'); });
  ['planner','breaks','saved'].forEach(name => { element(`${name}-view`).hidden = view !== name; });
  if (view === 'saved') renderSaved();
}
function translate() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-i18n]').forEach(node => { node.textContent = t(/** @type {HTMLElement} */ (node).dataset.i18n); });
  element('language-switch').textContent = language === 'en' ? 'FR' : 'EN';
  element('language-switch').setAttribute('aria-label',language === 'en' ? 'Passer en français' : 'Switch to English');
  updateRange(); renderResults(); renderSaved();
}
function updateRange() { element('daily-hours-value').textContent = `${value('dailyHours')} h`; }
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
  control('continuousMinutes').value = String(request.preferences.maxContinuousDrivingMinutes);
  control('food').value = request.preferences.foodPreferences[0] ?? '';
  /** @type {HTMLInputElement} */ (control('requireEv')).checked = request.preferences.requireEvCharging;
  form.querySelectorAll('input[name="amenity"]').forEach(input => { /** @type {HTMLInputElement} */ (input).checked = request.preferences.requiredAmenities.includes(/** @type {HTMLInputElement} */ (input).value); });
  updateRange();
}

form.addEventListener('submit',event => {
  event.preventDefault();
  const request = formRequest();
  if (request.party.rooms > request.party.adults) { feedback(t('roomsTooMany')); control('rooms').focus(); return; }
  if (request.selectedStays.some(stay => stay.booked) && response && (request.departureDate !== response.request.departureDate || request.routeId !== response.request.routeId || JSON.stringify(request.party) !== JSON.stringify(response.request.party))) { feedback(t('bookingChanged')); return; }
  void search(request);
});
control('dailyHours').addEventListener('input',updateRange);
element('reset-form').addEventListener('click',() => {
  if (response?.request.selectedStays.some(stay => stay.booked)) { feedback(t('bookingChanged')); return; }
  form.reset(); control('departureDate').value = defaultDate(); response = null; updateRange(); void search();
});
element('language-switch').addEventListener('click',() => { language = language === 'en' ? 'fr' : 'en'; translate(); });
document.querySelectorAll('[data-view]').forEach(button => button.addEventListener('click',() => showView(/** @type {HTMLElement} */ (button).dataset.view)));
element('cancel-search').addEventListener('click',() => { searchController?.abort(); searchDialog.close(); toast(t('cancelled')); });
searchDialog.addEventListener('cancel',() => { searchController?.abort(); });
element('refresh-fuel').addEventListener('click',() => { void loadFuel(); });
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
element('cancel-save').addEventListener('click',() => saveDialog.close());
element('save-form').addEventListener('submit',event => {
  event.preventDefault(); if (!response || !chosenPlan()) return;
  const name = /** @type {HTMLInputElement} */ (element('trip-name')).value.trim(); if (!name) return;
  const trips = savedTrips();
  const record = {id:crypto.randomUUID(),name,request:response.request,response,selectedPlanId,savedAt:new Date().toISOString()};
  if (storeTrips([record,...trips].slice(0,20))) { saveDialog.close(); toast(t('saved')); renderSaved(); }
});
element('saved-options').addEventListener('click',event => {
  const button = event.target instanceof Element ? event.target.closest('button') : null;
  if (!(button instanceof HTMLButtonElement)) return;
  if (button.dataset.deleteTrip && confirm(t('confirmDelete'))) { if (storeTrips(savedTrips().filter(trip => trip.id !== button.dataset.deleteTrip))) {renderSaved();toast(t('deleted'));} }
  if (button.dataset.openTrip) {
    const trip = savedTrips().find(item => item.id === button.dataset.openTrip);
    if (trip) void openSavedTrip(trip).catch(()=>feedback(t('planFailed')));
  }
});
element('clear-trips').addEventListener('click',() => { if (confirm(t('confirmClear')) && storeTrips([])) {renderSaved();toast(t('cleared'));} });
window.addEventListener('offline',() => { feedback(t('offline')); });
window.addEventListener('online',() => { feedback(''); });
window.addEventListener('beforeinstallprompt',event => { event.preventDefault();installEvent = event;element('install-app').hidden = false; });
element('install-app').addEventListener('click',async() => { if (installEvent) { await installEvent.prompt();installEvent = null;element('install-app').hidden = true; } else toast(t('installManual')); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
control('departureDate').value = defaultDate();
/** @type {HTMLInputElement} */ (control('departureDate')).min = new Date().toLocaleDateString('en-CA');
updateRange(); renderSaved();
void loadPlaces();
void search(formRequest(),{showLoading:false,preferredPlanId:''});
