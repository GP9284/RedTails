import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airportByCode } from '../app/js/airports.js';
import { entry } from '../app/js/journal.js';
import { recap, tally, yearsIn } from '../app/js/recap.js';
import { createFilm, middleOf, scenesFor } from '../app/js/recapfilm.js';
import { videoType } from '../app/js/recapview.js';

const trip = (date, from, to, registration = '') => entry({ date, from: airportByCode(from), to: airportByCode(to), registration });
const BOOK = [
  trip('2025-07-01', 'LHR', 'JFK', 'G-VPRD'),
  trip('2026-02-01', 'JFK', 'LHR', 'G-VPRD'),
  trip('2026-03-01', 'LHR', 'BGI', 'G-VLUX'),
  trip('2026-03-09', 'BGI', 'LHR', 'G-VLUX'),
  trip('2026-05-01', 'LHR', 'JFK', 'G-VPRD'),
  trip('2026-06-01', 'LHR', 'JNB'),
];

test('each plane is tallied, most flown first, and flights with no plane are left out', () => {
  assert.deepEqual(tally(BOOK).map((p) => [p.registration, p.count]), [['G-VPRD', 3], ['G-VLUX', 2]]);
  assert.deepEqual(tally([]), []);
});

test('the years offered are the ones with flights, newest first', () => {
  assert.deepEqual(yearsIn(BOOK), ['2026', '2025']);
});

test('a year counts only its own flights and planes', () => {
  const year = recap(BOOK, { year: '2026', ticked: ['G-VBOB'] });
  assert.equal(year.flights, 5);
  assert.deepEqual(year.fleet.sort(), ['G-VLUX', 'G-VPRD']);
  assert.deepEqual([year.airports, year.countries], [4, 4]);
});

test('everything counts ticked planes too', () => {
  assert.deepEqual(recap(BOOK, { ticked: ['G-VBOB', 'G-VPRD'] }).fleet.sort(), ['G-VBOB', 'G-VLUX', 'G-VPRD']);
});

test('a route counts both ways and reads from the British end', () => {
  const [top] = recap(BOOK).routes;
  assert.deepEqual([top.from.code, top.to.code, top.count], ['LHR', 'JFK', 3]);
  assert.equal(recap(BOOK).longest.to.code, 'JNB');
  assert.equal(recap([trip('2026-01-01', 'JFK', 'LHR')]).routes[0].from.code, 'LHR');
});

test('hours in the air are about right for a transatlantic flight', () => {
  const { hours } = recap([trip('2026-01-01', 'LHR', 'JFK')]);
  assert.ok(hours >= 7 && hours <= 8, `${hours}`);
});

test('the film leaves out scenes it has nothing to say in', () => {
  const names = (stats) => scenesFor(stats).map((s) => s.name);
  assert.deepEqual(names(recap(BOOK)), ['title', 'flights', 'distance', 'map', 'route', 'favourite', 'fleet', 'summary']);
  assert.deepEqual(names(recap([trip('2026-01-01', 'LHR', 'JFK')])), ['title', 'flights', 'distance', 'map', 'summary']);
});

test('the film is long enough to watch and short enough to share', () => {
  const { duration } = createFilm(recap(BOOK), {});
  assert.ok(duration > 15 && duration < 30, `${duration}`);
});

test('the middle of places either side of the date line stays by the date line', () => {
  assert.ok(Math.abs(middleOf([{ lat: 0, lon: 170 }, { lat: 0, lon: -170 }]).lon) > 179);
});

test('every airport Virgin flies to can be in sight on one globe', async () => {
  const { AIRPORTS } = await import('../app/js/airports.js');
  const { lat, lon } = middleOf(AIRPORTS);
  const rad = Math.PI / 180;
  for (const a of AIRPORTS) {
    const facing = Math.sin(lat * rad) * Math.sin(a.lat * rad) + Math.cos(lat * rad) * Math.cos(a.lat * rad) * Math.cos((a.lon - lon) * rad);
    assert.ok(facing > 0, a.code);
  }
});

test('MP4 is chosen when the browser can record it, and WebM otherwise', () => {
  assert.equal(videoType({ isTypeSupported: (t) => t.startsWith('video/') }), 'video/mp4;codecs=avc1.640028');
  assert.equal(videoType({ isTypeSupported: (t) => t === 'video/webm' }), 'video/webm');
  assert.equal(videoType(undefined), null);
});
