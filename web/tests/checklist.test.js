import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fleetGroups } from '../app/js/checklist.js';
import { AIRCRAFT_TYPES } from '../app/js/flights.js';
import { FLEET, NAMES } from '../app/js/names.js';

const planes = (ticked) => fleetGroups(ticked).flatMap((group) => group.planes);

test('every named plane is in the list once, under its aircraft type', () => {
  assert.equal(planes([]).length, Object.keys(NAMES).length);
  assert.equal(new Set(planes([]).map((plane) => plane.registration)).size, 44);
  assert.deepEqual(Object.keys(FLEET).sort(), Object.values(AIRCRAFT_TYPES).sort());
});

test('a ticked plane that is not listed yet still counts', () => {
  assert.equal(planes(['G-VPRD']).length, 44);
  const last = fleetGroups(['G-VPRD', 'G-VNEXT']).at(-1);
  assert.deepEqual(last, { type: 'Other aircraft', planes: [{ registration: 'G-VNEXT', name: 'G-VNEXT' }] });
});
