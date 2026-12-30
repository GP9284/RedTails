// A Cloudflare Worker that reads live positions for RedTails. adsb.lol doesn't let web
// pages ask it directly, so this asks for them and keeps the answer for a minute.
const SOURCE = 'https://api.adsb.lol/v2/type/A35K,A339,A333,B789';
/** Web addresses allowed to read the relay from a browser. */
const ALLOWED = ['https://gp9284.github.io', 'http://localhost:8000'];
const KEEP_MS = 60_000;

/** Virgin Atlantic by callsign, or by registration for when the callsign is missing. */
const wanted = (ac) => /^VIR/i.test(ac.flight?.trim() ?? '') || /^G-V/.test(ac.r ?? '');

export function createRelay({ fetchImpl = fetch, now = Date.now, key } = {}) {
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
      return { status: 200, body: JSON.stringify({ ac: ac.filter(wanted) }) };
    } catch {
      return { status: 502, body: '{"message":"Source unavailable"}' };
    }
  }

  return async function handle(request) {
    const origin = request.headers.get('origin');
    const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store', vary: 'origin' });
    if (ALLOWED.includes(origin)) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-expose-headers', 'retry-after');
    }
    if (request.method !== 'GET') return new Response('{"message":"Method not allowed"}', { status: 405, headers });

    if (!saved || now() >= saved.until) {
      const answer = await ask();
      const wait = Math.max(KEEP_MS, (Number(answer.retryAfter) || 0) * 1000);
      saved = { ...answer, until: now() + wait };
    }
    if (saved.retryAfter) headers.set('retry-after', saved.retryAfter);
    return new Response(saved.body, { status: saved.status, headers });
  };
}

let relay;
export default {
  // The key is a secret set on the Worker in Cloudflare. It is never written in this file.
  fetch: (request, env) => (relay ??= createRelay({ key: env?.ADSB_LOL_KEY }))(request),
};
