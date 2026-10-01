import { isIP } from 'node:net';
import { RequestError } from '../shared/planner.mjs';
import { validCoordinates } from './geography.mjs';

export const HOTEL_RATES_ENDPOINT = 'https://api.liteapi.travel/v3.0/hotels/rates';
export const HOTEL_DETAILS_ENDPOINT = 'https://api.liteapi.travel/v3.0/data/hotel';
export const HOTEL_SOURCE = 'https://docs.liteapi.travel/reference/post_hotels-rates';
export const HOTEL_DETAILS_SOURCE = 'https://docs.liteapi.travel/reference/get_data-hotel';
const MAX_HOTELS = 12;
const MAX_OFFERS = 3;
const text = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 500) : '';
const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(value) ? value : null;
const calendarDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(`${value}T12:00:00Z`)) && new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) === value;
const ownObject = value => value && typeof value === 'object' && !Array.isArray(value);
function invalid(fields, message = 'Use a valid hotel location, dates, room count, adults, child ages and guest nationality.') {
  throw new RequestError(message, fields, 'INVALID_HOTEL_QUERY');
}

/** Geographic coordinates are longitude first; child ages and nationality are never inferred. */
export function validateHotelQuery(input, at = Date.now()) {
  if (!ownObject(input) || Object.keys(input).some(key => !['coordinates', 'radiusKm', 'checkin', 'checkout', 'adults', 'children', 'rooms', 'guestNationality', 'currency'].includes(key))) invalid([]);
  if (!validCoordinates(input.coordinates)) invalid(['coordinates']);
  const radiusKm = input.radiusKm ?? 10;
  if (typeof radiusKm !== 'number' || !Number.isFinite(radiusKm) || radiusKm < 1 || radiusKm > 25) invalid(['radiusKm']);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  if (!calendarDate(input.checkin) || !calendarDate(input.checkout) || input.checkin < today || input.checkout <= input.checkin) invalid(['checkin', 'checkout']);
  const nights = (Date.parse(input.checkout) - Date.parse(input.checkin)) / 86400000;
  if (nights > 30 || Date.parse(input.checkin) - Date.parse(today) > 366 * 86400000) invalid(['checkin', 'checkout'], 'Search at most 30 nights within the next year.');
  if (!Number.isInteger(input.rooms) || input.rooms < 1 || input.rooms > 4 || !Number.isInteger(input.adults) || input.adults < input.rooms || input.adults > 16) invalid(['rooms', 'adults'], 'Search one to four rooms with at least one adult in each room.');
  if (!Array.isArray(input.children) || input.children.length > 12 || input.children.some(age => !Number.isInteger(age) || age < 0 || age > 17)) invalid(['children'], 'Provide each child age, including an empty list when no children travel.');
  if (typeof input.guestNationality !== 'string' || !/^[A-Z]{2}$/.test(input.guestNationality)) invalid(['guestNationality'], 'Provide an explicit two-letter guest nationality.');
  if (input.currency !== undefined && input.currency !== 'EUR') invalid(['currency'], 'Hotel quotes currently use EUR only.');
  const occupancies = Array.from({ length: input.rooms }, (_, index) => ({ adults: Math.floor(input.adults / input.rooms) + (index < input.adults % input.rooms ? 1 : 0), children: [] }));
  input.children.forEach((age, index) => occupancies[index % input.rooms].children.push(age));
  if (occupancies.some(room => room.adults + room.children.length > 8)) invalid(['adults', 'children', 'rooms'], 'Each requested room supports at most eight guests.');
  return { coordinates: [...input.coordinates], radiusKm, checkin: input.checkin, checkout: input.checkout, nights, currency: 'EUR', guestNationality: input.guestNationality, occupancies };
}

function safeHttps(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\u0000-\u0020\u007f]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !url.hostname.includes('.') || isIP(url.hostname.replace(/^\[|\]$/g, '')) || /(?:^|\.)(?:localhost|local|internal|test|invalid)$/.test(url.hostname)) return null;
    return url.href;
  } catch { return null; }
}
function money(value) {
  if (!ownObject(value) || value.currency !== 'EUR' || !['number', 'string'].includes(typeof value.amount)) return null;
  const raw = String(value.amount);
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ''] = raw.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents <= 100000000 ? cents : null;
}
const singleMoney = value => Array.isArray(value) && value.length === 1 ? money(value[0]) : null;
const sum = values => values.every(value => value !== null) ? values.reduce((total, value) => total + value, 0) : null;

function taxes(value) {
  // The official rates guide explicitly defines null as no excluded fees. Missing is unknown.
  if (value === null) return { complete: true, excludedCents: 0, items: [] };
  if (!Array.isArray(value) || value.length > 30) return { complete: false, excludedCents: null, items: [] };
  let complete = true; let excludedCents = 0;
  const items = value.map(fee => {
    if (!ownObject(fee)) { complete = false; return { included: null, amountCents: null, currency: null, description: '' }; }
    const included = typeof fee.included === 'boolean' ? fee.included : null;
    const amountCents = money(fee);
    if (included === null || included === false && amountCents === null || Object.hasOwn(fee, 'amount') && amountCents === null) complete = false;
    if (included === false && amountCents !== null) excludedCents += amountCents;
    return { included, amountCents, currency: fee.currency === 'EUR' ? 'EUR' : null, description: text(fee.description) };
  });
  return { complete, excludedCents: complete ? excludedCents : null, items };
}
function cancellation(value) {
  if (!ownObject(value)) return { refundableTag: 'unknown', rules: [], remarks: [], status: 'unknown' };
  const rules = Array.isArray(value.cancelPolicyInfos) ? value.cancelPolicyInfos.slice(0, 16).map(rule => ({ from: text(rule?.cancelTime) || null, timezone: text(rule?.timezone) || null,
    amountCents: rule?.type === 'amount' ? money(rule) : null, currency: rule?.currency === 'EUR' ? 'EUR' : null, type: ['amount', 'percentage'].includes(rule?.type) ? rule.type : 'unknown' })) : [];
  return { refundableTag: ['RFN', 'NRFN'].includes(value.refundableTag) ? value.refundableTag : 'unknown', rules,
    remarks: Array.isArray(value.hotelRemarks) ? value.hotelRemarks.slice(0, 8).map(text).filter(Boolean) : [], status: rules.length ? 'reported' : 'unknown' };
}
function offer(raw, request, sandbox) {
  if (!ownObject(raw) || !id(raw.offerId) || !Array.isArray(raw.rates) || raw.rates.length < 1 || raw.rates.length > 4 || raw.rates.some(rate => !ownObject(rate))) return null;
  const rates = raw.rates;
  const occupancyConfirmed = rates.length === request.occupancies.length && rates.every((rate, index) => rate.adultCount === request.occupancies[index].adults && rate.childCount === request.occupancies[index].children.length && (rate.occupancyNumber === undefined || rate.occupancyNumber === index + 1));
  const retailSum = sum(rates.map(rate => singleMoney(rate.retailRate?.total)));
  const retailTotalCents = raw.offerRetailRate === undefined ? retailSum : money(raw.offerRetailRate) === retailSum ? retailSum : null;
  const publicPriceCents = raw.suggestedSellingPrice === undefined ? sum(rates.map(rate => singleMoney(rate.retailRate?.suggestedSellingPrice ?? rate.suggestedSellingPrice))) : money(raw.suggestedSellingPrice);
  const feeBreakdowns = rates.map(rate => taxes(rate.retailRate?.taxesAndFees));
  const excludedTaxesAndFeesCents = feeBreakdowns.every(fee => fee.complete) ? sum(feeBreakdowns.map(fee => fee.excludedCents)) : null;
  const publicBaseCents = retailTotalCents !== null && publicPriceCents !== null ? Math.max(retailTotalCents, publicPriceCents) : null;
  // A supplier subtotal for fewer/different guests is not the requested party's whole-stay price.
  const totalCents = occupancyConfirmed && publicBaseCents !== null && excludedTaxesAndFeesCents !== null ? publicBaseCents + excludedTaxesAndFeesCents : null;
  const cancellationPolicies = rates.map(rate => cancellation(rate.cancellationPolicies));
  return { id: raw.offerId, roomName: [...new Set(rates.map(rate => text(rate.name)).filter(Boolean))].join(' / ') || 'Room details unavailable',
    boardName: [...new Set(rates.map(rate => text(rate.boardName)).filter(Boolean))].join(' / ') || null, boardType: rates.map(rate => text(rate.boardType) || null),
    checkin: request.checkin, checkout: request.checkout, nights: request.nights, occupancies: structuredClone(request.occupancies), occupancyConfirmed,
    refundableTag: cancellationPolicies.every(policy => policy.refundableTag === 'RFN') ? 'RFN' : cancellationPolicies.some(policy => policy.refundableTag === 'NRFN') ? 'NRFN' : 'unknown', cancellationPolicies,
    price: { currency: 'EUR', totalCents, retailTotalCents, publicPriceCents, providerPublicSubtotalCents: publicBaseCents, providerPublicSubtotalBasis: 'returned-offer-before-excluded-fees', excludedTaxesAndFeesCents, taxesAndFees: feeBreakdowns.flatMap(fee => fee.items),
      basis: 'whole-stay-all-requested-rooms', status: totalCents === null ? 'unknown' : 'complete-provider-quote', complete: totalCents !== null, publicDisplay: publicPriceCents !== null ? 'suggested-selling-price-respected' : 'unconfirmed' },
    sandbox, bookable: false, bookingStatus: 'not-booked', bookingUrl: null };
}

function photos(raw) {
  const candidates = [ { url: raw?.main_photo, caption: 'Hotel' }, ...(Array.isArray(raw?.hotelImages) ? raw.hotelImages : []) ];
  const seen = new Set(); const result = [];
  for (const item of candidates) { const url = safeHttps(item?.url); if (!url || seen.has(url)) continue; seen.add(url); result.push({ url, caption: text(item.caption) || 'Hotel', sourceUrl: HOTEL_DETAILS_SOURCE, rights: 'account-terms-unverified' }); if (result.length === 8) break; }
  return result;
}
function hotelMetadata(raw, hotelId) {
  const coordinates = raw?.location ? [raw.location.longitude, raw.location.latitude] : [raw?.longitude, raw?.latitude];
  return { id: hotelId, name: text(raw?.name) || 'Hotel details unavailable', address: text(raw?.address) || null, city: text(raw?.city) || null, country: text(raw?.country) || null,
    coordinates: validCoordinates(coordinates) ? coordinates : null, starRating: typeof raw?.starRating === 'number' && raw.starRating >= 0 && raw.starRating <= 5 ? raw.starRating : null,
    photos: photos(raw), phone: null, phoneSource: null, sourceUrl: HOTEL_DETAILS_SOURCE, bookingUrl: null };
}
function recommendation(hotels) {
  const comparable = hotels.flatMap(hotel => hotel.offers.filter(item => item.occupancyConfirmed && item.price.complete).map(item => ({ hotelId: hotel.id, offerId: item.id, totalCents: item.price.totalCents })));
  if (new Set(comparable.map(item => item.hotelId)).size < 2) return null;
  const best = comparable.sort((a, b) => a.totalCents - b.totalCents || a.hotelId.localeCompare(b.hotelId))[0];
  return { ...best, currency: 'EUR', comparisonScope: 'returned-fully-priced-options-for-same-dates-and-room-occupancy', reason: 'Lowest complete public quote including disclosed mandatory fees among returned options for these dates and rooms. Amenities and cancellation terms may differ.' };
}

async function boundedJson(response, maxBytes) {
  if (!response.ok || response.status >= 300 || response.redirected || Number(response.headers.get('content-length')) > maxBytes || !response.body || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) throw new Error('hotel-provider-response');
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > maxBytes) throw new Error('hotel-provider-size'); chunks.push(value); } }
  catch (error) { await reader.cancel().catch(() => {}); throw error; }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

/** Read-only provider. Search and details never call prebook, payments or booking endpoints. */
export function createHotelProvider({ env = process.env, fetchImpl = globalThis.fetch, now = Date.now, budget = null, timeoutMs = 8000, cacheMs = 30000, maxBytes = 1048576 } = {}) {
  const environment = ['sandbox', 'production'].includes(env.TRIP_LITEAPI_ENV) ? env.TRIP_LITEAPI_ENV : null;
  const key = typeof env.TRIP_LITEAPI_KEY === 'string' ? env.TRIP_LITEAPI_KEY : '';
  const matchingKey = environment === 'sandbox' ? /^(?:sand_|sandbox_)[A-Za-z0-9_-]{8,200}$/.test(key) : environment === 'production' && /^prod_[A-Za-z0-9_-]{8,200}$/.test(key);
  const configurationReady = env.TRIP_HOTELS_ENABLED === 'true' && matchingKey && typeof budget?.reserve === 'function';
  // Standard free usage assumes a reasonable look-to-book ratio. A read-only phone handoff needs account-specific approval.
  const approvalConfigured = env.TRIP_LITEAPI_READ_ONLY_APPROVED === 'true';
  const enabled = configurationReady && (environment === 'sandbox' || approvalConfigured);
  const disabledStatus = configurationReady && environment === 'production' && !approvalConfigured ? 'not-approved' : 'disabled';
  const cache = new Map(); const pending = new Map();
  const base = () => ({ provider: 'Nuitee Connect / LiteAPI', environment, sandbox: environment === 'sandbox', sourceUrl: HOTEL_SOURCE, bookable: false, bookingStatus: 'not-booked', fromCache: false, fetchedAt: null });
  function capabilities() { return { configured: enabled, approvalConfigured, hotelSearch: enabled ? 'configured' : 'disabled', hotelDetails: enabled ? 'configured' : 'disabled', hotelBooking: 'disabled', environment, sandbox: environment === 'sandbox', upstreamHealth: 'not-probed' }; }
  async function requestJson(url, options) {
    if (!await budget.reserve('hotels')) throw new Error('hotel-budget-exhausted');
    const controller = new AbortController(); let timer;
    try {
      const deadline = new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('hotel-timeout')); }, Math.max(1, Math.min(timeoutMs, 10000))); });
      return await Promise.race([Promise.resolve().then(async () => {
        const response = await fetchImpl(url, { ...options, signal: controller.signal, redirect: 'error', headers: { accept: 'application/json', 'X-API-Key': key, ...(options.method === 'POST' ? { 'content-type': 'application/json' } : {}) } });
        if (response.status === 204) return { data: [], hotels: [], sandbox: environment === 'sandbox' };
        return boundedJson(response, Math.max(1024, Math.min(maxBytes, 1048576)));
      }), deadline]);
    } finally { clearTimeout(timer); }
  }
  async function cachedCall(cacheKey, ttl, fallback, run) {
    const cached = cache.get(cacheKey);
    if (cached && now() - cached.at < ttl) return structuredClone({ ...cached.data, fromCache: true });
    if (pending.has(cacheKey)) return structuredClone(await pending.get(cacheKey));
    if (pending.size >= 2) return { ...fallback, status: 'busy' };
    const task = Promise.resolve().then(async () => {
      try {
        const data = await run();
        if (cache.size >= 64) cache.delete(cache.keys().next().value);
        cache.set(cacheKey, { at: now(), data }); return data;
      } catch (error) { return { ...fallback, status: error?.message === 'hotel-budget-exhausted' ? 'budget-exhausted' : 'unavailable' }; }
      finally { pending.delete(cacheKey); }
    });
    pending.set(cacheKey, task); return structuredClone(await task);
  }
  async function query(input) {
    const request = validateHotelQuery(input, now());
    const fallback = { ...base(), ...request, hotels: [], recommendation: null, truncated: false, disclosure: 'Read-only hotel quotes for the exact dates and distributed room occupancies. Rates may change; no reservation is held. Public price uses supplier suggested selling price and disclosed excluded fees. Results are a bounded subset, not an exhaustive cheapest-hotel search.' };
    if (environment === 'sandbox') fallback.disclosure = `Sandbox test inventory and prices; unavailable for real booking. ${fallback.disclosure}`;
    if (!enabled) return { ...fallback, status: disabledStatus };
    return cachedCall(`rates:${JSON.stringify(request)}`, Math.max(0, Math.min(cacheMs, 60000)), fallback, async () => {
      const payload = await requestJson(HOTEL_RATES_ENDPOINT, { method: 'POST', body: JSON.stringify({ latitude: request.coordinates[1], longitude: request.coordinates[0], radius: Math.round(request.radiusKm * 1000),
        checkin: request.checkin, checkout: request.checkout, currency: 'EUR', guestNationality: request.guestNationality, occupancies: request.occupancies, limit: MAX_HOTELS, maxRatesPerHotel: MAX_OFFERS, includeHotelData: true, timeout: 6 }) });
      if (!ownObject(payload) || !Array.isArray(payload.data) || payload.data.length > 100 || payload.hotels !== undefined && !Array.isArray(payload.hotels) || environment === 'production' && payload.sandbox === true || environment === 'sandbox' && payload.sandbox === false) throw new Error('hotel-provider-format');
      const metadata = new Map((payload.hotels ?? []).slice(0, 100).filter(item => ownObject(item) && id(item.id)).map(item => [item.id, item]));
      const hotels = []; const seen = new Set(); let truncated = payload.data.length > MAX_HOTELS;
      for (const row of payload.data) {
        if (!ownObject(row) || !id(row.hotelId) || seen.has(row.hotelId) || !Array.isArray(row.roomTypes)) continue;
        seen.add(row.hotelId); const offers = []; const seenOffers = new Set();
        for (const raw of row.roomTypes.slice(0, 100)) { const item = offer(raw, request, environment === 'sandbox'); if (!item || seenOffers.has(item.id)) continue; seenOffers.add(item.id); if (offers.length < MAX_OFFERS) offers.push(item); else truncated = true; }
        if (!offers.length) continue;
        offers.sort((a, b) => (a.price.totalCents ?? Infinity) - (b.price.totalCents ?? Infinity));
        hotels.push({ ...hotelMetadata(metadata.get(row.hotelId) ?? row.hotel, row.hotelId), offers, sandbox: environment === 'sandbox' });
        if (hotels.length === MAX_HOTELS) break;
      }
      return { ...fallback, status: hotels.length ? 'ready' : 'no-data', hotels, recommendation: recommendation(hotels), fetchedAt: new Date(now()).toISOString(), truncated };
    });
  }
  async function detail(input) {
    if (!ownObject(input) || Object.keys(input).some(key => key !== 'hotelId') || !id(input.hotelId)) invalid(['hotelId'], 'Provide a valid provider hotel ID.');
    const fallback = { ...base(), sourceUrl: HOTEL_DETAILS_SOURCE, hotel: null, disclosure: 'Supplier-reported hotel metadata. Contact availability and image rights must be verified; no booking is created.' };
    if (!enabled) return { ...fallback, status: disabledStatus };
    return cachedCall(`detail:${input.hotelId}`, 3600000, fallback, async () => {
      const url = new URL(HOTEL_DETAILS_ENDPOINT); url.searchParams.set('hotelId', input.hotelId); url.searchParams.set('timeout', '4');
      const payload = await requestJson(url.href, { method: 'GET' });
      if (!ownObject(payload?.data) || payload.data.id !== input.hotelId) throw new Error('hotel-details-format');
      const hotel = hotelMetadata(payload.data, input.hotelId);
      const suppliedPhone = text(payload.data.phone); const phone = suppliedPhone.replace(/[\s().-]/g, '');
      if (/^\+[1-9]\d{6,14}$/.test(phone)) { hotel.phone = phone; hotel.phoneSource = { url: HOTEL_DETAILS_SOURCE, verifiedAt: new Date(now()).toISOString().slice(0, 10), provider: 'Nuitee Connect hotel metadata', verification: 'provider-reported' }; }
      return { ...fallback, status: 'ready', hotel, fetchedAt: new Date(now()).toISOString() };
    });
  }
  return { query, detail, capabilities };
}
