import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Tracker, flightNumber, isVirginCallsign, routeFits, withRoute } from '../app/js/flights.js';
import { LAX, LHR, MINUTE, overAmerica } from './examples.js';

test('only Virgin Atlantic callsigns count', () => {
  for (const yes of ['VIR3', 'VIR24M ', 'vir156t']) assert.ok(isVirginCallsign(yes), yes);
  for (const no of ['BAW3', 'VOZ1', 'VIR', 'VIRGIN', '', undefined]) assert.ok(!isVirginCallsign(no), String(no));
});

test('flight numbers come from plain numeric callsigns only', () => {
  assert.equal(flightNumber('VIR3'), 'VS3');
  assert.equal(flightNumber('VIR003'), 'VS3');
  assert.equal(flightNumber('VIR24M'), null);
});

test('a route is dropped when the heading says it is the wrong way round', () => {
  const plane = { lat: 38.86, lon: -102.37, track: 63.59 };
  assert.ok(routeFits(plane, { origin: LAX, destination: LHR }));
  assert.ok(!routeFits(plane, { origin: LHR, destination: LAX }));
});

test('progress and time to go', () => {
  const [record] = new Tracker().update([overAmerica], 0);
  const flight = withRoute(record, { origin: LAX, destination: LHR });
  assert.ok(flight.progress > 0.1 && flight.progress < 0.3, String(flight.progress));
  assert.ok(flight.minutesToGo > 7 * 60 && flight.minutesToGo < 9 * 60, String(flight.minutesToGo));
});

test('a flight that leaves coverage stays listed, even after a reload, then expires', () => {
  const first = new Tracker();
  first.update([overAmerica], 0);
  first.setRoute('VIR24M', { origin: LAX, destination: LHR });
  const reloaded = new Tracker(JSON.parse(JSON.stringify(first.save())));
  const [later] = reloaded.update([], 120 * MINUTE);
  assert.equal(later.outOfRange, true);
  assert.equal(reloaded.update([], 6 * 60 * MINUTE).length, 0);
});

test('damaged saved data is ignored', () => {
  for (const saved of [null, 'x', {}, [{}], [{ record: { hex: 'a', callsign: 'BAW1' } }]]) {
    assert.equal(new Tracker(saved).save().length, 0);
  }
});

test('a flight last seen low beside its destination is treated as landed', () => {
  const tracker = new Tracker();
  tracker.update([{ ...overAmerica, alt_baro: 2000, lat: 51.47, lon: -0.2, track: 270 }], 0);
  tracker.setRoute('VIR24M', { origin: LAX, destination: LHR });
  assert.equal(tracker.update([], 6 * MINUTE).length, 0);
});

test('a missing callsign keeps the flight, another airline callsign removes it', () => {
  const tracker = new Tracker();
  tracker.update([overAmerica], 0);
  assert.equal(tracker.update([{ ...overAmerica, flight: undefined }], MINUTE)[0].callsign, 'VIR24M');
  assert.equal(tracker.update([{ ...overAmerica, flight: 'DAL1' }], 2 * MINUTE).length, 0);
});

test('take-off and landing are estimated either side of where it is now', () => {
  const [record] = new Tracker().update([overAmerica], 0);
  const flight = withRoute(record, { origin: LAX, destination: LHR });
  const hours = (flight.landingAt - flight.takeoffAt) / (60 * MINUTE);
  assert.ok(hours > 9 && hours < 11, String(hours));
  assert.ok(flight.takeoffAt < 0 && flight.landingAt > 0);
});

test('a take-off seen happening is used as it is', () => {
  const route = { origin: LAX, destination: LHR };
  const atGate = { ...overAmerica, alt_baro: 'ground', gs: 10, lat: LAX.lat, lon: LAX.lon, seen_pos: 0 };
  const climbing = { ...overAmerica, alt_baro: 3000, gs: 220, lat: LAX.lat, lon: -118.3, track: 40, seen_pos: 0 };

  const tracker = new Tracker();
  tracker.update([atGate], 0);
  assert.equal(withRoute(tracker.update([climbing], MINUTE)[0], route).takeoffAt, MINUTE);
  assert.equal(withRoute(tracker.update([overAmerica], 120 * MINUTE)[0], route).takeoffAt, MINUTE);

  const later = new Tracker();
  later.update([atGate], 0);
  assert.equal(later.update([climbing], 30 * MINUTE)[0].tookOffAt, null);
});

test('there are no times on the ground', () => {
  const [record] = new Tracker().update([{ ...overAmerica, alt_baro: 'ground', gs: 5, lat: LAX.lat, lon: LAX.lon }], 0);
  assert.equal(withRoute(record, { origin: LAX, destination: LHR }).landingAt, null);
});
