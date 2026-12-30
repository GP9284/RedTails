import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const source = readFileSync(fileURLToPath(new URL('../app/sw.js', import.meta.url)), 'utf8');
const SCOPE = 'https://gp9284.github.io/RedTails/';

/** The service worker with a pretend browser around it. */
function worker(windows = []) {
  const handlers = {}, shown = [], opened = [];
  const self = {
    addEventListener: (name, handler) => { handlers[name] = handler; },
    registration: { scope: SCOPE, showNotification: async (title, options) => shown.push({ title, ...options }) },
    clients: { matchAll: async () => windows, openWindow: async (url) => opened.push(url) },
  };
  vm.runInNewContext(source, { self, URL });
  const fire = async (name, event) => {
    let done;
    handlers[name]({ ...event, waitUntil: (promise) => { done = promise; } });
    await done;
  };
  return { fire, shown, opened };
}

test('a push shows a notification, and one that cannot be read still shows something', async () => {
  const sw = worker();
  await sw.fire('push', { data: { json: () => ({ title: 'Rain Bow has taken off', body: 'VS3', tag: 'G-VPRD', url: './#VIR3' }) } });
  await sw.fire('push', { data: null });
  assert.deepEqual(sw.shown.map((n) => n.title), ['Rain Bow has taken off', 'RedTails']);
  assert.equal(sw.shown[0].data.url, './#VIR3');
});

test('tapping a notification opens the app at that flight, using an open window if there is one', async () => {
  const tap = { notification: { close() {}, data: { url: './#VIR3' } } };
  const closed = worker();
  await closed.fire('notificationclick', tap);
  assert.deepEqual(closed.opened, [`${SCOPE}#VIR3`]);

  const went = [];
  const open = worker([{ url: SCOPE, focus: async () => went.push('focus'), navigate: async (url) => went.push(url) }]);
  await open.fire('notificationclick', tap);
  assert.deepEqual(went, ['focus', `${SCOPE}#VIR3`]);
  assert.deepEqual(open.opened, []);
});
