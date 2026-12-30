// A Cloudflare Worker that reads live positions for RedTails. adsb.lol doesn't let web
// pages ask it directly, so this asks for them and keeps the answer for a minute.
// Given somewhere to keep them (a KV namespace bound as PLANES) and a timer (a Cron
// Trigger), it also remembers planes that have flown out of range of the receivers.
const SOURCE = 'https://api.adsb.lol/v2/type/A35K,A339,A333,B789';
/** Web addresses allowed to read the relay from a browser. */
const ALLOWED = ['https://gp9284.github.io', 'http://localhost:8000'];
const KEEP_MS = 60_000;
/** How long a last position is remembered. The app drops anything older. */
const REMEMBER_MS = 5 * 60 * 60_000;
const MEMORY = 'seen';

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

  async function handle(request) {
    const origin = request.headers.get('origin');
    const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' });
    if (ALLOWED.includes(origin)) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-expose-headers', 'retry-after');
    }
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
    for (const one of ac) {
      const plane = note(one, time, memory[one.hex]);
      if (plane) memory[one.hex] = plane;
    }
    await store.put(MEMORY, JSON.stringify(memory));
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
