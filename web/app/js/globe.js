// The land as it looks on a globe seen from above one point, cut off cleanly at the edge.
import { LAND } from './land.js';

const rad = (d) => (d * Math.PI) / 180;
const TURN = 2 * Math.PI;
const STEP = 3; // degrees: the longest stretch drawn as a straight line

const unit = (lon, lat) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat))];

/** A ring of longitude, latitude pairs as points on a ball, with long edges broken up. */
function onBall(flat) {
  const points = [];
  for (let i = 0; i < flat.length; i += 2) {
    const [lon, lat] = [flat[i], flat[i + 1]];
    const [toLon, toLat] = [flat[(i + 2) % flat.length], flat[(i + 3) % flat.length]];
    const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(toLon - lon), Math.abs(toLat - lat)) / STEP));
    for (let k = 0; k < pieces; k++) points.push(unit(lon + ((toLon - lon) * k) / pieces, lat + ((toLat - lat) * k) / pieces));
  }
  return points;
}

let shapes = null; // worked out once, when first needed

/** Where a line from a point in sight to one out of sight goes over the edge. */
function edge(a, b) {
  const t = a[2] / (a[2] - b[2]);
  const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
  const length = Math.hypot(x, y) || 1;
  return [x / length, y / length];
}

/** The parts of one shape's rings that are in sight: whole loops, and runs which start and end on the edge. */
function cut(rings, loops, runs) {
  for (const ring of rings) {
    const hidden = ring.findIndex((p) => p[2] < 0);
    if (hidden < 0) {
      loops.push(ring);
      continue;
    }
    let run = null;
    for (let k = 1; k <= ring.length; k++) {
      const before = ring[(hidden + k - 1) % ring.length], p = ring[(hidden + k) % ring.length];
      if (p[2] >= 0) {
        if (!run) run = [edge(p, before)];
        run.push(p);
      } else if (run) {
        run.push(edge(before, p));
        runs.push(run);
        run = null;
      }
    }
  }
}

/** Joins the runs into loops by following the edge of the globe anticlockwise from where each one leaves. */
function join(runs, loops) {
  const starts = runs.map((run) => Math.atan2(run[0][1], run[0][0]));
  const used = new Set();
  for (let first = 0; first < runs.length; first++) {
    if (used.has(first)) continue;
    const loop = [];
    let i = first;
    while (!used.has(i)) {
      used.add(i);
      loop.push(...runs[i]);
      const end = loop[loop.length - 1];
      const leaves = Math.atan2(end[1], end[0]);
      let next = first, least = Infinity;
      for (let j = 0; j < runs.length; j++) {
        if (used.has(j) && j !== first) continue;
        let gap = (starts[j] - leaves + 2 * TURN) % TURN;
        if (gap > TURN - 1e-6) gap = 0; // the same place, give or take rounding
        if (gap < least) [next, least] = [j, gap];
      }
      for (let along = rad(STEP); along < least; along += rad(STEP)) loop.push([Math.cos(leaves + along), Math.sin(leaves + along)]);
      i = next;
    }
    loops.push(loop);
  }
}

/**
 * The land in sight from above `centre`, as shapes made of loops of [x, y] points on a disc of radius 1,
 * x to the east and y to the north. Each shape is to be filled by the even-odd rule, so holes stay open.
 */
export function landFrom(centre) {
  shapes ??= LAND.map((rings) => rings.map(onBall));
  const lat = rad(centre.lat), lon = rad(centre.lon);
  const east = [-Math.sin(lon), Math.cos(lon), 0];
  const north = [-Math.sin(lat) * Math.cos(lon), -Math.sin(lat) * Math.sin(lon), Math.cos(lat)];
  const out = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];
  const dot = (p, axis) => p[0] * axis[0] + p[1] * axis[1] + p[2] * axis[2];
  const seen = [];
  for (const rings of shapes) {
    const loops = [], runs = [];
    cut(rings.map((ring) => ring.map((p) => [dot(p, east), dot(p, north), dot(p, out)])), loops, runs);
    join(runs, loops);
    if (loops.length) seen.push(loops);
  }
  return seen;
}
