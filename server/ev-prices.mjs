import { createHash } from 'node:crypto';
import { open } from 'node:fs/promises';
import path from 'node:path';

export const EV_PRICE_ENDPOINT = 'https://api.chargeprice.app/v1/charge_prices';
export const EV_PRICE_SOURCE = 'https://chargeprice.github.io/chargeprice-api-docs/api/v1/charge_prices/';
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const PLUGS = ['ccs', 'type2', 'chademo', 'schuko', 'type1', 'type3', 'tesla_ccs', 'tesla_suc', 'ccs1', 'nacs'];
const safeText = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 300) : '';
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100000 ? Math.round((value + Number.EPSILON * Math.max(1, Math.abs(value))) * 100) : null;
const number = (value, max) => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= max ? value : null;
const boolean = value => typeof value === 'boolean' ? value : null;
function safeUrl(value) { try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && url.href.length <= 1000 ? url.href : null; } catch { return null; } }
function validPoint(value) { return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90 && !(value[0] === 0 && value[1] === 0); }
function validDate(value, now) { return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(Date.parse(value)).toISOString().slice(0, 10) === value && Date.parse(value) <= now; }
function validateRequest(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !['stationId', 'vehicleId', 'socStart', 'socEnd', 'startTimeMinutes', 'tariffIds', 'maxMonthlyFees', 'language'].includes(key))) throw new Error('invalid-ev-price-query');
  const missing = ['stationId', 'vehicleId', 'socStart', 'socEnd', 'startTimeMinutes'].filter(key => input[key] === undefined || input[key] === null || input[key] === '');
  if (missing.length) return { missing };
  if (typeof input.stationId !== 'string' || !/^[a-zA-Z0-9_.:-]{1,200}$/.test(input.stationId) || typeof input.vehicleId !== 'string' || !UUID.test(input.vehicleId) || !Number.isFinite(input.socStart) || !Number.isFinite(input.socEnd) || input.socStart < 0 || input.socEnd > 100 || input.socStart >= input.socEnd || !Number.isInteger(input.startTimeMinutes) || input.startTimeMinutes < 0 || input.startTimeMinutes > 1439) throw new Error('invalid-ev-price-session');
  const tariffIds = input.tariffIds ?? [];
  if (!Array.isArray(tariffIds) || tariffIds.length > 20 || tariffIds.some(value => typeof value !== 'string' || !UUID.test(value)) || new Set(tariffIds).size !== tariffIds.length) throw new Error('invalid-ev-price-tariffs');
  const maxMonthlyFees = input.maxMonthlyFees ?? 0; const language = input.language ?? 'en';
  if (!Number.isFinite(maxMonthlyFees) || maxMonthlyFees < 0 || maxMonthlyFees > 1000 || !['en', 'fr'].includes(language)) throw new Error('invalid-ev-price-options');
  return { stationId: input.stationId, vehicleId: input.vehicleId, socStart: input.socStart, socEnd: input.socEnd, startTimeMinutes: input.startTimeMinutes, tariffIds: tariffIds.slice().sort(), maxMonthlyFees, language };
}
async function readMapping(filename) {
  const file = await open(filename, 'r');
  try {
    const stats = await file.stat(); if (!stats.isFile() || stats.size > 131072) throw new Error('map-size');
    const buffer = Buffer.alloc(131073); const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    if (bytesRead > 131072) throw new Error('map-size');
    const payload = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8'));
    if (payload.version !== 1 || !payload.stations || typeof payload.stations !== 'object' || Array.isArray(payload.stations) || Object.keys(payload.stations).length > 200) throw new Error('map-format');
    return payload.stations;
  } finally { await file.close(); }
}
async function boundedJson(response) {
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > 1048576) throw new Error('provider-response');
  const reader = response.body.getReader(); const chunks = []; let size = 0;
  try { while (true) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 1048576) throw new Error('provider-size'); chunks.push(value); } }
  catch (error) { await reader.cancel().catch(() => {}); throw error; }
  const buffer = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(buffer));
}
function validMapping(mapping, now) {
  if (!mapping || typeof mapping !== 'object' || !validPoint(mapping.coordinates) || typeof mapping.network !== 'string' || !UUID.test(mapping.network) || typeof mapping.country !== 'string' || !/^[A-Z]{2}$/.test(mapping.country) || !safeUrl(mapping.sourceUrl) || !validDate(mapping.verifiedAt, now) || !Array.isArray(mapping.chargePoints) || mapping.chargePoints.length < 1 || mapping.chargePoints.length > 20) return false;
  return mapping.chargePoints.every(point => point && PLUGS.includes(point.plug) && number(point.powerKw, 1500) !== null);
}
function normalizeOffers(payload, mapping, request, observedAt) {
  if (!Array.isArray(payload.data) || payload.data.length > 100 || payload.errors) throw new Error('provider-schema');
  const metaPoints = Array.isArray(payload.meta?.charge_points) ? payload.meta.charge_points.slice(0, 20) : [];
  return payload.data.flatMap(resource => {
    const tariffId = resource?.relationships?.tariff?.data?.id; const attrs = resource?.attributes;
    if (resource?.type !== 'charge_price' || typeof tariffId !== 'string' || !UUID.test(tariffId) || !attrs || !Array.isArray(attrs.charge_point_prices) || attrs.charge_point_prices.length > 40 || request.tariffIds.length && !request.tariffIds.includes(tariffId)) return [];
    const eur = attrs.currency === 'EUR'; const monthlyFeeCents = eur ? amount(attrs.total_monthly_fee) : null; const monthlyMinSpendCents = eur ? amount(attrs.monthly_min_sales) : null;
    const directPayment = boolean(attrs.direct_payment); const providerCustomerOnly = attrs.provider_customer_tariff === true || attrs.provider_customer_only === true ? true : attrs.provider_customer_tariff === false || attrs.provider_customer_only === false ? false : null;
    const tags = Array.isArray(attrs.tags) ? attrs.tags.slice(0, 12).map(tag => ({ kind: ['info', 'alert', 'lock', 'star'].includes(tag?.kind) ? tag.kind : 'info', text: safeText(tag?.text), url: safeUrl(tag?.url) })) : [];
    const eligibility = request.tariffIds.includes(tariffId) ? 'selected-tariff-needs-confirmation' : directPayment === true && providerCustomerOnly === false && monthlyFeeCents === 0 && monthlyMinSpendCents === 0 && !tags.some(tag => ['lock', 'alert'].includes(tag.kind)) ? 'reported-direct-payment' : 'registration-or-membership-needs-confirmation';
    const pointEstimates = attrs.charge_point_prices.flatMap(point => {
      if (!mapping.chargePoints.some(mapped => point?.plug === mapped.plug && point?.power === mapped.powerKw)) return [];
      const meta = metaPoints.find(value => value?.plug === point.plug && value?.power === point.power);
      const durationMinutes = number(meta?.duration, 1440); const energyKwh = number(meta?.energy, 500);
      const noPriceReason = safeText(point.no_price_reason) || null;
      const isAveragePrice = boolean(point.is_average_price);
      const sessionCents = eur && attrs.start_time === request.startTimeMinutes && isAveragePrice === false && durationMinutes !== null && energyKwh !== null && !noPriceReason ? amount(point.price) : null;
      const priceDistribution = Object.fromEntries(['session', 'kwh', 'minute'].flatMap(dimension => {
        const share = point.price_distribution?.[dimension]; return typeof share === 'number' && Number.isFinite(share) && share >= 0 && share <= 1 ? [[dimension, share]] : [];
      }));
      return [{ plug: point.plug, powerKw: point.power, sessionCents, energyKwh, durationMinutes, priceDistribution,
        blockingFeeStartMinutes: Number.isInteger(point.blocking_fee_start) && point.blocking_fee_start >= 0 && point.blocking_fee_start <= 10080 ? point.blocking_fee_start : null,
        isAveragePrice, noPriceReason, estimateComplete: false, sessionEstimateAvailable: sessionCents !== null, feesComplete: false }];
    });
    if (!pointEstimates.length) return [];
    return [{ tariffId, provider: safeText(attrs.provider) || null, name: safeText(attrs.tariff_name) || null, currency: eur ? 'EUR' : null,
      pointEstimates, monthlyFeeCents, monthlyMinSpendCents, directPayment, cardPayment: boolean(attrs.is_card_payment), providerCustomerOnly,
      roaming: boolean(attrs.is_roaming), flatRate: boolean(attrs.flat_rate), eligibility, tags, startTimeMinutes: Number.isInteger(attrs.start_time) && attrs.start_time >= 0 && attrs.start_time <= 1439 ? attrs.start_time : null,
      sourceUrl: safeUrl(attrs.url) ?? EV_PRICE_SOURCE, observedAt, estimateComplete: false, feesComplete: false }];
  }).slice(0, 40);
}

/**
 * Credential and application-specific commercial consent are required; no demo keys.
 * @param {{env?: Record<string,string|undefined>,fetchImpl?:typeof fetch,now?:()=>number,budget?:{reserve:(service:string)=>Promise<boolean>},timeoutMs?:number,cacheMs?:number}} options
 */
export function createEvPriceProvider({ env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(), budget, timeoutMs = 8000, cacheMs = 600000 } = {}) {
  const rawKey = env.TRIP_CHARGEPRICE_KEY; const key = typeof rawKey === 'string' && /^[\x21-\x7e]{8,2048}$/.test(rawKey) ? rawKey : null;
  const enabled = env.TRIP_EV_PRICES_ENABLED === 'true'; const commercialApproved = env.TRIP_CHARGEPRICE_COMMERCIAL_APPROVED === 'true';
  const mappingApproved = env.TRIP_CHARGEPRICE_MAPPING_APPROVED === 'true'; const cacheApproved = env.TRIP_CHARGEPRICE_CACHE_APPROVED === 'true';
  const mapPath = typeof env.TRIP_CHARGEPRICE_STATION_MAP_FILE === 'string' && path.isAbsolute(env.TRIP_CHARGEPRICE_STATION_MAP_FILE) ? env.TRIP_CHARGEPRICE_STATION_MAP_FILE : null;
  const budgetReady = Boolean(budget && typeof budget.reserve === 'function'); const cache = new Map(); const pending = new Map();
  let mappingCache = null; let mappingPending = null;
  function capabilities() { return { provider: 'chargeprice', enabled, commercialApproved, mappingApproved, cacheApproved, credentialConfigured: Boolean(key), mappingConfigured: Boolean(mapPath), budgetControlled: budgetReady,
    configured: Boolean(enabled && commercialApproved && mappingApproved && key && mapPath && budgetReady), quoteKind: 'provider-session-estimate', sourceUrl: EV_PRICE_SOURCE }; }
  async function mappings() {
    if (!mapPath) return null;
    if (cacheApproved && mappingCache && now() - mappingCache.at < 300000) return mappingCache.data;
    if (mappingPending) return mappingPending;
    mappingPending = Promise.resolve().then(async () => {
      try { const data = await readMapping(mapPath); if (cacheApproved) mappingCache = { at: now(), data }; return data; }
      catch { if (cacheApproved) mappingCache = { at: now(), data: null }; return null; }
      finally { mappingPending = null; }
    }); return mappingPending;
  }
  async function query(input, expectedCoordinates=undefined) {
    const request = validateRequest(input);
    const base = { provider: 'chargeprice', quoteKind: 'provider-session-estimate', offers: [], sourceUrl: EV_PRICE_SOURCE, observedAt: null, fromCache: false, estimateComplete: false,
      disclosure: 'Estimated charging-session prices for a verified mapped station, specified vehicle, battery range and local start time. Tariff eligibility, subscription/minimum-spend fees, parking, idle fees and final billing require confirmation. No automatic cheapest tariff is chosen.' };
    if ('missing' in request) return { ...base, status: 'needs-input', missingFields: request.missing, configured: capabilities().configured };
    if (!enabled || !budgetReady) return { ...base, status: 'disabled', configured: false };
    if (!commercialApproved) return { ...base, status: 'commercial-approval-required', configured: false };
    if (!mappingApproved) return { ...base, status: 'mapping-approval-required', configured: false };
    if (!key) return { ...base, status: 'not-configured', configured: false };
    const mapping = (await mappings())?.[request.stationId];
    if (!validMapping(mapping, now()) || expectedCoordinates !== undefined && (!validPoint(expectedCoordinates) || !mapping.coordinates.every((value,index) => value === expectedCoordinates[index]))) return { ...base, status: 'unmapped', configured: capabilities().configured, stationId: request.stationId };
    const cacheKey = createHash('sha256').update(JSON.stringify({ request, mapping })).digest('hex'); const cached = cache.get(cacheKey);
    if (cacheApproved && cached && now() - cached.at < Math.min(Math.max(cacheMs, 300000), 900000)) return { ...cached.data, fromCache: true };
    if (pending.has(cacheKey)) return pending.get(cacheKey);
    if (pending.size >= 2) return { ...base, status: 'busy', configured: true };
    const task = Promise.resolve().then(async () => {
      try {
        if (await budget.reserve('ev') !== true) return { ...base, status: 'budget-exhausted', configured: true };
        const body = { data: { type: 'charge_price_request', attributes: { data_adapter: 'chargeprice', station: { longitude: mapping.coordinates[0], latitude: mapping.coordinates[1], country: mapping.country, network: mapping.network,
          charge_points: mapping.chargePoints.map(point => ({ plug: point.plug, power: point.powerKw })) }, options: { battery_range: [request.socStart, request.socEnd], currency: 'EUR', start_time: request.startTimeMinutes,
          max_monthly_fees: request.maxMonthlyFees, provider_customer_tariffs: false, foreign_tariffs: false, show_price_unavailable: true, show_all_brand_restricted_tariffs: false, average_prices: false } }, relationships: { vehicle: { data: { id: request.vehicleId, type: 'car' } },
          ...(request.tariffIds.length ? { tariffs: { data: request.tariffIds.map(id => ({ id, type: 'tariff' })), meta: { include: 'filter' } } } : {}) } } };
        const response = await fetchImpl(EV_PRICE_ENDPOINT, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(timeoutMs), headers: { 'API-Key': key, 'content-type': 'application/json', accept: 'application/json', 'Accept-Language': request.language }, body: JSON.stringify(body) });
        const payload = await boundedJson(response); const observedAt = new Date(now()).toISOString();
        const offers = normalizeOffers(payload, mapping, request, observedAt);
        const data = { ...base, status: offers.length ? offers.some(offer => offer.pointEstimates.some(point => point.sessionCents !== null)) ? 'ready' : 'unknown' : 'no-data', configured: true, offers, observedAt,
          stationId: request.stationId, stationMappingSourceUrl: mapping.sourceUrl, stationMappingVerifiedAt: mapping.verifiedAt, vehicleId: request.vehicleId, socStart: request.socStart, socEnd: request.socEnd, startTimeMinutes: request.startTimeMinutes,
          truncated: payload.data.length > offers.length };
        if (cacheApproved) { if (cache.size >= 32) cache.delete(cache.keys().next().value); cache.set(cacheKey, { at: now(), data }); } return data;
      } catch { return { ...base, status: 'unavailable', configured: true }; }
      finally { pending.delete(cacheKey); }
    }); pending.set(cacheKey, task); return task;
  }
  return { query, capabilities };
}
