import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRelay } from '../relay/worker.js';
import { MINUTE, overAmerica, reply } from './examples.js';

function kv() {
  const kept = new Map();
  return {
    get: async (name) => (kept.has(name) ? JSON.parse(kept.get(name)) : null),
    put: async (name, value) => void kept.set(name, value),
  };
}

const ask = (relay, origin = 'https://gp9284.github.io', method = 'GET') =>
  relay(new Request('https://relay.test', { method, headers: { origin } }));

test('the relay keeps only Virgin aircraft and asks the source once a minute', async () => {
  let time = 0, calls = 0;
  const others = [{ hex: 'a', flight: 'DAL1', r: 'N1' }, { hex: 'b', r: 'G-VXXX' }];
  const relay = createRelay({
    now: () => time,
    fetchImpl: (...args) => (calls++, reply(200, { ac: [overAmerica, ...others] })(...args)),
  });
  const first = await ask(relay);
  assert.deepEqual((await first.json()).ac.map((a) => a.hex), ['406d4c', 'b']);
  assert.equal(first.headers.get('access-control-allow-origin'), 'https://gp9284.github.io');
  await ask(relay);
  assert.equal(calls, 1);
  time += MINUTE;
  await ask(relay);
  assert.equal(calls, 2);
});

test('other sites and methods are turned away', async () => {
  const relay = createRelay({ fetchImpl: reply(200, { ac: [] }) });
  assert.equal((await ask(relay, 'https://example.com')).headers.get('access-control-allow-origin'), null);
  assert.equal((await ask(relay, undefined, 'POST')).status, 405);
});

test('a refusal from the source is passed on, and not repeated until it says', async () => {
  let time = 0, calls = 0;
  const relay = createRelay({
    now: () => time,
    fetchImpl: (...args) => (calls++, reply(429, {}, { 'retry-after': '600' })(...args)),
  });
  const res = await ask(relay);
  assert.equal(res.status, 429);
  assert.equal(res.headers.get('retry-after'), '600');
  time += 5 * MINUTE;
  await ask(relay);
  assert.equal(calls, 1);
});

test('a key is sent to the source only when one is set', async () => {
  const sent = [];
  const fetchImpl = (url, options) => (sent.push(options.headers['x-api-key']), reply(200, { ac: [] })());
  await ask(createRelay({ fetchImpl }));
  await ask(createRelay({ fetchImpl, key: 'example-key' }));
  assert.deepEqual(sent, [undefined, 'example-key']);
});

test('a refusal says whether a key was sent and what limit applied, but not the key', async () => {
  const relay = createRelay({ key: 'example-key', fetchImpl: reply(429, {}, { 'x-ratelimit-limit': '1000', 'x-ratelimit-remaining': '0' }) });
  const body = await (await ask(relay)).text();
  assert.deepEqual(JSON.parse(body), { message: 'Source unavailable', keySent: true, limit: '1000', remaining: '0' });
  assert.ok(!body.includes('example-key'));
});

test('a plane that flies out of range is remembered, then forgotten', async () => {
  let time = 10_000_000, inRange = [overAmerica];
  const fetchImpl = (...args) => reply(200, { ac: inRange })(...args);
  const relay = createRelay({ fetchImpl, now: () => time, store: kv() });
  await relay.remember();

  inRange = [];
  time += 40 * MINUTE;
  const [plane] = (await (await ask(relay)).json()).ac;
  assert.equal(plane.hex, '406d4c');
  assert.equal(plane.lat, overAmerica.lat);
  assert.equal(Math.round(plane.seen_pos), 2400);

  time += 5 * 60 * MINUTE;
  assert.deepEqual((await (await ask(relay)).json()).ac, []);
});

test('a live position is used rather than the remembered one', async () => {
  let time = 10_000_000, lat = 38;
  const fetchImpl = (...args) => reply(200, { ac: [{ ...overAmerica, lat }] })(...args);
  const relay = createRelay({ fetchImpl, now: () => time, store: kv() });
  await relay.remember();
  lat = 40;
  time += 2 * MINUTE;
  const { ac } = await (await ask(relay)).json();
  assert.deepEqual(ac.map((a) => a.lat), [40]);
});

test('a store that cannot be read neither breaks the relay nor gets overwritten', async () => {
  let wrote = false;
  const store = { get: async () => { throw new Error('down'); }, put: async () => { wrote = true; } };
  const relay = createRelay({ fetchImpl: reply(200, { ac: [overAmerica] }), store });
  assert.equal((await (await ask(relay)).json()).ac.length, 1);
  await relay.remember();
  assert.equal(wrote, false);
});

test('without a store the timer asks for nothing', async () => {
  let calls = 0;
  await createRelay({ fetchImpl: () => calls++ }).remember();
  assert.equal(calls, 0);
});
