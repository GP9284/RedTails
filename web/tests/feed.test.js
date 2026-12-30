import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFeed } from '../app/js/feed.js';
import { Tracker } from '../app/js/flights.js';
import { NAMES, NOSE_ART } from '../app/js/names.js';
import { sampleAircraft, sampleRoute } from '../app/js/samples.js';
import { createRouteLookup, fetchAircraft } from '../app/js/sources.js';
import { LAX, LHR, MINUTE, overAmerica, reply } from './examples.js';

test('a failed update keeps the last list and passes on how long to wait', async () => {
  let fail = false;
  const update = createFeed({
    tracker: new Tracker(),
    lookupRoute: async () => null,
    loadAircraft: async () => {
      if (fail) throw Object.assign(new Error('429'), { retryAfterSeconds: 600 });
      return [overAmerica];
    },
  });
  assert.equal((await update()).flights.length, 1);
  fail = true;
  const after = await update();
  assert.equal(after.flights.length, 1);
  assert.equal(after.retryAfterSeconds, 600);
  assert.match(after.error, /not responding/);
});

test('every sample flight has a route that fits where it is', async () => {
  const update = createFeed({ tracker: new Tracker(), loadAircraft: sampleAircraft, lookupRoute: sampleRoute });
  const { flights } = await update();
  assert.equal(flights.length, 7);
  assert.deepEqual(flights.filter((f) => !f.route), []);
});

test('outside responses are read and checked', async () => {
  assert.equal((await fetchAircraft('https://x.test', reply(200, { ac: [overAmerica] }))).length, 1);
  await assert.rejects(fetchAircraft('https://x.test', reply(200, { message: 'no' })), /unexpected/);
  await assert.rejects(fetchAircraft('https://x.test', reply(429, {})), /429/);

  const airport = (a) => ({ iata_code: a.code, municipality: a.city, latitude: a.lat, longitude: a.lon });
  const found = createRouteLookup({
    fetchImpl: reply(200, { response: { flightroute: { origin: airport(LAX), destination: airport(LHR) } } }),
  });
  assert.deepEqual(await found('VIR24M'), { origin: LAX, destination: LHR });
  const unknown = createRouteLookup({ fetchImpl: reply(404, { response: 'unknown callsign' }) });
  assert.equal(await unknown('VIR999'), null);
});

test('each aircraft is known by its name, and one that is not listed still shows', async () => {
  const update = createFeed({
    tracker: new Tracker(),
    lookupRoute: async () => null,
    loadAircraft: async () => [{ ...overAmerica, r: 'G-VPRD' }, { ...overAmerica, hex: 'x', flight: 'VIR3', r: 'G-NEWW' }],
  });
  const known = Object.fromEntries((await update()).flights.map((f) => [f.registration, [f.name, f.noseArt]]));
  assert.deepEqual(known, { 'G-VPRD': ['Rain Bow', 'Oscar'], 'G-NEWW': [null, null] });
});

test('nose art is only listed for aircraft in the fleet', () => {
  assert.equal(Object.keys(NOSE_ART).length, 20);
  assert.deepEqual(Object.keys(NOSE_ART).filter((registration) => !NAMES[registration]), []);
});

test('a remembered plane that has landed is left out, and one still on its way is kept', async () => {
  const hours = 60 * MINUTE;
  const nearLondon = { ...overAmerica, hex: 'aaa', flight: 'VIR4', lat: 51.6, lon: -2.5, alt_baro: 5000, seen_pos: (2 * hours) / 1000 };
  const overOcean = { ...overAmerica, seen_pos: (2 * hours) / 1000 };
  const update = createFeed({
    tracker: new Tracker(),
    loadAircraft: async () => [nearLondon, overOcean],
    lookupRoute: async () => ({ origin: LAX, destination: LHR }),
    now: () => 10 * hours,
  });
  const { flights } = await update();
  assert.deepEqual(flights.map((f) => f.callsign), ['VIR24M']);
  assert.equal(flights[0].outOfRange, true);
});

test('a flying plane that gives no position is still listed, with its route but no times', async () => {
  const unplaced = { hex: '4080a2', flight: 'VIR355 ', r: 'G-VELJ', t: 'A35K', alt_baro: 38000, seen: 1, rr_lat: 45.1, rr_lon: 25.7 };
  let raw = [unplaced, { ...unplaced, hex: 'parked', flight: 'VIR1', alt_baro: 'ground' }];
  let time = 0;
  const update = createFeed({
    tracker: new Tracker(), now: () => time, loadAircraft: async () => raw,
    lookupRoute: async () => ({ origin: LHR, destination: LAX }),
  });
  const { flights } = await update();
  assert.deepEqual(flights.map((f) => [f.callsign, f.lat, f.status, f.progress, f.landingAt]), [['VIR355', null, 'Cruising', null, null]]);
  assert.equal(flights[0].route.destination.code, 'LAX');

  // Once it says where it is, it has a position like any other.
  raw = [{ ...unplaced, lat: 52, lon: -3, gs: 480, track: 290, seen_pos: 1 }];
  time = MINUTE;
  assert.equal((await update()).flights[0].lat, 52);
  // Losing the position again keeps the last one.
  raw = [unplaced];
  time = 2 * MINUTE;
  assert.equal((await update()).flights[0].lat, 52);
});
