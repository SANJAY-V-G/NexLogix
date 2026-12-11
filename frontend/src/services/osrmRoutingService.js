/**
 * osrmRoutingService.js
 * Road-snapped routing and stop optimization via OSRM (Open Source Routing Machine)
 * with in-memory caching, Haversine fallback, and smooth path interpolation for vehicle animation.
 */

const OSRM_BASE = import.meta.env.VITE_OSRM_BASE_URL || 'https://router.project-osrm.org';
const routeCache = new Map();

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a, b) {
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function buildCacheKey(prefix, waypoints) {
  return `${prefix}:${waypoints.map((w) => `${w.lat.toFixed(4)},${w.lng.toFixed(4)}`).join('|')}`;
}

function buildFallbackRoute(waypoints) {
  const coordinates = waypoints.map((w) => [w.lat, w.lng]);
  const avgUrbanSpeedKmh = 32;
  const legDurationsMin = [];
  let totalKm = 0;
  for (let i = 1; i < waypoints.length; i++) {
    // Multiply straight-line distance by urban road factor (1.28)
    const segKm = haversineKm(waypoints[i - 1], waypoints[i]) * 1.28;
    totalKm += segKm;
    legDurationsMin.push(Math.max(2, Math.round((segKm / avgUrbanSpeedKmh) * 60 + 2.5)));
  }
  const durationMin = Math.max(5, legDurationsMin.reduce((acc, m) => acc + m, 0));
  return {
    coordinates,
    distanceKm: Number(totalKm.toFixed(1)),
    durationMin,
    legDurationsMin,
    isLiveOsrm: false
  };
}

/**
 * Fetch a road-snapped driving route across ordered waypoints via OSRM.
 * @param {Array<{ lat: number, lng: number }>} waypoints
 * @returns {Promise<{ coordinates: Array<[number, number]>, distanceKm: number, durationMin: number, isLiveOsrm: boolean }>}
 */
export async function fetchOsrmRoute(waypoints = []) {
  const valid = waypoints.filter((w) => Number.isFinite(w?.lat) && Number.isFinite(w?.lng));
  if (valid.length < 2) {
    return {
      coordinates: valid.map((w) => [w.lat, w.lng]),
      distanceKm: 0,
      durationMin: 0,
      isLiveOsrm: false
    };
  }

  const cacheKey = buildCacheKey('route', valid);
  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey);
  }

  const coordsParam = valid.map((w) => `${w.lng},${w.lat}`).join(';');
  const url = `${OSRM_BASE}/route/v1/driving/${coordsParam}?overview=full&geometries=geojson&steps=false`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`OSRM HTTP ${response.status}`);

    const data = await response.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) {
      throw new Error('OSRM returned empty route geometry');
    }

    const coordinates = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const distanceKm = Number(((route.distance || 0) / 1000).toFixed(1));
    // Add realistic urban stop dwell time (~2 min per stop) on top of OSRM drive time
    const legDurationsMin = Array.isArray(route.legs)
      ? route.legs.map((leg) => Math.max(2, Math.round((leg.duration || 0) / 60) + 2))
      : [];
    const driveMinutes = Math.round((route.duration || 0) / 60);
    const result = {
      coordinates,
      distanceKm,
      durationMin: Math.max(5, driveMinutes + Math.max(0, valid.length - 1) * 2),
      legDurationsMin,
      isLiveOsrm: true
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch {
    clearTimeout(timeout);
    const fallback = buildFallbackRoute(valid);
    return fallback;
  }
}

/**
 * Fetch an optimized TSP stop sequence from OSRM Trip API (fixing start hub as first waypoint).
 * @param {Array<{ lat: number, lng: number }>} waypoints
 */
export async function fetchOsrmOptimizedTrip(waypoints = []) {
  const valid = waypoints.filter((w) => Number.isFinite(w?.lat) && Number.isFinite(w?.lng));
  if (valid.length < 3) {
    const route = await fetchOsrmRoute(valid);
    return { ...route, waypointOrder: valid.map((_, idx) => idx) };
  }

  const cacheKey = buildCacheKey('trip', valid);
  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey);
  }

  const coordsParam = valid.map((w) => `${w.lng},${w.lat}`).join(';');
  const url = `${OSRM_BASE}/trip/v1/driving/${coordsParam}?source=first&roundtrip=false&overview=full&geometries=geojson`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeout);
    if (!response.ok) throw new Error(`OSRM Trip HTTP ${response.status}`);

    const data = await response.json();
    const trip = data?.trips?.[0];
    if (!trip?.geometry?.coordinates?.length) {
      throw new Error('OSRM returned empty trip geometry');
    }

    const coordinates = trip.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const distanceKm = Number(((trip.distance || 0) / 1000).toFixed(1));
    const legDurationsMin = Array.isArray(trip.legs)
      ? trip.legs.map((leg) => Math.max(2, Math.round((leg.duration || 0) / 60) + 2))
      : [];
    const driveMinutes = Math.round((trip.duration || 0) / 60);
    const waypointOrder = Array.isArray(data.waypoints)
      ? data.waypoints
        .map((wp, inputIdx) => ({ inputIdx, order: wp.waypoint_index ?? inputIdx }))
        .sort((a, b) => a.order - b.order)
        .map((x) => x.inputIdx)
      : valid.map((_, idx) => idx);

    const result = {
      coordinates,
      distanceKm,
      durationMin: Math.max(5, driveMinutes + Math.max(0, valid.length - 1) * 2),
      legDurationsMin,
      waypointOrder,
      isLiveOsrm: true
    };
    routeCache.set(cacheKey, result);
    return result;
  } catch {
    clearTimeout(timeout);
    const fallback = buildFallbackRoute(valid);
    return { ...fallback, waypointOrder: valid.map((_, idx) => idx) };
  }
}

/**
 * Format duration in minutes as "Xh Ym".
 * @param {number} minutes
 */
export function formatMinutesToDuration(minutes) {
  const safe = Math.max(0, Math.round(minutes || 0));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs <= 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

/**
 * Interpolate a position and heading angle along a Leaflet [lat, lng] polyline for progress in [0, 1].
 * @param {Array<[number, number]>} coordinates
 * @param {number} progress
 */
export function interpolateAlongPath(coordinates, progress) {
  if (!coordinates || coordinates.length === 0) return null;
  if (coordinates.length === 1) {
    return { lat: coordinates[0][0], lng: coordinates[0][1], bearingDeg: 0 };
  }

  const clamped = Math.max(0, Math.min(1, progress));
  const segLengths = [];
  let totalLen = 0;

  for (let i = 1; i < coordinates.length; i++) {
    const [lat1, lng1] = coordinates[i - 1];
    const [lat2, lng2] = coordinates[i];
    const len = Math.hypot(lat2 - lat1, lng2 - lng1);
    segLengths.push(len);
    totalLen += len;
  }

  if (totalLen === 0) {
    return { lat: coordinates[0][0], lng: coordinates[0][1], bearingDeg: 0 };
  }

  const targetDist = clamped * totalLen;
  let accumulated = 0;

  for (let i = 0; i < segLengths.length; i++) {
    const segLen = segLengths[i];
    if (accumulated + segLen >= targetDist || i === segLengths.length - 1) {
      const [lat1, lng1] = coordinates[i];
      const [lat2, lng2] = coordinates[i + 1];
      const localT = segLen > 0 ? Math.max(0, Math.min(1, (targetDist - accumulated) / segLen)) : 0;
      const lat = lat1 + (lat2 - lat1) * localT;
      const lng = lng1 + (lng2 - lng1) * localT;
      const bearingDeg = (Math.atan2(lng2 - lng1, lat2 - lat1) * 180) / Math.PI;
      return { lat, lng, bearingDeg };
    }
    accumulated += segLen;
  }

  const last = coordinates[coordinates.length - 1];
  return { lat: last[0], lng: last[1], bearingDeg: 0 };
}
