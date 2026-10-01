import { normalizeTripStops } from './trip-stops.mjs';

const METRICS = ['distanceMeters', 'durationSeconds'];

function plainRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
}

function safeMetric(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

function validMetrics(value, exact = false) {
  if (!plainRecord(value) || !METRICS.every(key => Object.hasOwn(value, key) && safeMetric(value[key]))) return false;
  if (!exact) return true;
  const keys = Reflect.ownKeys(value);
  return keys.length === METRICS.length && keys.every(key => typeof key === 'string' && METRICS.includes(key));
}

function denseLegs(value) {
  return Array.isArray(value) && Reflect.ownKeys(value).length === value.length + 1 && Reflect.ownKeys(value).every(key => key === 'length' || typeof key === 'string' && /^(?:0|[1-9]\d*)$/.test(key) && Number(key) < value.length);
}

/**
 * Each planned break or stay is a potential pause boundary, not evidence of rest.
 * Provider driving estimates do not establish safe driving time, traffic or arrival time.
 * The caller must establish that route legs belong to the exact ordered trip points.
 * @param {any} route
 * @param {any} stops
 * @param {{maxContinuousDrivingMinutes?:number}} options
 */
export function assessDrivingStretches(route, stops, { maxContinuousDrivingMinutes = 120 } = {}) {
  const unknown = { status: 'unknown', stretches: [] };
  if (![90, 120, 150].includes(maxContinuousDrivingMinutes) || !validMetrics(route)) return unknown;
  let normalized;
  try { normalized = normalizeTripStops(stops); } catch { return unknown; }

  let legs;
  if (!Object.hasOwn(route, 'legs')) {
    if (normalized.length !== 0) return unknown;
    legs = [{ distanceMeters: route.distanceMeters, durationSeconds: route.durationSeconds }];
  } else {
    if (!denseLegs(route.legs)) return unknown;
    if (route.legs.length === 0 && normalized.length === 0) legs = [{ distanceMeters: route.distanceMeters, durationSeconds: route.durationSeconds }];
    else {
      if (route.legs.length !== normalized.length + 1 || !route.legs.every(value => validMetrics(value, true))) return unknown;
      let distanceMeters = 0; let durationSeconds = 0;
      for (const value of route.legs) {
        if (value.distanceMeters > Number.MAX_SAFE_INTEGER - distanceMeters || value.durationSeconds > Number.MAX_SAFE_INTEGER - durationSeconds) return unknown;
        distanceMeters += value.distanceMeters; durationSeconds += value.durationSeconds;
        if (!safeMetric(distanceMeters) || !safeMetric(durationSeconds)) return unknown;
      }
      // Rounded whole-route and individual-leg metrics may differ by one unit per leg.
      if (Math.abs(route.distanceMeters - distanceMeters) > route.legs.length || Math.abs(route.durationSeconds - durationSeconds) > route.legs.length) return unknown;
      legs = route.legs;
    }
  }

  const limitSeconds = maxContinuousDrivingMinutes * 60;
  return { status: 'estimated', limitSeconds, stretches: legs.map((value, index) => ({
    index, stopId: normalized[index]?.id ?? null,
    distanceMeters: value.distanceMeters, durationSeconds: value.durationSeconds,
    withinLimit: value.durationSeconds <= limitSeconds,
    additionalPausesNeeded: Math.max(0, Math.ceil(value.durationSeconds / limitSeconds) - 1),
  })) };
}
