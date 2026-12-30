// What the logbook adds up to: how often you've flown each plane, and the figures for the recap video.
import { milesOf, totals } from './journal.js';

export const EARTH_MILES = 24_901;
// A rough time in the air from the distance: a cruising speed, plus half an hour for climbing and landing.
const MPH = 500;
const hoursOf = (entry) => milesOf(entry) / MPH + 0.5;

/** How many logged flights each plane has, the most flown first. Flights with no plane aren't counted. */
export function tally(entries) {
  const planes = new Map();
  for (const { registration, date } of entries) {
    if (!registration) continue;
    const plane = planes.get(registration) ?? { registration, count: 0, last: '' };
    plane.count += 1;
    if (date > plane.last) plane.last = date;
    planes.set(registration, plane);
  }
  return [...planes.values()].sort((a, b) =>
    b.count - a.count || b.last.localeCompare(a.last) || a.registration.localeCompare(b.registration));
}

/** The years that have flights in them, newest first. */
export const yearsIn = (entries) => [...new Set(entries.map((e) => e.date.slice(0, 4)).filter(Boolean))].sort().reverse();

/** Routes counted both ways together, the most flown first, then the longest. */
function routesOf(entries) {
  const routes = new Map();
  for (const e of entries) {
    // Written from the British end when there is one, so a return trip reads the right way round.
    const turn = e.to.country === 'United Kingdom' && e.from.country !== 'United Kingdom';
    const [from, to] = turn ? [e.to, e.from] : [e.from, e.to];
    const key = [from.code, to.code].sort().join('-');
    const route = routes.get(key) ?? { from, to, count: 0, miles: milesOf(e) };
    route.count += 1;
    routes.set(key, route);
  }
  return [...routes.values()].sort((a, b) => b.count - a.count || b.miles - a.miles);
}

/**
 * The figures for one year, or for everything when `year` is empty. `ticked` are the planes ticked as
 * flown, which have no date, so they only count towards everything.
 */
export function recap(entries, { year = '', ticked = [] } = {}) {
  const mine = year ? entries.filter((e) => e.date.startsWith(`${year}-`)) : entries;
  const routes = routesOf(mine);
  const planes = tally(mine);
  // The busiest first, so they're the ones named on the globe where names would overlap.
  const ends = mine.flatMap((e) => [e.from, e.to]);
  const visits = (code) => ends.filter((p) => p.code === code).length;
  const places = [...new Map(ends.map((p) => [p.code, p])).values()].sort((a, b) => visits(b.code) - visits(a.code));
  return {
    year,
    ...totals(mine),
    hours: Math.round(mine.reduce((sum, e) => sum + hoursOf(e), 0)),
    places,
    routes,
    longest: routes.reduce((best, route) => (!best || route.miles > best.miles ? route : best), null),
    planes,
    fleet: [...new Set([...planes.map((p) => p.registration), ...(year ? [] : ticked)])],
  };
}
