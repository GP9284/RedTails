// The flight logbook: each flight you've taken, with where it went. Saved on this device only.
import { airportByCode } from './airports.js';
import { distanceKm } from './geo.js';

const SAVED = 'redtails.journal';
const MILES_PER_KM = 0.621371;

const text = (value, most) => (typeof value === 'string' ? value.slice(0, most) : '');

/** An airport cut down to what's kept, or null if it isn't a sensible one. */
function place(a) {
  if (!a || !/^[A-Z0-9]{3,4}$/.test(a.code)) return null;
  if (!(Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180)) return null;
  // The list's own country names are used where it has the airport, so one country isn't counted twice.
  const country = airportByCode(a.code)?.country ?? text(a.country, 60);
  return { code: a.code, city: text(a.city, 60), country, lat: a.lat, lon: a.lon };
}

/** A logbook entry from anything, including a backup file. Null if it isn't one. */
export function entry(raw) {
  const from = place(raw?.from), to = place(raw?.to);
  if (!from || !to || from.code === to.code) return null;
  return {
    id: text(raw.id, 40) || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : '',
    from,
    to,
    registration: /^[A-Z0-9-]{3,10}$/.test(raw.registration) ? raw.registration : '',
    flight: text(raw.flight, 10).toUpperCase(),
  };
}

export const milesOf = ({ from, to }) => Math.round(distanceKm(from, to) * MILES_PER_KM);

export function totals(entries) {
  const places = entries.flatMap((e) => [e.from, e.to]);
  return {
    flights: entries.length,
    miles: entries.reduce((sum, e) => sum + milesOf(e), 0),
    airports: new Set(places.map((p) => p.code)).size,
    countries: new Set(places.map((p) => p.country).filter(Boolean)).size,
  };
}

const sameFlight = (a, b) =>
  a.date === b.date && a.from.code === b.from.code && a.to.code === b.to.code && a.registration === b.registration;

/** `storage` is a function, as even reaching for a browser's storage can throw. */
export function createJournal(storage) {
  let entries = [];
  try {
    const saved = JSON.parse(storage().getItem(SAVED));
    if (Array.isArray(saved)) entries = saved.map(entry).filter(Boolean);
  } catch {
    // Nothing readable saved, so start an empty logbook.
  }
  const save = () => {
    try {
      storage().setItem(SAVED, JSON.stringify(entries));
      return true;
    } catch {
      return false;
    }
  };
  return {
    /** Newest first; flights with no date go last. */
    all: () => [...entries].sort((a, b) => b.date.localeCompare(a.date)),
    /** `added` is false for a flight that's already there or doesn't make sense. */
    add(raw) {
      const made = entry(raw);
      if (!made || entries.some((e) => e.id === made.id || sameFlight(e, made))) return { added: false, saved: true };
      entries.push(made);
      return { added: true, saved: save() };
    },
    remove(id) {
      entries = entries.filter((e) => e.id !== id);
      return save();
    },
  };
}
