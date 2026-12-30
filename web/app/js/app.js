// The screen: the lists, the map and keeping them up to date.
import { createChecklist } from './checklist.js';
import { RELAY_URL } from './config.js';
import { createFeed } from './feed.js';
import { airportsAt, sift } from './filters.js';
import { AIRCRAFT_TYPES, Tracker } from './flights.js';
import { createLogbook } from './logbook.js';
import { createMap } from './map.js';
import { NOSE_ART_PAGE } from './names.js';
import { findPhotos } from './photos.js';
import { sampleAircraft, sampleRoute } from './samples.js';
import { createRouteLookup, fetchAircraft } from './sources.js';
import { h, planeIcon } from './ui.js';

const $ = (id) => document.getElementById(id);
const sample = !RELAY_URL;
// Named, as every app on the same GitHub Pages address shares this storage.
const SAVED = 'redtails.seen';

function remembered() {
  try {
    return JSON.parse(localStorage.getItem(SAVED)) ?? [];
  } catch {
    return [];
  }
}

const tracker = new Tracker(sample ? [] : remembered());
const update = createFeed({
  tracker,
  loadAircraft: sample ? sampleAircraft : () => fetchAircraft(RELAY_URL),
  lookupRoute: sample ? sampleRoute : createRouteLookup(),
});

let data = { updatedAt: null, flights: [], error: null, retryAfterSeconds: 0 };
let selected = location.hash.slice(1).toUpperCase() || null;
let framed = false;
const logbook = createLogbook(() => localStorage);
let unsaved = false; // the last tick couldn't be saved
const checklist = createChecklist(logbook, tick);

/** Ticks or unticks a plane, then redraws both lists that show it. */
function tick(registration, flown) {
  unsaved = !logbook.set(registration, flown);
  renderList();
  checklist.draw(unsaved);
}

function showPlanes(on) {
  document.querySelector('main').classList.toggle('show-planes', on);
  $('live').hidden = on;
  $('hangar').hidden = !on;
  $('tab-live').setAttribute('aria-pressed', String(!on));
  $('tab-planes').setAttribute('aria-pressed', String(on));
  if (on) {
    checklist.draw(unsaved);
  } else {
    map?.resize();
    frameOnce();
  }
}

/** Fits the map to the flights the first time there are some and the map is on screen. */
function frameOnce() {
  if (framed || !data.flights.length || !$('map').offsetWidth) return;
  framed = true;
  map?.frame(shown(), selected);
}
const map = createMap($('map'), (callsign) => select(callsign));

const title = (f) => f.flightNumber ?? f.callsign;

const PICKS = ['from', 'to', 'status', 'type'];
const filters = () => ({ query: $('search').value, ...Object.fromEntries(PICKS.map((id) => [id, $(id).value])) });
/** The flights the list and the map show, after searching and filtering. */
const shown = () => sift(data.flights, filters());

/** Offers the airports that the listed flights go from and to, keeping whatever is chosen. */
function renderAirports() {
  for (const [id, end, word] of [['from', 'origin', 'From'], ['to', 'destination', 'To']]) {
    const select = $(id);
    const chosen = select.value;
    const found = airportsAt(data.flights, end);
    if (chosen && !found.some(([code]) => code === chosen)) found.push([chosen, '']);
    // Left alone when nothing has changed, so an open menu isn't disturbed.
    if (select.dataset.offered === found.join()) continue;
    select.dataset.offered = found.join();
    select.replaceChildren(h('option', { value: '' }, `${word} anywhere`),
      ...found.map(([code, city]) => h('option', { value: code }, [word, code, city].filter(Boolean).join(' '))));
    select.value = chosen;
  }
}

function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

const ago = (time) => `${duration(Math.max(1, Math.round((Date.now() - time) / 60_000)))} ago`;

const FIVE_MINUTES = 300_000;
const toFive = (time) => Math.round(time / FIVE_MINUTES) * FIVE_MINUTES;

/** A time where the reader is, with the day when it isn't today. */
function clock(time) {
  const when = new Date(time);
  const at = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return when.toDateString() === new Date().toDateString()
    ? at
    : `${at} ${when.toLocaleDateString('en-GB', { weekday: 'short' })}`;
}

const pair = ([key, value]) => h('span', { class: 'pair' }, h('span', { class: 'key' }, key), h('span', { class: 'value' }, value));
const link = (href, ...children) => h('a', { href, target: '_blank', rel: 'noopener' }, ...children);

const stillness = matchMedia('(prefers-reduced-motion: reduce)');

/** One picture with its credit, which the licence requires. */
function slide(photo, plane, f) {
  const figure = h('figure', { class: 'slide' });
  const image = h('img', {
    src: photo.src,
    width: photo.width,
    height: photo.height,
    loading: 'lazy',
    alt: `${photo.closeUp ? 'The nose of ' : ''}${plane}, a Virgin Atlantic ${f.aircraft ?? 'aircraft'} (${f.registration})`,
    onerror: () => figure.replaceChildren(h('p', { class: 'photo-note' }, 'This photo couldn’t load.')),
  });
  const licence = photo.licenceUrl ? link(photo.licenceUrl, photo.licence) : photo.licence;
  figure.append(
    link(photo.page, image),
    h('figcaption', {}, photo.closeUp ? 'Nose close-up: ' : 'Photo: ', link(photo.page, photo.artist),
      photo.licence && ', ', photo.licence && licence),
  );
  return figure;
}

/** The pictures side by side, to swipe through, with buttons for a mouse or keyboard. */
function swipeable(found, plane, f) {
  const slides = found.map((photo) => slide(photo, plane, f));
  if (slides.length === 1) return slides;
  const count = h('span', { 'aria-live': 'polite' });
  const show = (at) => { count.textContent = `${at + 1} of ${slides.length}, swipe for more`; };
  const strip = h('div', {
    class: 'strip',
    role: 'group',
    'aria-label': `Photos of ${plane}`,
    onscroll: () => {
      if (!strip.clientWidth) return;
      strip.dataset.at = strip.scrollLeft; // a redraw puts it back here
      show(Math.round(strip.scrollLeft / strip.clientWidth));
    },
  }, slides);
  const button = (by, label, mark) => h('button', {
    type: 'button',
    'aria-label': label,
    onclick: () => strip.scrollBy({ left: by * strip.clientWidth, behavior: stillness.matches ? 'auto' : 'smooth' }),
  }, mark);
  show(0);
  return [strip, h('div', { class: 'swipe' }, button(-1, 'Previous photo', '‹'), count, button(1, 'Next photo', '›'))];
}

// Kept between redraws, so a refresh doesn't fetch or flash the pictures again.
const photos = new Map();

function photoFor(f) {
  const reg = f.registration;
  if (!reg) return null;
  const plane = f.name ?? reg;
  const known = photos.get(reg);
  if (known) return known;

  const holder = h('div', { class: 'photo' }, h('p', { class: 'photo-note photo-wait' }, 'Looking for a photo…'));
  photos.set(reg, holder);
  const say = (text) => holder.replaceChildren(h('p', { class: 'photo-note' }, text));

  findPhotos(reg).then((found) => {
    if (!found.length) return say(`No photo of ${plane} yet.`);
    holder.replaceChildren(...swipeable(found, plane, f));
  }, () => {
    say('The photo couldn’t load.');
    setTimeout(() => photos.delete(reg), 60_000); // then try again
  });
  return holder;
}

const noseArtLine = (f) => f.noseArt && h('p', { class: 'nose-art' },
  'Nose art: ', h('strong', {}, f.noseArt), '. ', link(NOSE_ART_PAGE, 'See it on Virgin’s site'));

/** Take-off, landing and flight time. A ~ marks an estimate. */
function times(f) {
  if (f.lat === null) return h('p', { class: 'times-note' }, 'No times, as it isn’t sending its position.');
  if (!f.landingAt) {
    return h('p', { class: 'times-note' }, f.route ? 'Times appear once it’s flying.' : 'No times, as the route isn’t known.');
  }
  const seen = f.tookOffAt !== null && f.tookOffAt !== undefined;
  return h('div', { class: 'times' },
    [
      ['Took off', seen ? clock(f.takeoffAt) : `~${clock(toFive(f.takeoffAt))}`],
      ['Due to land', `~${clock(toFive(f.landingAt))}`],
      ['Flight time', `~${duration(toFive(f.landingAt - f.takeoffAt) / 60_000)}`],
    ].map(pair),
    h('p', { class: 'times-note' }, '~ is an estimate from distance and speed. Times are yours locally.'));
}

function routeBar(f) {
  if (!f.route) return h('span', { class: 'no-route' }, 'Route not known');
  const { origin, destination } = f.route;
  // How far it has got is only drawn when it's known.
  const known = f.progress !== null;
  const line = h('span', { class: 'line' }, known && h('span', { class: 'flown' }), known && h('span', { class: 'mini-plane' }, planeIcon(90)));
  if (known) line.style.setProperty('--progress', f.progress.toFixed(3));
  return h('span', { class: 'route' },
    h('span', { class: 'code' }, origin.code),
    line,
    h('span', { class: 'code' }, destination.code),
    h('span', { class: 'city from' }, origin.city),
    h('span', { class: 'city to' }, destination.city));
}

/** "I've flown on this plane": it follows the aircraft, whichever flight it's on. */
function flownTick(f) {
  const reg = f.registration;
  if (!reg) return null;
  const box = h('input', {
    type: 'checkbox',
    'data-tick': reg,
    checked: logbook.has(reg),
    onchange: () => tick(reg, box.checked),
  });
  return [
    h('label', { class: 'tick' }, box, 'I’ve flown on this plane'),
    unsaved && h('p', { class: 'times-note' }, 'Your browser isn’t letting this save, so it will be forgotten when you close the app.'),
  ];
}

function details(f) {
  const rows = [
    ['Flight', f.flightNumber],
    ['Aircraft', f.aircraft],
    ['Registration', f.registration],
    ['Callsign', f.callsign],
    ['Altitude', !f.onGround && f.altitudeFt !== null && `${f.altitudeFt.toLocaleString('en-GB')} ft`],
    ['Ground speed', f.speedKt !== null && `${Math.round(f.speedKt * 1.15078)} mph`],
  ].filter(([, value]) => value);
  return h('div', { class: 'details' }, rows.map(pair));
}

function row(f) {
  const chosen = f.callsign === selected;
  const arriving = f.minutesToGo !== null && `Lands ~${clock(toFive(f.landingAt))}, about ${duration(f.minutesToGo)} to go`;
  let note = f.outOfRange ? `Last position ${ago(f.seenAt)}` : arriving;
  if (f.lat === null) note = f.outOfRange ? `Last heard ${ago(f.seenAt)}` : 'Not sending its position, so it isn’t on the map';
  return h('li', {}, h('button', {
    type: 'button',
    class: f.outOfRange || f.onGround ? 'flight quiet' : 'flight',
    'data-callsign': f.callsign,
    'aria-pressed': String(chosen),
    onclick: () => select(chosen ? null : f.callsign),
  },
  // The plane's name leads, with the flight number beside it.
  h('span', { class: 'heading' },
    h('span', { class: 'name' }, f.name ?? title(f)),
    f.name && h('span', { class: 'flight-no' }, title(f)),
    logbook.has(f.registration) && h('span', { class: 'been' }, '✓ Flown')),
  h('span', { class: 'status' }, f.status),
  routeBar(f),
  note && h('span', { class: 'note' }, note)),
  chosen && h('div', { class: 'more' }, flownTick(f), photoFor(f), noseArtLine(f), times(f), details(f)));
}

const rowFor = (callsign) => $('flights').querySelector(`[data-callsign="${CSS.escape(callsign)}"]`);

function renderList() {
  renderAirports();
  const visible = shown();
  const { query, ...picked } = filters();
  const picks = Object.values(picked).filter(Boolean).length;
  $('show-filters').textContent = picks ? `Filters (${picks})` : 'Filters';
  const narrowed = Boolean(picks || query.trim());
  $('showing').hidden = !narrowed || !data.updatedAt;
  $('shown-count').textContent = `Showing ${visible.length} of ${data.flights.length}`;
  const active = document.activeElement;
  const focused = active?.dataset?.callsign;
  const ticking = active?.dataset?.tick;
  $('flights').replaceChildren(...visible.map(row));
  // Moving an element sends its scrolling back to the start.
  for (const strip of $('flights').querySelectorAll('.strip')) strip.scrollLeft = Number(strip.dataset.at ?? 0);
  if (focused) rowFor(focused)?.focus({ preventScroll: true });
  else if (ticking) $('flights').querySelector(`[data-tick="${CSS.escape(ticking)}"]`)?.focus({ preventScroll: true });
  else if (active?.isConnected) active.focus({ preventScroll: true }); // a photo credit that was moved

  const empty = $('empty');
  empty.hidden = visible.length > 0 || !data.updatedAt;
  empty.textContent = data.flights.length
    ? 'No flights match. Change or clear the filters.'
    : 'No Virgin Atlantic aircraft are in view right now. This list checks again every minute.';
}

function renderHeader() {
  const airborne = data.flights.filter((f) => !f.onGround && !f.outOfRange).length;
  $('count').textContent = data.updatedAt
    ? `${airborne} ${airborne === 1 ? 'flight' : 'flights'} in view`
    : data.error ? 'Flights unavailable' : 'Finding flights…';
  $('updated').textContent = data.updatedAt
    ? `Updated ${new Date(data.updatedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`
    : '';

  const problem = !navigator.onLine ? 'You’re offline.' : data.error;
  const message = sample
    ? 'Sample flights. Live positions aren’t connected yet.'
    : problem && `${problem} ${data.updatedAt ? 'Positions may be out of date.' : 'Trying again shortly.'}`;
  $('notice').hidden = !message;
  $('notice').textContent = message || '';
}

function render() {
  renderHeader();
  renderList();
  map?.draw(shown(), selected);
}

/** After a filter changes: lets go of a plane that's now hidden, and moves the map to what's left. */
function refine() {
  if (selected && data.flights.length && !shown().some((f) => f.callsign === selected)) {
    selected = null;
    history.replaceState(null, '', location.pathname);
  }
  render();
  map?.frame(shown(), selected);
}

function showFilters(open) {
  $('sift').hidden = !open;
  $('show-filters').setAttribute('aria-expanded', String(open));
  // They sit at the top of the list, which may have been scrolled away.
  if (open) $('live-scroller').scrollTop = 0;
}

function select(callsign) {
  if (!$('hangar').hidden) showPlanes(false); // a plane tapped on the map beside "My planes"
  selected = callsign;
  history.replaceState(null, '', callsign ? `#${callsign}` : location.pathname);
  render();
  map?.frame(shown(), selected);
  if (callsign) rowFor(callsign)?.closest('li').scrollIntoView({ block: 'nearest' });
}

// Only ask for positions while the app is on screen, to stay within the data source's daily limit.
let timer = null;
let busy = false;
async function refresh() {
  clearTimeout(timer);
  if (document.hidden || busy) return;
  busy = true;
  data = await update();
  busy = false;
  if (!sample && data.updatedAt) {
    try {
      localStorage.setItem(SAVED, JSON.stringify(tracker.save()));
    } catch {
      // Storage is full or blocked, so flights out of range are only remembered until the app closes.
    }
  }
  render();
  frameOnce();
  timer = setTimeout(refresh, Math.max(60, data.retryAfterSeconds) * 1000);
}

if (!map) {
  $('map').classList.add('map-missing');
  $('map').textContent = 'The map could not load. The flight list still works.';
}
$('type').append(...Object.entries(AIRCRAFT_TYPES).map(([value, name]) => h('option', { value }, name)));
$('search').addEventListener('input', () => {
  renderList();
  map?.draw(shown(), selected);
});
// The map moves once the search is finished, not at every letter.
$('search').addEventListener('keydown', (event) => {
  if (event.key !== 'Enter') return;
  $('search').blur();
  refine();
});
for (const id of PICKS) $(id).addEventListener('change', refine);
$('show-filters').addEventListener('click', () => showFilters($('sift').hidden));
$('clear').addEventListener('click', () => {
  for (const id of ['search', ...PICKS]) $(id).value = '';
  refine();
});
// There's room to have them open on a wide screen. On a phone they'd crowd out the list.
showFilters(matchMedia('(min-width: 761px)').matches);
$('tab-live').addEventListener('click', () => showPlanes(false));
$('tab-planes').addEventListener('click', () => showPlanes(true));
checklist.draw();
document.addEventListener('visibilitychange', refresh);
refresh();

navigator.serviceWorker?.register('sw.js').catch(() => {});
