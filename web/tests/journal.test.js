import assert from 'node:assert/strict';
import { test } from 'node:test';
import { airportByCode, AIRPORTS } from '../app/js/airports.js';
import { makeBackup, readBackup } from '../app/js/backup.js';
import { badges } from '../app/js/badges.js';
import { createJournal, milesOf, totals } from '../app/js/journal.js';
import { FLEET } from '../app/js/names.js';

const store = (saved = {}) => ({ getItem: (k) => saved[k] ?? null, setItem: (k, v) => { saved[k] = v; } });
const trip = (from, to, more = {}) => ({ date: '2026-05-01', from: airportByCode(from), to: airportByCode(to), ...more });

test('every airport in the list has its own code and a sensible position', () => {
  assert.equal(new Set(AIRPORTS.map((a) => a.code)).size, AIRPORTS.length);
  for (const a of AIRPORTS) assert.ok(Math.abs(a.lat) <= 90 && Math.abs(a.lon) <= 180 && a.country, a.code);
});

test('a logged flight is kept, counted once and can be removed', () => {
  const saved = store();
  const journal = createJournal(() => saved);
  assert.deepEqual(journal.add(trip('LHR', 'JFK', { registration: 'G-VPRD' })), { added: true, saved: true });
  assert.equal(journal.add(trip('LHR', 'JFK', { registration: 'G-VPRD' })).added, false);
  journal.add(trip('JFK', 'LHR', { date: '2026-05-09' }));

  const again = createJournal(() => saved);
  assert.deepEqual(again.all().map((e) => e.date), ['2026-05-09', '2026-05-01']);
  const t = totals(again.all());
  assert.deepEqual([t.flights, t.airports, t.countries], [2, 2, 2]);
  assert.ok(t.miles > 6800 && t.miles < 7000, `${t.miles}`);
  assert.equal(t.miles, 2 * milesOf(again.all()[0]));

  again.remove(again.all()[0].id);
  assert.equal(createJournal(() => saved).all().length, 1);
});

test('nonsense is not logged, and blocked storage does not break the logbook', () => {
  const journal = createJournal(() => { throw new Error('blocked'); });
  assert.equal(journal.add(trip('LHR', 'LHR')).added, false);
  assert.equal(journal.add({ from: { code: '<b>' }, to: airportByCode('JFK') }).added, false);
  assert.deepEqual(journal.add(trip('LHR', 'BOS')), { added: true, saved: false });
});

test('a country is not counted twice because the route source spells it differently', () => {
  const journal = createJournal(() => store());
  journal.add({ ...trip('LHR', 'JFK'), to: { ...airportByCode('JFK'), country: 'United States of America' } });
  journal.add(trip('LHR', 'BOS'));
  assert.equal(totals(journal.all()).countries, 2);
});

test('badges are earned from ticks and logbook flights', () => {
  const none = badges({ flown: [], spotted: [], journal: [] });
  assert.ok(none.every((b) => !b.earned && b.have === 0));

  const [type, planes] = Object.entries(FLEET)[0];
  const some = badges({ flown: Object.keys(planes), spotted: [], journal: [] });
  const earned = some.filter((b) => b.earned).map((b) => b.name);
  assert.ok(earned.includes('First flight'));
  assert.ok(earned.includes(`Every ${type.replace(/^(Airbus|Boeing) /, '')}`));
  assert.ok(!earned.includes('The whole fleet'));
});

test('a backup reads back as it was saved', () => {
  const journal = createJournal(() => store());
  journal.add(trip('MAN', 'MCO', { flight: 'vs75' }));
  const made = { flown: ['G-VPRD'], spotted: ['G-VJAM'], journal: journal.all(), pinned: 'VS3' };
  assert.deepEqual(readBackup(makeBackup(made)), made);
});

test('a file that is not a backup is refused, and bad parts of one are left out', () => {
  for (const text of ['hello', '{}', '[1]', 'null']) assert.throws(() => readBackup(text), /isn’t a RedTails backup/);
  const found = readBackup(JSON.stringify({ app: 'RedTails', flown: ['<img>', 5, 'G-VPRD'], journal: [{}, null], pinned: 'drop' }));
  assert.deepEqual(found, { flown: ['G-VPRD'], spotted: [], journal: [], pinned: null });
});
