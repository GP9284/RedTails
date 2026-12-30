import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLogbook } from '../app/js/logbook.js';

function memory(saved = null) {
  return { saved, getItem() { return this.saved; }, setItem(_, value) { this.saved = value; } };
}

test('a ticked plane is still ticked next time, and can be unticked', () => {
  const store = memory();
  assert.equal(createLogbook(() => store).has('G-VPRD'), false);
  assert.equal(createLogbook(() => store).set('G-VPRD', true), true);
  assert.equal(createLogbook(() => store).has('G-VPRD'), true);
  createLogbook(() => store).set('G-VPRD', false);
  assert.equal(createLogbook(() => store).has('G-VPRD'), false);
});

test('blocked or damaged storage does not break ticking', () => {
  const blocked = createLogbook(() => { throw new Error('blocked'); });
  assert.equal(blocked.set('G-VPRD', true), false);
  assert.equal(blocked.has('G-VPRD'), true);
  for (const junk of ['not json', '{"a":1}', 'null']) {
    assert.equal(createLogbook(() => memory(junk)).has('G-VPRD'), false);
  }
});
