// Arrivals, the pinned flight and the nearest plane: picking them out of the live flights.
import { bearing, distanceKm } from './geo.js';

/** The airports flights are heading for, Heathrow and Manchester always among them. */
export function arrivalAirports(flights) {
  const found = new Map([['LHR', 'London'], ['MAN', 'Manchester']]);
  for (const f of flights) if (f.route) found.set(f.route.destination.code, f.route.destination.city);
  return [...found];
}

/** Flights on their way to an airport, soonest first. Those with no time go last. */
export function arrivals(flights, code) {
  return flights.filter((f) => !f.onGround && f.route?.destination.code === code)
    .sort((a, b) => (a.landingAt ?? Infinity) - (b.landingAt ?? Infinity));
}

/** The flight number in a callsign. A letter or two on the end (VIR3N) is for air traffic control. */
export function flightOf(callsign) {
  const match = /^VIR0*([1-9]\d{0,3})[A-Z]{0,2}$/.exec((callsign ?? '').trim().toUpperCase());
  return match ? `VS${match[1]}` : null;
}

/** What was typed, as a flight number: "vs 3", "VS003", "VIR3" or just "3". */
export function parseFlight(typed) {
  const match = /^\s*(?:vs|vir)?\s*0*([1-9]\d{0,3})[a-z]{0,2}\s*$/i.exec(typed ?? '');
  return match ? `VS${match[1]}` : null;
}

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compass = (degrees) => POINTS[Math.round((((degrees % 360) + 360) % 360) / 45) % 8];

/** Flying planes being received now, nearest first, with how far and which way they are. */
export function nearest(flights, here) {
  return flights.filter((f) => !f.onGround && !f.outOfRange && f.lat !== null)
    .map((flight) => ({ flight, miles: distanceKm(here, flight) * 0.621371, direction: compass(bearing(here, flight)) }))
    .sort((a, b) => a.miles - b.miles);
}
