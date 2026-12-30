// The recap animation, drawn on a tall canvas for sharing. Every frame depends only on the time asked for.
// Our own drawings throughout: no airline artwork or logos, and nothing that needs crediting.
import { bearing, greatCircle } from './geo.js';
import { landFrom } from './globe.js';
import { EARTH_MILES } from './recap.js';
import { LIVERY } from './ui.js';

export const WIDTH = 1080;
export const HEIGHT = 1920;

const RED = '#d5102f', PLUM = '#3a1151', NIGHT = '#22092f', WHITE = '#ffffff', PINK = '#ff6b7d', LILAC = '#cdb9dc';
const FONT = 'Montserrat, system-ui, sans-serif';
// Kept clear of the edges that social apps cover with their own buttons and captions.
const LEFT = 90, ROOM = WIDTH - 2 * LEFT;
const WIPE = 0.7; // seconds for the plane to carry one scene into the next

const clamp = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => 1 - (1 - clamp(x)) ** 3;
const number = (n) => Math.round(n).toLocaleString('en-GB');
const many = (n, word, words = `${word}s`) => (n === 1 ? word : words);

function background(ctx, colour) {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

/** Writes a line, made smaller if it wouldn't fit, rising into place once `from` seconds have passed. */
function write(ctx, t, text, y, { size = 64, weight = 700, colour = WHITE, from = 0, x = LEFT, width = ROOM, align = 'left' } = {}) {
  const shown = ease((t - from) / 0.45);
  if (!shown) return;
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  const needs = ctx.measureText(text).width;
  if (needs > width) ctx.font = `${weight} ${Math.floor((size * width) / needs)}px ${FONT}`;
  ctx.globalAlpha *= shown;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.fillText(text, x, y + (1 - shown) * 50);
  ctx.restore();
}

const PARTS = new Map(); // drawn shapes, made once
const shape = (d) => PARTS.get(d) ?? PARTS.set(d, new Path2D(d)).get(d);

/** The little airliner from the map, nose up before turning. `pale` draws a plane not yet flown. */
function plane(ctx, x, y, size, turn = 0, pale = false) {
  const paint = pale
    ? { red: '#cfc5da', body: '#e4deeb', wing: '#d9d1e3', glass: '#beb2cb' }
    : { red: RED, body: WHITE, wing: '#e4e0ea', glass: PLUM };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.scale(size / 48, size / 48);
  ctx.translate(-24, -24);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.9;
  ctx.strokeStyle = pale ? '#b9adc8' : PLUM;
  for (const [part, d] of LIVERY) {
    ctx.fillStyle = paint[part];
    ctx.fill(shape(d));
    if (part !== 'glass') ctx.stroke(shape(d));
  }
  ctx.restore();
}

/** Red tail trails streaming behind a plane heading up. */
function trails(ctx, x, y, length, colour) {
  ctx.save();
  for (const side of [-1, 1]) {
    const fade = ctx.createLinearGradient(0, y, 0, y + length);
    fade.addColorStop(0, colour);
    fade.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(x + side * 92 - 16, y, 32, length);
  }
  ctx.restore();
}

/** Paints the land on a globe seen from above `centre`. */
function land(ctx, centre, x, y, r, colour) {
  ctx.fillStyle = colour;
  for (const loops of landFrom(centre)) {
    ctx.beginPath();
    for (const loop of loops) {
      loop.forEach(([east, north], i) => ctx[i ? 'lineTo' : 'moveTo'](x + east * r, y - north * r));
      ctx.closePath();
    }
    ctx.fill('evenodd');
  }
}

// ---- The scenes. Each draws itself `t` seconds after it starts. ----

function title(ctx, t, s) {
  background(ctx, RED);
  const rise = ease(t / 2.4);
  const y = 2250 - rise * 950;
  trails(ctx, 760, y + 60, 900, 'rgba(255,255,255,0.75)');
  plane(ctx, 760, y, 440);
  write(ctx, t, s.year ? 'My' : 'All my', 430, { size: 110, weight: 600, from: -1 });
  write(ctx, t, s.year || 'flights', 650, { size: s.year ? 280 : 230, weight: 900, from: -1 });
  write(ctx, t, 'with Virgin Atlantic', 770, { size: 62, weight: 600, from: 0.3 });
}

function flights(ctx, t, s) {
  background(ctx, PLUM);
  write(ctx, t, s.year ? `In ${s.year} I took` : 'I’ve taken', 560, { size: 72, weight: 600, colour: LILAC });
  write(ctx, t, number(s.flights * ease(t / 1.4)), 1000, { size: 460, weight: 900, from: 0.1 });
  write(ctx, t, many(s.flights, 'flight'), 1140, { size: 130, weight: 800, colour: PINK, from: 0.3 });
  if (s.longest) {
    write(ctx, t, 'The longest was', 1360, { size: 46, weight: 600, colour: LILAC, from: 1.1 });
    write(ctx, t, `${s.longest.from.city} to ${s.longest.to.city}`, 1440, { size: 64, weight: 800, from: 1.2 });
    write(ctx, t, `${number(s.longest.miles)} miles`, 1515, { size: 46, weight: 600, colour: LILAC, from: 1.3 });
  }
}

function distance(ctx, t, s) {
  background(ctx, WHITE);
  const miles = s.miles * ease(t / 1.6);
  write(ctx, t, 'I flew', 470, { size: 72, weight: 600, colour: PLUM });
  write(ctx, t, number(miles), 690, { size: 250, weight: 900, colour: RED, from: 0.1 });
  write(ctx, t, 'miles', 820, { size: 110, weight: 800, colour: PLUM });
  // A planet with a plane going round it.
  const x = 540, y = 1180, r = 170;
  ctx.fillStyle = PLUM;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  const turned = { lat: 20, lon: t * 40 - 60 };
  land(ctx, turned, x, y, r, '#8d5cab');
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  graticule(ctx, globe(turned, x, y, r));
  const laps = s.miles / EARTH_MILES;
  const travelled = Math.min(laps, 3) * ease((t - 0.3) / 2);
  ctx.strokeStyle = RED;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y, r + 55, -Math.PI / 2, -Math.PI / 2 + Math.min(travelled, 1) * Math.PI * 2);
  ctx.stroke();
  const angle = travelled * Math.PI * 2 - Math.PI / 2;
  plane(ctx, x + Math.cos(angle) * (r + 55), y + Math.sin(angle) * (r + 55), 130, (angle * 180) / Math.PI + 180);
  const round = laps >= 1 ? `${laps.toFixed(1)} times` : `${Math.max(1, Math.round(laps * 100))}% of the way`;
  write(ctx, t, `That’s ${round} round the world`, 1490, { size: 54, weight: 800, colour: PLUM, from: 0.9, x, align: 'center' });
  write(ctx, t, `About ${number(s.hours)} ${many(s.hours, 'hour')} in the air`, 1575, { size: 46, weight: 600, colour: '#655873', from: 1.2, x, align: 'center' });
}

const rad = (d) => (d * Math.PI) / 180;

/** A globe seen from above `centre`. Returns null for places round the back. */
function globe(centre, x, y, r) {
  const lat0 = rad(centre.lat), lon0 = rad(centre.lon);
  return (lat, lon) => {
    const a = rad(lat), o = rad(lon) - lon0;
    if (Math.sin(lat0) * Math.sin(a) + Math.cos(lat0) * Math.cos(a) * Math.cos(o) < 0) return null;
    return [x + r * Math.cos(a) * Math.sin(o), y - r * (Math.cos(lat0) * Math.sin(a) - Math.sin(lat0) * Math.cos(a) * Math.cos(o))];
  };
}

function path(ctx, project, points) {
  let down = false;
  ctx.beginPath();
  for (const [lat, lon] of points) {
    const at = project(lat, lon);
    if (at) ctx[down ? 'lineTo' : 'moveTo'](...at);
    down = Boolean(at);
  }
  ctx.stroke();
}

function graticule(ctx, project) {
  for (let lat = -60; lat <= 60; lat += 30) path(ctx, project, Array.from({ length: 121 }, (_, i) => [lat, i * 3 - 180]));
  for (let lon = -180; lon < 180; lon += 30) path(ctx, project, Array.from({ length: 57 }, (_, i) => [i * 3 - 84, lon]));
}

/**
 * The point to look down on so that the furthest place is as near the middle as it can be, which keeps
 * them all on the near side of the globe.
 */
export function middleOf(places) {
  const unit = ({ lat, lon }) => [Math.cos(rad(lat)) * Math.cos(rad(lon)), Math.cos(rad(lat)) * Math.sin(rad(lon)), Math.sin(rad(lat))];
  const points = places.map(unit);
  const scaled = (v) => v.map((n) => n / (Math.hypot(...v) || 1));
  const near = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let middle = scaled(points.reduce((sum, p) => sum.map((n, i) => n + p[i]), [0, 0, 0]));
  // Each step leans a little less towards whichever place is furthest off.
  for (let step = 1; step <= 200; step++) {
    const furthest = points.reduce((worst, p) => (near(p, middle) < near(worst, middle) ? p : worst));
    middle = scaled(middle.map((n, i) => n + (furthest[i] - n) / (step + 1)));
  }
  const deg = 180 / Math.PI;
  return { lat: Math.asin(middle[2]) * deg, lon: Math.atan2(middle[1], middle[0]) * deg };
}

function map(ctx, t, s) {
  background(ctx, NIGHT);
  write(ctx, t, `${s.airports} ${many(s.airports, 'airport')}`, 390, { size: 130, weight: 900 });
  write(ctx, t, `in ${s.countries} ${many(s.countries, 'country', 'countries')}`, 490, { size: 72, weight: 600, colour: PINK, from: 0.3 });

  const middle = middleOf(s.places);
  // The globe turns gently as the routes are drawn, and comes to rest with every airport in sight.
  const centre = { lat: middle.lat, lon: middle.lon - 25 + 25 * ease(t / 3) };
  const x = 540, y = 1070, r = 450;
  const project = globe(centre, x, y, r);
  ctx.fillStyle = PLUM;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  land(ctx, centre, x, y, r, '#72438f');
  ctx.strokeStyle = 'rgba(205,185,220,0.14)';
  ctx.lineWidth = 2;
  graticule(ctx, project);

  const routes = s.routes.slice(0, 20);
  const each = 2.4 / routes.length;
  ctx.lineCap = 'round';
  routes.forEach((route, i) => {
    const drawn = ease((t - 0.4 - i * each) / 0.9);
    if (!drawn) return;
    const points = greatCircle(route.from, route.to, 80);
    const upTo = points.slice(0, Math.max(2, Math.ceil(points.length * drawn)));
    const width = 7 + Math.min(route.count - 1, 4) * 2;
    // A dark edge first, so the line stands out over land as well as sea.
    for (const [colour, thick] of [[NIGHT, width + 6], ['#ff2d4b', width]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = thick;
      path(ctx, project, upTo);
    }
    const [lat, lon] = upTo[upTo.length - 1];
    const at = project(lat, lon);
    if (at && drawn < 1) {
      const before = points[Math.max(0, upTo.length - 3)];
      plane(ctx, at[0], at[1], 80, bearing({ lat: before[0], lon: before[1] }, { lat, lon }));
    }
  });

  // Codes are left off where they would land on one another.
  const labelled = [];
  ctx.textAlign = 'center';
  ctx.font = `800 34px ${FONT}`;
  for (const place of s.places) {
    const at = project(place.lat, place.lon);
    if (!at) continue;
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(at[0], at[1], 9, 0, Math.PI * 2);
    ctx.fill();
    if (labelled.some(([a, b]) => Math.abs(a - at[0]) < 90 && Math.abs(b - at[1]) < 40)) continue;
    labelled.push(at);
    ctx.fillText(place.code, at[0], at[1] - 20);
  }
  ctx.textAlign = 'left';
}

function route(ctx, t, s) {
  background(ctx, RED);
  const top = s.routes[0];
  write(ctx, t, 'My most flown route', 430, { size: 72, weight: 700 });
  write(ctx, t, top.from.code, 700, { size: 270, weight: 900, from: 0.2 });
  write(ctx, t, top.from.city, 780, { size: 52, weight: 600, from: 0.35 });
  const along = ease((t - 0.5) / 1.4);
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 10;
  ctx.setLineDash([4, 30]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(150, 930);
  ctx.lineTo(150 + 780 * along, 930);
  ctx.stroke();
  ctx.setLineDash([]);
  plane(ctx, 150 + 780 * along, 930, 170, 90);
  write(ctx, t, top.to.code, 1240, { size: 270, weight: 900, from: 0.7, x: WIDTH - LEFT, align: 'right' });
  write(ctx, t, top.to.city, 1320, { size: 52, weight: 600, from: 0.85, x: WIDTH - LEFT, align: 'right' });
  write(ctx, t, `Flown ${top.count} times, counting both ways`, 1500, { size: 54, weight: 800, from: 1.2 });
}

/** Tally marks in fives. */
function marks(ctx, count, x, y) {
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const left = x + Math.floor(i / 5) * 190;
    ctx.beginPath();
    if (i % 5 === 4) {
      ctx.moveTo(left - 20, y + 110);
      ctx.lineTo(left + 140, y + 20);
    } else {
      ctx.moveTo(left + (i % 5) * 40, y);
      ctx.lineTo(left + (i % 5) * 40, y + 130);
    }
    ctx.stroke();
  }
}

function favourite(ctx, t, s, { nameOf }) {
  background(ctx, PLUM);
  const [top, ...rest] = s.planes;
  write(ctx, t, top.count > 1 ? 'The plane I flew most' : 'One of my planes', 370, { size: 68, weight: 700, colour: LILAC });
  plane(ctx, 540, 1500 - ease(t / 1.2) * 800, 560);
  write(ctx, t, nameOf(top.registration), 1120, { size: 150, weight: 900, from: 0.6, x: 540, align: 'center' });
  write(ctx, t, `${top.registration}, ${top.count} ${many(top.count, 'flight')}`, 1200, { size: 50, weight: 600, colour: PINK, from: 0.75, x: 540, align: 'center' });
  if (top.count > 1 && top.count <= 25) {
    const groups = Math.ceil(top.count / 5);
    const width = (groups - 1) * 190 + (Math.min(top.count, 5) > 4 ? 120 : ((top.count - 1) % 5) * 40);
    marks(ctx, Math.floor(top.count * clamp((t - 0.9) / 1.2)), 540 - width / 2, 1260);
  }
  rest.slice(0, 2).forEach((p, i) => {
    write(ctx, t, `Then ${nameOf(p.registration)}, ${p.count} ${many(p.count, 'flight')}`, 1480 + i * 70, { size: 44, weight: 600, colour: LILAC, from: 1.6 + i * 0.2, x: 540, align: 'center' });
  });
}

function fleet(ctx, t, s, { fleet: all }) {
  background(ctx, WHITE);
  const flown = new Set(s.fleet);
  const listed = [...all, ...s.fleet.filter((reg) => !all.includes(reg))];
  const count = listed.filter((reg) => flown.has(reg)).length;
  write(ctx, t, `${count} of ${listed.length}`, 420, { size: 200, weight: 900, colour: RED });
  write(ctx, t, s.year ? `planes flown in ${s.year}` : 'planes in the fleet flown', 520, { size: 62, weight: 700, colour: PLUM, from: 0.2 });
  const columns = 6;
  const rows = Math.ceil(listed.length / columns);
  const gapX = ROOM / columns, gapY = Math.min(130, 1000 / rows);
  // Flown ones first, lighting up one by one.
  const order = [...listed].sort((a, b) => flown.has(b) - flown.has(a));
  order.forEach((reg, i) => {
    const x = LEFT + gapX * (i % columns) + gapX / 2, y = 660 + gapY * Math.floor(i / columns);
    const lit = flown.has(reg) && t > 0.5 + (i / Math.max(1, count)) * 1.4;
    plane(ctx, x, y, Math.min(gapY, 120) * (lit ? 1 : 0.92), 0, !lit);
  });
}

function summary(ctx, t, s, { nameOf, icon }) {
  background(ctx, PLUM);
  ctx.fillStyle = RED;
  ctx.fillRect(0, 1560, WIDTH, HEIGHT - 1560);
  write(ctx, t, s.year ? `My ${s.year} in the air` : 'My flights so far', 330, { size: 84, weight: 900 });
  const figures = [
    [number(s.flights), many(s.flights, 'flight')], [number(s.miles), 'miles'],
    [number(s.hours), `${many(s.hours, 'hour')}, about`], [number(s.airports), many(s.airports, 'airport')],
    [number(s.countries), many(s.countries, 'country', 'countries')],
    // Left out rather than boasting of none, when no flight says which plane it was.
    ...(s.fleet.length ? [[number(s.fleet.length), many(s.fleet.length, 'plane')]] : []),
  ];
  figures.forEach(([figure, word], i) => {
    const x = LEFT + (i % 2) * 470, y = 520 + Math.floor(i / 2) * 210;
    write(ctx, t, figure, y, { size: 110, weight: 900, x, width: 420, from: 0.1 + i * 0.08 });
    write(ctx, t, word, y + 58, { size: 40, weight: 600, colour: PINK, x, width: 420, from: 0.1 + i * 0.08 });
  });
  const lines = [];
  if (s.planes[0]) lines.push(['Most flown plane', `${nameOf(s.planes[0].registration)}, ${s.planes[0].count} ${many(s.planes[0].count, 'flight')}`]);
  if (s.routes[0]?.count > 1) lines.push(['Most flown route', `${s.routes[0].from.city} to ${s.routes[0].to.city}`]);
  else if (s.longest) lines.push(['Longest flight', `${s.longest.from.city} to ${s.longest.to.city}`]);
  lines.forEach(([label, value], i) => {
    write(ctx, t, label, 1210 + i * 170, { size: 40, weight: 600, colour: LILAC, from: 0.7 + i * 0.15 });
    write(ctx, t, value, 1280 + i * 170, { size: 60, weight: 800, from: 0.75 + i * 0.15 });
  });
  if (icon) ctx.drawImage(icon, LEFT, 1620, 150, 150);
  const x = icon ? LEFT + 180 : LEFT;
  write(ctx, t, 'RedTails', 1695, { size: 72, weight: 900, x, from: 0.9 });
  write(ctx, t, 'An unofficial fan app', 1750, { size: 36, weight: 600, x, from: 1 });
}

/** The scenes there's something to say in, with how long each stays up and the colour it opens on. */
export function scenesFor(stats) {
  return [
    ['title', title, 2.6, RED],
    ['flights', flights, 3.2, PLUM],
    ['distance', distance, 3.2, WHITE],
    ['map', map, 4, NIGHT],
    stats.routes[0]?.count > 1 && ['route', route, 3, RED],
    stats.planes.length && ['favourite', favourite, 3.4, PLUM],
    stats.fleet.length && ['fleet', fleet, 3, WHITE],
    ['summary', summary, 4, PLUM],
  ].filter(Boolean).map(([name, draw, seconds, colour]) => ({ name, draw, seconds, colour }));
}

/** `extras` holds nameOf, the registrations of the whole `fleet`, and the app `icon` once loaded. */
export function createFilm(stats, extras) {
  const scenes = scenesFor(stats);
  let start = 0;
  for (const scene of scenes) {
    scene.start = start;
    start += scene.seconds;
  }
  const duration = start;

  function draw(ctx, time) {
    const i = Math.max(0, scenes.findLastIndex((scene) => time >= scene.start));
    const scene = scenes[i], next = scenes[i + 1];
    const into = time - scene.start;
    ctx.save();
    scene.draw(ctx, into, stats, extras);
    ctx.restore();

    // Near the end, a plane climbs the screen and brings the next scene up behind it.
    const left = scene.start + scene.seconds - time;
    if (!next || left > WIPE) return;
    const p = 1 - left / WIPE;
    const edge = HEIGHT + 420 - p * (HEIGHT + 900); // the height of the wipe's middle
    const slope = 130;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, edge + slope);
    ctx.lineTo(WIDTH / 2, edge - slope);
    ctx.lineTo(WIDTH, edge + slope);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.lineTo(0, HEIGHT);
    ctx.clip();
    next.draw(ctx, 0.05 * p, stats, extras);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = scene.colour === RED || next.colour === RED ? WHITE : RED;
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.moveTo(-40, edge + slope + 20);
    ctx.lineTo(WIDTH / 2, edge - slope);
    ctx.lineTo(WIDTH + 40, edge + slope + 20);
    ctx.stroke();
    ctx.restore();
    plane(ctx, WIDTH / 2, edge - slope, 430);
  }

  return { duration, scenes, draw };
}
