// The two outside services: live positions (through the relay) and routes (adsbdb.com).

const HOUR = 3_600_000;

export async function fetchAircraft(url, fetchImpl = fetch) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    const error = new Error(`Flight data source returned ${res.status}`);
    error.retryAfterSeconds = Number(res.headers.get('retry-after')) || 0;
    throw error;
  }
  const body = await res.json();
  if (!Array.isArray(body?.ac)) throw new Error('Flight data source sent an unexpected response');
  return body.ac;
}

function airport(a) {
  if (!a || !Number.isFinite(a.latitude) || !Number.isFinite(a.longitude)) return null;
  return {
    code: a.iata_code || a.icao_code,
    ...(a.icao_code && { icao: a.icao_code }),
    ...(a.country_name && { country: a.country_name }),
    city: a.municipality || a.name,
    lat: a.latitude,
    lon: a.longitude,
  };
}

export function createRouteLookup({ fetchImpl = fetch, now = Date.now } = {}) {
  const cache = new Map();
  const remember = (callsign, route, ttl) => {
    cache.set(callsign, { route, expires: now() + ttl });
    return route;
  };

  return async function lookupRoute(callsign) {
    const hit = cache.get(callsign);
    if (hit && hit.expires > now()) return hit.route;
    try {
      const res = await fetchImpl(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(callsign)}`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (res.status === 404) return remember(callsign, null, HOUR);
      if (!res.ok) return remember(callsign, hit?.route ?? null, HOUR / 12);
      const found = (await res.json())?.response?.flightroute;
      const origin = airport(found?.origin);
      const destination = airport(found?.destination);
      return remember(callsign, origin && destination ? { origin, destination } : null, 6 * HOUR);
    } catch {
      return remember(callsign, hit?.route ?? null, HOUR / 12);
    }
  };
}
