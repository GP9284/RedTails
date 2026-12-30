// Turns raw ADS-B records into the Virgin Atlantic flights the app shows.
import { bearing, distanceKm } from './geo.js';

export const AIRCRAFT_TYPES = {
  A35K: 'Airbus A350-1000',
  A339: 'Airbus A330neo',
  A333: 'Airbus A330-300',
  B789: 'Boeing 787-9',
};

const MINUTE = 60_000;
const OUT_OF_RANGE_AFTER = 3 * MINUTE;
const KEEP_AT_MOST = 5 * 60 * MINUTE;
// The position feed has no departure or arrival times, so they are estimated with these.
const TYPICAL_KMH = 830;
const DETOUR = 1.03; // flights go a little further than the great circle

const clean = (s) => (typeof s === 'string' ? s.trim().toUpperCase() : '');
const num = (v) => (Number.isFinite(v) ? v : null);

/** VIR is Virgin Atlantic's ICAO code, e.g. VIR3 or VIR24M. */
export const isVirginCallsign = (callsign) => /^VIR\d[0-9A-Z]*$/.test(clean(callsign));

/** VIR3 is flight VS3. Letter-suffixed ATC callsigns have no reliable flight number. */
export function flightNumber(callsign) {
  const match = /^VIR0*([1-9]\d{0,3})$/.exec(clean(callsign));
  return match ? `VS${match[1]}` : null;
}

function position(ac) {
  if (Number.isFinite(ac.lat) && Number.isFinite(ac.lon)) {
    return { lat: ac.lat, lon: ac.lon, age: num(ac.seen_pos) ?? 0 };
  }
  const last = ac.lastPosition;
  if (last && Number.isFinite(last.lat) && Number.isFinite(last.lon)) {
    return { lat: last.lat, lon: last.lon, age: num(last.seen_pos) ?? 0 };
  }
  return null;
}

function toRecord(ac, callsign, now, previous) {
  const pos = position(ac);
  // Some planes are heard without saying where they are. An earlier position is kept, and a flying plane
  // that never had one is still listed, without a position.
  if (!pos && previous && previous.lat !== null) return previous;
  if (!pos && !Number.isFinite(ac.alt_baro)) return previous ?? null;
  const onGround = ac.alt_baro === 'ground';
  const seenAt = now - (pos?.age ?? num(ac.seen) ?? 0) * 1000;
  // Only a take-off seen happening counts: on the ground a moment ago, in the air now.
  const justLeft = previous?.onGround && !onGround && seenAt - previous.seenAt < 5 * MINUTE;
  return {
    hex: ac.hex,
    callsign,
    flightNumber: flightNumber(callsign),
    registration: ac.r ?? previous?.registration ?? null,
    type: ac.t ?? previous?.type ?? null,
    lat: pos?.lat ?? null,
    lon: pos?.lon ?? null,
    onGround,
    altitudeFt: onGround ? 0 : num(ac.alt_baro) ?? num(ac.alt_geom),
    speedKt: num(ac.gs),
    track: num(ac.track) ?? num(ac.true_heading) ?? previous?.track ?? null,
    verticalRate: num(ac.baro_rate) ?? num(ac.geom_rate),
    seenAt,
    tookOffAt: onGround ? null : justLeft ? seenAt : previous?.tookOffAt ?? null,
  };
}

/** True unless the aircraft's position or heading contradicts the listed route. */
export function routeFits(plane, route) {
  const total = distanceKm(route.origin, route.destination);
  const flown = distanceKm(route.origin, plane);
  const left = distanceKm(plane, route.destination);
  if (flown + left > total * 1.25 + 300) return false;
  // Catches a route listed the wrong way round, away from airport manoeuvring.
  if (plane.track !== null && flown > 400 && left > 400) {
    const off = Math.abs(((bearing(plane, route.destination) - plane.track + 540) % 360) - 180);
    if (off > 100) return false;
  }
  return true;
}

export function statusOf(flight) {
  if (flight.outOfRange) return 'Out of range';
  if (flight.onGround) return 'On the ground';
  if (flight.verticalRate > 300) return 'Climbing';
  if (flight.verticalRate < -300) return 'Descending';
  return flight.altitudeFt >= 20_000 ? 'Cruising' : 'In the air';
}

/** Minutes to fly one end of the route, with a few extra for the climb or the approach. */
const legMinutes = (km, kmh, extraAtMost, kmPerExtra) =>
  ((km * DETOUR) / kmh) * 60 + Math.min(extraAtMost, km / kmPerExtra);

export function withRoute(flight, route) {
  const unknown = { ...flight, route: null, progress: null, minutesToGo: null, takeoffAt: null, landingAt: null };
  if (!route) return unknown;
  // Without a position there is nothing to check the route against, or to time the flight from.
  if (flight.lat === null) return { ...unknown, route };
  if (!routeFits(flight, route)) return unknown;
  const flown = distanceKm(route.origin, flight);
  const left = distanceKm(flight, route.destination);
  const result = { ...unknown, route, progress: flown + left > 0 ? flown / (flown + left) : 0 };
  if (flight.onGround || !(flight.speedKt > 120)) return result;

  // At cruise the ground speed reflects the wind along the way. Lower down it says little.
  const kmh = flight.altitudeFt >= 25_000 && flight.speedKt > 300 ? flight.speedKt * 1.852 : TYPICAL_KMH;
  const after = legMinutes(left, kmh, 15, 20);
  result.takeoffAt = flight.tookOffAt ?? flight.seenAt - legMinutes(flown, kmh, 10, 30) * MINUTE;
  result.landingAt = flight.seenAt + after * MINUTE;
  if (!flight.outOfRange) result.minutesToGo = Math.max(5, Math.round(after / 5) * 5);
  return result;
}

/**
 * Remembers aircraft after they leave receiver coverage (mostly mid-ocean),
 * so they stay listed with their last known position.
 */
export class Tracker {
  #aircraft = new Map();
  #routes = new Map();

  /** `saved` is what `save()` returned last time. */
  constructor(saved = []) {
    for (const { record, route } of Array.isArray(saved) ? saved : []) {
      if (!record?.hex || !isVirginCallsign(record.callsign)) continue;
      this.#aircraft.set(record.hex, record);
      if (route) this.#routes.set(record.callsign, route);
    }
  }

  save() {
    return [...this.#aircraft.values()].map((record) => ({ record, route: this.#routes.get(record.callsign) ?? null }));
  }

  update(rawAircraft, now) {
    const present = new Set();
    for (const ac of rawAircraft) {
      if (!ac?.hex) continue;
      const previous = this.#aircraft.get(ac.hex);
      const callsign = clean(ac.flight) || previous?.callsign;
      if (!isVirginCallsign(callsign)) {
        if (clean(ac.flight)) this.#aircraft.delete(ac.hex);
        continue;
      }
      const sameFlight = previous?.callsign === callsign ? previous : undefined;
      const record = toRecord(ac, callsign, now, sameFlight);
      if (!record) continue;
      this.#aircraft.set(ac.hex, record);
      present.add(ac.hex);
    }

    for (const [hex, record] of this.#aircraft) {
      if (!present.has(hex) && this.#finished(record, now)) this.#aircraft.delete(hex);
    }

    return [...this.#aircraft.values()].map((r) => ({ ...r, outOfRange: now - r.seenAt > OUT_OF_RANGE_AFTER }));
  }

  /** A relay that remembers planes goes on listing them. True once one has clearly landed. */
  landed(record, now) {
    return now - record.seenAt > OUT_OF_RANGE_AFTER && this.#finished(record, now);
  }

  /** Route for each callsign, used to decide when a vanished flight has landed. */
  setRoute(callsign, route) {
    this.#routes.set(callsign, route ?? this.#routes.get(callsign) ?? null);
  }

  #finished(record, now) {
    const age = now - record.seenAt;
    if (age > KEEP_AT_MOST) return true;
    if (record.onGround || record.lat === null) return age > 10 * MINUTE;
    const route = this.#routes.get(record.callsign);
    if (!route || !routeFits(record, route)) return age > 60 * MINUTE;
    const left = distanceKm(record, route.destination);
    if (record.altitudeFt < 10_000 && left < 80) return age > 5 * MINUTE;
    const minutesToLand = (left / (Math.max(record.speedKt ?? 0, 300) * 1.852)) * 60;
    return age > (minutesToLand + 45) * MINUTE;
  }
}

/** Fresh airborne flights first (soonest arrival at the top), then out of range, then on the ground. */
export function sortFlights(flights) {
  const group = (f) => (f.onGround ? 2 : f.outOfRange ? 1 : 0);
  return [...flights].sort(
    (a, b) =>
      group(a) - group(b) ||
      (a.minutesToGo ?? Infinity) - (b.minutesToGo ?? Infinity) ||
      a.callsign.localeCompare(b.callsign, 'en', { numeric: true }),
  );
}
