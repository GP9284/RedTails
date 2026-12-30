// Turns one round of positions into the list the screen shows.
import { AIRCRAFT_TYPES, sortFlights, statusOf, withRoute } from './flights.js';
import { noseArt, planeName } from './names.js';

export function createFeed({ loadAircraft, lookupRoute, tracker, now = Date.now }) {
  let last = { updatedAt: null, flights: [], error: null, retryAfterSeconds: 0 };

  return async function update() {
    try {
      const raw = await loadAircraft();
      const time = now();
      const flights = await Promise.all(
        tracker.update(raw, time).map(async (record) => {
          const route = await lookupRoute(record.callsign);
          tracker.setRoute(record.callsign, route);
          if (tracker.landed(record, time)) return null;
          const flight = withRoute(record, route);
          return {
            ...flight,
            name: planeName(flight.registration),
            noseArt: noseArt(flight.registration),
            status: statusOf(flight),
            aircraft: AIRCRAFT_TYPES[flight.type] ?? flight.type,
          };
        }),
      );
      last = { updatedAt: time, flights: sortFlights(flights.filter(Boolean)), error: null, retryAfterSeconds: 0 };
    } catch (error) {
      // Keep showing the last good list.
      last = { ...last, error: 'The flight data source is not responding.', retryAfterSeconds: error.retryAfterSeconds ?? 0 };
    }
    return last;
  };
}
