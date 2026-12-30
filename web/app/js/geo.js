// Great-circle maths, shared by the server and the browser.
const R_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearing(a, b) {
  const dLon = rad(b.lon - a.lon);
  const y = Math.sin(dLon) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** Points along the great circle from a to b, as [lat, lon] pairs with no jump at ±180°. */
export function greatCircle(a, b, steps = 64) {
  const d = distanceKm(a, b) / R_KM;
  if (d === 0) return [[a.lat, a.lon], [b.lat, b.lon]];
  const points = [];
  let previousLon = a.lon;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const p = Math.sin((1 - f) * d) / Math.sin(d);
    const q = Math.sin(f * d) / Math.sin(d);
    const x = p * Math.cos(rad(a.lat)) * Math.cos(rad(a.lon)) + q * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon));
    const y = p * Math.cos(rad(a.lat)) * Math.sin(rad(a.lon)) + q * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon));
    const z = p * Math.sin(rad(a.lat)) + q * Math.sin(rad(b.lat));
    const lat = deg(Math.atan2(z, Math.hypot(x, y)));
    let lon = deg(Math.atan2(y, x));
    while (lon - previousLon > 180) lon -= 360;
    while (lon - previousLon < -180) lon += 360;
    previousLon = lon;
    points.push([lat, lon]);
  }
  return points;
}
