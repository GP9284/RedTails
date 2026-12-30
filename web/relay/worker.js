// A Cloudflare Worker that reads live positions for RedTails. adsb.lol doesn't let web
// pages ask it directly, so this asks for them and keeps the answer for a minute.
// Given somewhere to keep them (a KV namespace bound as PLANES) and a timer (a Cron
// Trigger), it also remembers planes that have flown out of range of the receivers, and sends
// a notification when a plane someone asked about takes off.
const SOURCE = 'https://api.adsb.lol/v2/type/A35K,A339,A333,B789';
/** Web addresses allowed to read the relay from a browser. */
const ALLOWED = ['https://gp9284.github.io', 'http://localhost:8000'];
const KEEP_MS = 60_000;
/** How long a last position is remembered. The app drops anything older. */
const REMEMBER_MS = 5 * 60 * 60_000;
const MEMORY = 'seen';
const SUBSCRIBERS = 'subs';
const SIGNING_KEY = 'vapid';
/** The services browsers use to deliver notifications. The relay won't send anywhere else. */
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com)$|^fcm\.googleapis\.com$/;
const MOST_SUBSCRIBERS = 50;
const CONTACT = 'https://github.com/GP9284/RedTails';

/** Virgin Atlantic by callsign, or by registration for when the callsign is missing. */
const wanted = (ac) => /^VIR/i.test(ac.flight?.trim() ?? '') || /^G-V/.test(ac.r ?? '');

const placed = (where) => Number.isFinite(where?.lat) && Number.isFinite(where?.lon);

/** An aircraft cut down to what the app reads, with the time its position was taken. */
function note(ac, time, before) {
  const where = placed(ac) ? ac : ac.lastPosition;
  if (!ac.hex || !placed(where)) return null;
  const { hex, r, t, alt_baro, alt_geom, gs, track, true_heading, baro_rate, geom_rate } = ac;
  const flight = ac.flight?.trim() || before?.flight;
  const at = time - (where.seen_pos ?? 0) * 1000;
  return { hex, flight, r, t, alt_baro, alt_geom, gs, track, true_heading, baro_rate, geom_rate, lat: where.lat, lon: where.lon, at };
}

/** What has been remembered and is still recent. Null if it couldn't be read. */
async function recall(store, time) {
  try {
    const saved = (await store.get(MEMORY, 'json')) ?? {};
    return Object.fromEntries(Object.entries(saved).filter(([, plane]) => time - plane.at <= REMEMBER_MS));
  } catch {
    return null;
  }
}

/** Live positions, plus the last one known for each plane that isn't being received. */
function withRemembered(live, memory, time) {
  const current = new Set(live.filter((ac) => placed(ac) || placed(ac.lastPosition)).map((ac) => ac.hex));
  const older = Object.values(memory)
    .filter((plane) => !current.has(plane.hex))
    .map(({ at, ...plane }) => ({ ...plane, seen_pos: Math.max(0, (time - at) / 1000) }));
  const replaced = new Set(older.map((plane) => plane.hex));
  return [...live.filter((ac) => !replaced.has(ac.hex)), ...older];
}

const bytes = (text) => new TextEncoder().encode(text);
const toBase64 = (data) => btoa(String.fromCharCode(...new Uint8Array(data))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const fromBase64 = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const join = (...parts) => new Uint8Array(parts.flatMap((part) => [...new Uint8Array(part)]));

async function derive(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

/** Encrypts a notification so that only the browser it's for can read it (RFC 8291). */
export async function encrypt(text, p256dh, auth) {
  const theirs = fromBase64(p256dh);
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const theirKey = await crypto.subtle.importKey('raw', theirs, curve, false, []);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, pair.privateKey, 256);
  const material = await derive(shared, fromBase64(auth), join(bytes('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', await derive(material, salt, bytes('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await derive(material, salt, bytes('Content-Encoding: nonce\0'), 12);
  // The 2 marks the end of the only record.
  const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(bytes(text), [2]));
  return join(salt, [0, 0, 16, 0, ours.length], ours, sealed);
}

/** The key the relay signs notifications with. Made the first time it's needed and kept in the store. */
async function signingKey(store) {
  const saved = await store.get(SIGNING_KEY, 'json');
  if (saved) return saved;
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const made = {
    jwk: await crypto.subtle.exportKey('jwk', pair.privateKey),
    publicKey: toBase64(await crypto.subtle.exportKey('raw', pair.publicKey)),
  };
  await store.put(SIGNING_KEY, JSON.stringify(made));
  return made;
}

/** Proves to the delivery service who is sending (RFC 8292). */
async function signature(endpoint, { jwk, publicKey }, time) {
  const part = (value) => toBase64(bytes(JSON.stringify(value)));
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(time / 1000) + 12 * 3600, sub: CONTACT };
  const unsigned = `${part({ typ: 'JWT', alg: 'ES256' })}.${part(claims)}`;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signed = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(unsigned));
  return `vapid t=${unsigned}.${toBase64(signed)}, k=${publicKey}`;
}

const flying = (plane) => Number.isFinite(plane?.alt_baro);

/** True when a plane is in the air and wasn't before. `before` is what was last remembered of it. */
export function tookOff(plane, before, time) {
  if (!flying(plane) || time - plane.at > 5 * 60_000) return false;
  if (before?.alt_baro === 'ground') return true;
  // It may not have been heard on the ground: climbing low down, after a gap, is a take-off too.
  return (!before || time - before.at > 30 * 60_000) && plane.alt_baro < 10_000 && plane.baro_rate > 500;
}

/** A subscription as sent by the app, or null if it isn't one. */
function subscriber(body) {
  const { endpoint, keys } = body?.subscription ?? {};
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !PUSH_HOSTS.test(url.hostname) || endpoint.length > 1000) return null;
  if (!/^[\w-]{80,100}$/.test(keys?.p256dh) || !/^[\w-]{20,30}$/.test(keys?.auth)) return null;
  const planes = Object.entries(body.planes ?? {})
    .filter(([reg, name]) => /^G-V[A-Z]{3}$/.test(reg) && typeof name === 'string')
    .slice(0, 60)
    .map(([reg, name]) => [reg, name.slice(0, 40)]);
  return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth }, planes: Object.fromEntries(planes) };
}

export function createRelay({ fetchImpl = fetch, now = Date.now, key, store } = {}) {
  // Only the finished answer is kept: a Worker can't share a request still in progress.
  let saved = null;

  async function ask() {
    try {
      const headers = { 'user-agent': 'RedTails (+https://github.com/GP9284/RedTails)' };
      // Without a key, the daily allowance is shared with everyone else on Cloudflare's addresses.
      if (key) headers['x-api-key'] = key;
      const res = await fetchImpl(SOURCE, { headers });
      if (!res.ok) {
        // Enough to tell a key that isn't set from an allowance that's used up. Never the key itself.
        const why = {
          message: 'Source unavailable',
          keySent: Boolean(key),
          limit: res.headers.get('x-ratelimit-limit'),
          remaining: res.headers.get('x-ratelimit-remaining'),
        };
        return { status: res.status, retryAfter: res.headers.get('retry-after'), body: JSON.stringify(why) };
      }
      const { ac } = await res.json();
      return { status: 200, ac: ac.filter(wanted) };
    } catch {
      return { status: 502, body: '{"message":"Source unavailable"}' };
    }
  }

  async function answerNow() {
    const answer = await ask();
    if (!answer.ac) return answer;
    const memory = store ? await recall(store, now()) : null;
    const ac = memory ? withRemembered(answer.ac, memory, now()) : answer.ac;
    return { status: 200, body: JSON.stringify({ ac }) };
  }

  /** Where the flight is going, for the notification. Empty if it isn't known. */
  async function journey(callsign) {
    try {
      const res = await fetchImpl(`https://api.adsbdb.com/v0/callsign/${encodeURIComponent(callsign)}`);
      const { origin, destination } = (await res.json()).response.flightroute;
      return `${origin.municipality} to ${destination.municipality}`;
    } catch {
      return '';
    }
  }

  async function notify(departed, time) {
    const all = (await store.get(SUBSCRIBERS, 'json')) ?? {};
    let gone = false;
    for (const plane of departed) {
      const waiting = Object.values(all).filter((one) => one.planes[plane.r]);
      if (!waiting.length) continue;
      const callsign = plane.flight ?? '';
      const number = /^VIR0*(\d+)/.exec(callsign)?.[1];
      const body = [number && `VS${number}`, await journey(callsign)].filter(Boolean).join(', ');
      const keys = await signingKey(store);
      for (const { endpoint, keys: theirs, planes } of waiting) {
        try {
          const message = JSON.stringify({ title: `${planes[plane.r]} has taken off`, body, tag: plane.r, url: `./#${callsign}` });
          const res = await fetchImpl(endpoint, {
            method: 'POST',
            headers: {
              authorization: await signature(endpoint, keys, time),
              'content-encoding': 'aes128gcm',
              'content-type': 'application/octet-stream',
              ttl: '3600',
              urgency: 'high',
            },
            body: await encrypt(message, theirs.p256dh, theirs.auth),
          });
          // The browser has given up this subscription, so forget it.
          if (res.status === 404 || res.status === 410) {
            delete all[endpoint];
            gone = true;
          }
        } catch {
          // One that can't be reached mustn't stop the others.
        }
      }
    }
    if (gone) await store.put(SUBSCRIBERS, JSON.stringify(all));
  }

  /** `/push`: the app fetches the key to subscribe with, then says which planes it wants to hear about. */
  async function subscriptions(request, headers) {
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    if (request.method === 'OPTIONS') {
      headers.set('access-control-allow-methods', 'GET, POST');
      headers.set('access-control-allow-headers', 'content-type');
      return new Response(null, { status: 204, headers });
    }
    if (!store) return reply(501, { message: 'Alerts need the PLANES store' });
    if (request.method === 'GET') return reply(200, { key: (await signingKey(store)).publicKey });
    if (request.method !== 'POST') return reply(405, { message: 'Method not allowed' });
    if (!ALLOWED.includes(request.headers.get('origin'))) return reply(403, { message: 'Not allowed' });

    let body;
    try {
      body = await request.json();
    } catch {
      body = null;
    }
    const one = subscriber(body);
    if (!one) return reply(400, { message: 'Not a subscription' });
    if (body.key !== (await signingKey(store)).publicKey) return reply(409, { message: 'Subscribe again' });
    const all = (await store.get(SUBSCRIBERS, 'json')) ?? {};
    if (Object.keys(one.planes).length) {
      if (!all[one.endpoint] && Object.keys(all).length >= MOST_SUBSCRIBERS) return reply(429, { message: 'Full' });
      all[one.endpoint] = one;
    } else {
      delete all[one.endpoint];
    }
    await store.put(SUBSCRIBERS, JSON.stringify(all));
    return reply(200, { planes: Object.keys(one.planes) });
  }

  async function handle(request) {
    const origin = request.headers.get('origin');
    const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' });
    if (ALLOWED.includes(origin)) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-expose-headers', 'retry-after');
    }
    if (new URL(request.url).pathname === '/push') return subscriptions(request, headers);
    if (request.method !== 'GET') return new Response('{"message":"Method not allowed"}', { status: 405, headers });

    if (!saved || now() >= saved.until) {
      const answer = await answerNow();
      const wait = Math.max(KEEP_MS, (Number(answer.retryAfter) || 0) * 1000);
      saved = { ...answer, until: now() + wait };
    }
    if (saved.retryAfter) headers.set('retry-after', saved.retryAfter);
    return new Response(saved.body, { status: saved.status, headers });
  }

  /** Run by the timer: notes where every plane in range is. Only this writes to the store. */
  handle.remember = async () => {
    if (!store) return;
    const { ac } = await ask();
    if (!ac) return;
    const time = now();
    const memory = await recall(store, time);
    if (!memory) return; // rather than overwrite what couldn't be read
    const departed = [];
    for (const one of ac) {
      const before = memory[one.hex];
      const plane = note(one, time, before);
      if (!plane) continue;
      if (tookOff(plane, before, time)) departed.push(plane);
      memory[one.hex] = plane;
    }
    // Kept first, so that a notification that fails can't be sent over and over.
    await store.put(MEMORY, JSON.stringify(memory));
    if (departed.length) await notify(departed, time);
  };

  return handle;
}

let relay;
// The key is a secret set on the Worker in Cloudflare. It is never written in this file.
const start = (env) => (relay ??= createRelay({ key: env?.ADSB_LOL_KEY, store: env?.PLANES }));
export default {
  fetch: (request, env) => start(env)(request),
  scheduled: (event, env) => start(env).remember(),
};
