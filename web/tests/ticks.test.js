import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTicks } from '../app/js/ticks.js';

function memory(saved = null) {
  return { saved, getItem() { return this.saved; }, setItem(_, value) { this.saved = value; } };
}

test('a ticked plane is still ticked next time, and can be unticked', () => {
  const store = memory();
  assert.equal(createTicks(() => store).has('G-VPRD'), false);
  assert.equal(createTicks(() => store).set('G-VPRD', true), true);
  assert.equal(createTicks(() => store).has('G-VPRD'), true);
  createTicks(() => store).set('G-VPRD', false);
  assert.equal(createTicks(() => store).has('G-VPRD'), false);
});

test('blocked or damaged storage does not break ticking', () => {
  const blocked = createTicks(() => { throw new Error('blocked'); });
  assert.equal(blocked.set('G-VPRD', true), false);
  assert.equal(blocked.has('G-VPRD'), true);
  for (const junk of ['not json', '{"a":1}', 'null']) {
    assert.equal(createTicks(() => memory(junk)).has('G-VPRD'), false);
  }
});
