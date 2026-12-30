import assert from 'node:assert/strict';
import { test } from 'node:test';
import { arrivalAirports, arrivals, compass, flightOf, nearest, parseFlight } from '../app/js/extras.js';

const to = (code, city) => ({ destination: { code, city } });

test('arrivals are for one airport, soonest first, without those on the ground', () => {
  const flights = [
    { callsign: 'late', route: to('LHR', 'London'), landingAt: 200 },
    { callsign: 'unknown', route: to('LHR', 'London'), landingAt: null },
    { callsign: 'soon', route: to('LHR', 'London'), landingAt: 100 },
    { callsign: 'landed', route: to('LHR', 'London'), landingAt: 50, onGround: true },
    { callsign: 'away', route: to('JFK', 'New York'), landingAt: 10 },
    { callsign: 'lost', route: null },
  ];
  assert.deepEqual(arrivals(flights, 'LHR').map((f) => f.callsign), ['soon', 'late', 'unknown']);
  assert.deepEqual(arrivalAirports(flights).map(([code]) => code), ['LHR', 'MAN', 'JFK']);
});

test('flight numbers are read from callsigns and from what is typed', () => {
  assert.deepEqual(['VIR3', 'VIR3N', 'VIR103M', 'VIRGIN', 'BAW1', null].map(flightOf), ['VS3', 'VS3', 'VS103', null, null, null]);
  assert.deepEqual(['vs 3', 'VS003', 'VIR3', '3', ' vs103 ', 'hello', 'BA1', '', null].map(parseFlight),
    ['VS3', 'VS3', 'VS3', 'VS3', 'VS103', null, null, null, null]);
});

test('the nearest plane is one in the air that is being received', () => {
  const london = { lat: 51.5, lon: -0.1 };
  const flights = [
    { callsign: 'parked', lat: 51.47, lon: -0.46, onGround: true },
    { callsign: 'stale', lat: 51.5, lon: -0.2, outOfRange: true },
    { callsign: 'silent', lat: null, lon: null },
    { callsign: 'north', lat: 53.5, lon: -0.1 },
    { callsign: 'far', lat: 40, lon: -70 },
  ];
  const [first, second, ...rest] = nearest(flights, london);
  assert.equal(first.flight.callsign, 'north');
  assert.equal(first.direction, 'north');
  assert.ok(Math.abs(first.miles - 138) < 2, `${first.miles}`);
  assert.equal(second.flight.callsign, 'far');
  assert.equal(rest.length, 0);
  assert.deepEqual([0, 44, 90, 200, 350, -90].map(compass), ['north', 'north-east', 'east', 'south', 'north', 'west']);
});
