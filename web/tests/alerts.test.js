import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, createHmac, createPublicKey, randomBytes, verify } from 'node:crypto';
import { test } from 'node:test';
import { unavailable } from '../app/js/alerts.js';
import { createRelay, encrypt, tookOff } from '../relay/worker.js';

const url64 = (data) => Buffer.from(data).toString('base64url');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();
const hkdf = (secret, salt, info, length) => hmac(hmac(salt, secret), Buffer.concat([Buffer.from(info), Buffer.from([1])])).subarray(0, length);

/** A browser's side of a subscription: its keys, and how it reads a message (RFC 8291). */
function browser(privateKey, secret) {
  const ecdh = createECDH('prime256v1');
  if (privateKey) ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
  else ecdh.generateKeys();
  const auth = secret ? Buffer.from(secret, 'base64url') : randomBytes(16);
  return {
    keys: { p256dh: url64(ecdh.getPublicKey()), auth: url64(auth) },
    read(body) {
      const data = Buffer.from(body);
      const salt = data.subarray(0, 16), length = data[20], theirs = data.subarray(21, 21 + length);
      assert.equal(data.readUInt32BE(16), 4096);
      const material = hkdf(ecdh.computeSecret(theirs), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), theirs]), 32);
      const decipher = createDecipheriv('aes-128-gcm', hkdf(material, salt, 'Content-Encoding: aes128gcm\0', 16), hkdf(material, salt, 'Content-Encoding: nonce\0', 12));
      const sealed = data.subarray(21 + length);
      decipher.setAuthTag(sealed.subarray(-16));
      const plain = Buffer.concat([decipher.update(sealed.subarray(0, -16)), decipher.final()]);
      assert.equal(plain.at(-1), 2);
      return plain.subarray(0, -1).toString();
    },
  };
}

const kv = () => {
  const saved = new Map();
  return {
    saved,
    get: async (key, type) => (saved.has(key) ? (type === 'json' ? JSON.parse(saved.get(key)) : saved.get(key)) : null),
    put: async (key, value) => void saved.set(key, value),
  };
};

const APP = 'https://gp9284.github.io';
const ENDPOINT = 'https://web.push.apple.com/abc';
const push = (relay, method, body, origin = APP) =>
  relay(new Request('https://relay.test/push', { method, headers: { origin }, ...(body && { body: JSON.stringify(body) }) }));

const MINUTE = 60_000;
const plane = { hex: '406d4c', flight: 'VIR3    ', r: 'G-VPRD', seen: 0, lat: 51.47, lon: -0.46, seen_pos: 0 };
const parked = { ...plane, alt_baro: 'ground' };
const climbing = { ...plane, alt_baro: 3000, baro_rate: 2000 };

/** A relay with a plane feed to change, and a record of what it sends. */
function world(status = 201) {
  const state = { time: 1_700_000_000_000, inRange: [parked], sent: [] };
  const fetchImpl = async (url, options) => {
    if (url.startsWith('https://api.adsbdb.com/')) {
      return new Response(JSON.stringify({ response: { flightroute: { origin: { municipality: 'London' }, destination: { municipality: 'New York' } } } }));
    }
    if (options?.method === 'POST') {
      state.sent.push({ url, ...options });
      return new Response(null, { status });
    }
    return new Response(JSON.stringify({ ac: state.inRange }));
  };
  state.store = kv();
  state.relay = createRelay({ fetchImpl, now: () => state.time, store: state.store });
  state.tick = async (inRange, minutes = 5) => {
    state.time += minutes * MINUTE;
    state.inRange = inRange;
    await state.relay.remember();
  };
  state.subscribe = async (phone, planes = { 'G-VPRD': 'Rain Bow' }) => {
    const { key } = await (await push(state.relay, 'GET')).json();
    const res = await push(state.relay, 'POST', { key, subscription: { endpoint: ENDPOINT, keys: phone.keys }, planes });
    return { res, key };
  };
  return state;
}

// Checks the reader above against the worked example in RFC 8291, so it can be trusted to check the relay.
test('the worked example in the standard reads correctly', () => {
  const body = [
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml',
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT',
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
  ].join('');
  const example = browser('q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94', 'BTBZMqHH6r4Tts7J_aSIgg');
  assert.equal(example.read(Buffer.from(body, 'base64url')), 'When I grow up, I want to be a watermelon');
});

test('a message can only be read with the keys of the browser it is for', async () => {
  const phone = browser();
  const sealed = await encrypt('Rain Bow has taken off', phone.keys.p256dh, phone.keys.auth);
  assert.equal(phone.read(sealed), 'Rain Bow has taken off');
  assert.throws(() => browser().read(sealed));
});

test('a take-off sends one signed notification to those who asked', async () => {
  const state = world();
  const phone = browser();
  const { res, key } = await state.subscribe(phone);
  assert.equal(res.status, 200);

  await state.tick([parked]);
  assert.equal(state.sent.length, 0);
  await state.tick([climbing]);
  assert.equal(state.sent.length, 1);
  await state.tick([climbing]);
  assert.equal(state.sent.length, 1);

  const [sent] = state.sent;
  assert.equal(sent.url, ENDPOINT);
  assert.deepEqual(JSON.parse(phone.read(sent.body)),
    { title: 'Rain Bow has taken off', body: 'VS3, London to New York', tag: 'G-VPRD', url: './#VIR3' });

  // Signed with the key the app subscribed with (RFC 8292).
  const [, token, k] = /^vapid t=([^,]+), k=(.+)$/.exec(sent.headers.authorization);
  assert.equal(k, key);
  const [head, claims, signature] = token.split('.');
  const raw = Buffer.from(key, 'base64url');
  const publicKey = createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: url64(raw.subarray(1, 33)), y: url64(raw.subarray(33)) }, format: 'jwk' });
  assert.ok(verify('sha256', Buffer.from(`${head}.${claims}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://web.push.apple.com');
});

test('a subscription the browser has dropped is forgotten', async () => {
  const state = world(410);
  await state.subscribe(browser());
  await state.tick([parked]);
  await state.tick([climbing]);
  assert.deepEqual(await state.store.get('subs', 'json'), {});
});

test('turning every alert off removes the subscription', async () => {
  const state = world();
  const phone = browser();
  await state.subscribe(phone);
  assert.equal(Object.keys(await state.store.get('subs', 'json')).length, 1);
  await state.subscribe(phone, {});
  assert.deepEqual(await state.store.get('subs', 'json'), {});
});

test('only the app can subscribe, and only to a real delivery service', async () => {
  const state = world();
  const { key } = await (await push(state.relay, 'GET')).json();
  const { keys } = browser();
  const body = (endpoint) => ({ key, subscription: { endpoint, keys }, planes: { 'G-VPRD': 'Rain Bow' } });
  assert.equal((await push(state.relay, 'POST', body(ENDPOINT), 'https://example.com')).status, 403);
  for (const bad of ['https://example.com/x', 'http://web.push.apple.com/x', 'https://push.apple.com.example.com/x', 'nonsense']) {
    assert.equal((await push(state.relay, 'POST', body(bad))).status, 400, bad);
  }
  assert.equal((await push(state.relay, 'POST', { ...body(ENDPOINT), key: 'old' })).status, 409);
  assert.equal((await push(state.relay, 'OPTIONS')).headers.get('access-control-allow-methods'), 'GET, POST');
  assert.equal((await push(createRelay(), 'GET')).status, 501);
  assert.equal(await state.store.get('subs'), null);
});

test('what counts as a take-off', () => {
  const time = 100 * MINUTE;
  const now = { ...climbing, at: time };
  assert.equal(tookOff(now, { alt_baro: 'ground', at: time - 5 * MINUTE }, time), true);
  assert.equal(tookOff(now, undefined, time), true);
  assert.equal(tookOff(now, { alt_baro: 36000, at: time - 45 * MINUTE }, time), true);
  assert.equal(tookOff(now, { alt_baro: 2000, at: time - 5 * MINUTE }, time), false);
  assert.equal(tookOff({ ...now, alt_baro: 36000 }, undefined, time), false);
  assert.equal(tookOff({ ...now, baro_rate: -800 }, undefined, time), false);
  assert.equal(tookOff({ ...now, alt_baro: 'ground' }, { alt_baro: 'ground', at: time }, time), false);
  assert.equal(tookOff({ ...now, at: time - 10 * MINUTE }, { alt_baro: 'ground', at: 0 }, time), false);
});

test('alerts on an iPhone need the app on the Home Screen', () => {
  const win = (over = {}) => ({
    navigator: { userAgent: 'iPhone', serviceWorker: {}, ...over.navigator },
    matchMedia: () => ({ matches: false }),
    PushManager: {}, Notification: {},
    ...over.win,
  });
  assert.match(unavailable('https://relay.test/', win()), /Home Screen/);
  assert.equal(unavailable('https://relay.test/', win({ navigator: { standalone: true } })), null);
  assert.match(unavailable('', win()), /live flights/);
});
