export const LHR = { code: 'LHR', city: 'London', lat: 51.4706, lon: -0.46194 };
export const LAX = { code: 'LAX', city: 'Los Angeles', lat: 33.9425, lon: -118.408 };
export const MINUTE = 60_000;

// Shape and values as returned by adsb.lol, trimmed.
export const overAmerica = {
  hex: '406d4c', flight: 'VIR24M ', r: 'G-VCRU', t: 'B789', alt_baro: 37000,
  gs: 499.1, track: 63.59, baro_rate: 71, lat: 38.85878, lon: -102.367978, seen_pos: 0.3,
};

export const reply = (status, body, headers) => async () => new Response(JSON.stringify(body), { status, headers });
