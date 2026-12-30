// Which flights the live list and the map show.

const endsOf = (f) => (f.route ? [f.route.origin, f.route.destination] : []);
const codesOf = (f) => endsOf(f).flatMap((a) => [a.code, a.icao]).filter(Boolean).map((code) => code.toLowerCase());

/** A test for what was typed: a plane, a flight, a city or an airport code. */
function matcher(flights, query) {
  const q = query.trim().toLowerCase().replace(/^(vs|vir)\s*0*(?=\d)/, '$1');
  // A whole airport code means that airport, not every name or city that happens to contain those letters.
  if (flights.some((f) => codesOf(f).includes(q))) return (f) => codesOf(f).includes(q);
  return (f) => [f.name, f.name?.replaceAll(' ', ''), f.flightNumber, f.callsign, f.registration,
    ...endsOf(f).map((a) => a.city), ...codesOf(f)]
    .some((value) => value?.toLowerCase().includes(q));
}

/** `status` is '', 'air' or 'ground'. `from` and `to` are airport codes. Empty means anything. */
export function sift(flights, { query = '', from = '', to = '', status = '', type = '' }) {
  const found = matcher(flights, query);
  return flights.filter((f) => found(f) &&
    (!from || f.route?.origin.code === from) &&
    (!to || f.route?.destination.code === to) &&
    (!status || (status === 'ground') === f.onGround) &&
    (!type || f.type === type));
}

/** The airports at one end ('origin' or 'destination') of the listed routes, as [code, city], in code order. */
export function airportsAt(flights, end) {
  const found = new Map(flights.filter((f) => f.route).map((f) => [f.route[end].code, f.route[end].city]));
  return [...found].sort(([a], [b]) => a.localeCompare(b));
}
