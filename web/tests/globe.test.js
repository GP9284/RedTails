import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landFrom } from '../app/js/globe.js';
import { LAND } from '../app/js/land.js';

const rad = Math.PI / 180;

/** Whether a point is inside loops of [x, y] points, by the even-odd rule. */
function inside(x, y, loops) {
  let odd = false;
  for (const loop of loops) {
    for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
      const [ax, ay] = loop[i], [bx, by] = loop[j];
      if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
    }
  }
  return odd;
}

const flat = LAND.map((rings) => rings.map((r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]])));
const onMap = (lon, lat) => flat.some((loops) => inside(lon, lat, loops));
const onGlobe = (x, y, shapes) => shapes.some((loops) => inside(x, y, loops));

/** The longitude and latitude under a point of the globe's disc. */
function under(x, y, centre) {
  const z = Math.sqrt(1 - x * x - y * y);
  const lat0 = centre.lat * rad;
  const lat = Math.asin(z * Math.sin(lat0) + y * Math.cos(lat0)) / rad;
  const lon = centre.lon + Math.atan2(x, z * Math.cos(lat0) - y * Math.sin(lat0)) / rad;
  return [((lon + 540) % 360) - 180, lat];
}

test('known places are land or sea', () => {
  assert.ok(onMap(-1.5, 52.5), 'England');
  assert.ok(onMap(-100, 40), 'United States');
  assert.ok(!onMap(-40, 35), 'mid Atlantic');
  assert.ok(!onMap(51, 42), 'the Caspian Sea, a hole in the land');
});

test('the globe shows land where the map has it, from all round the world', () => {
  // Includes views where a continent lies both in sight and right round the back.
  for (const lat of [-35, 0, 20, 40, 65]) {
    for (let lon = -180; lon < 180; lon += 20) {
      const centre = { lat, lon };
      const shapes = landFrom(centre);
      let checked = 0, agreed = 0;
      for (let x = -0.93; x <= 0.93; x += 0.06) {
        for (let y = -0.93; y <= 0.93; y += 0.06) {
          if (x * x + y * y > 0.9) continue; // the very edge is too squashed to compare point by point
          checked++;
          if (onMap(...under(x, y, centre)) === onGlobe(x, y, shapes)) agreed++;
        }
      }
      assert.ok(agreed / checked > 0.98, `from ${lat}, ${lon}: only ${((100 * agreed) / checked).toFixed(1)}% right`);
    }
  }
});

test('nothing is drawn outside the globe', () => {
  for (const loops of landFrom({ lat: 30, lon: 100 })) {
    for (const loop of loops) for (const [x, y] of loop) assert.ok(x * x + y * y < 1.000001);
  }
});
