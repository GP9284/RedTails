import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airportsAt, sift } from '../app/js/filters.js';

const LHR = { code: 'LHR', icao: 'EGLL', city: 'London' };
const MAN = { code: 'MAN', icao: 'EGCC', city: 'Manchester' };
const JFK = { code: 'JFK', icao: 'KJFK', city: 'New York' };
const flight = (callsign, name, origin, destination, more = {}) => ({
  callsign, name, registration: `G-${callsign}`, flightNumber: callsign.replace('VIR', 'VS'), type: 'A35K', onGround: false,
  route: origin && { origin, destination }, ...more,
});
const flights = [
  flight('VIR3', 'Mamma Mia', LHR, JFK),
  flight('VIR4', 'Rain Bow', JFK, LHR, { type: 'B789' }),
  flight('VIR127', 'Manhattan Lady', MAN, JFK, { onGround: true }),
  flight('VIR9', 'Ruby Slipper', null),
];
const found = (filters) => sift(flights, filters).map((f) => f.callsign);

test('a whole airport code finds only that airport, in either form', () => {
  // "man" is also in "Manhattan Lady"; here that one does fly from MAN, and no other flight does.
  assert.deepEqual(found({ query: 'man' }), ['VIR127']);
  assert.deepEqual(found({ query: ' lhr ' }), ['VIR3', 'VIR4']);
  assert.deepEqual(found({ query: 'EGCC' }), ['VIR127']);
});

test('other searches still match names, cities and flight numbers', () => {
  assert.deepEqual(found({ query: 'rainbow' }), ['VIR4']);
  assert.deepEqual(found({ query: 'new york' }), ['VIR3', 'VIR4', 'VIR127']);
  assert.deepEqual(found({ query: 'VS 9' }), ['VIR9']);
  assert.deepEqual(found({ query: '' }), ['VIR3', 'VIR4', 'VIR127', 'VIR9']);
});

test('filters narrow together', () => {
  assert.deepEqual(found({ to: 'JFK' }), ['VIR3', 'VIR127']);
  assert.deepEqual(found({ to: 'JFK', status: 'air' }), ['VIR3']);
  assert.deepEqual(found({ status: 'ground' }), ['VIR127']);
  assert.deepEqual(found({ from: 'JFK', type: 'B789' }), ['VIR4']);
  assert.deepEqual(found({ from: 'JFK', type: 'A35K' }), []);
});

test('the airports offered are the ones flights are using', () => {
  assert.deepEqual(airportsAt(flights, 'origin'), [['JFK', 'New York'], ['LHR', 'London'], ['MAN', 'Manchester']]);
  assert.deepEqual(airportsAt(flights, 'destination'), [['JFK', 'New York'], ['LHR', 'London']]);
});
