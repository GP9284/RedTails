// The screen: the lists, the map and keeping them up to date.
import { createAlerts } from './alerts.js';
import { createArrivals } from './arrivalsview.js';
import { makeBackup, readBackup } from './backup.js';
import { createChecklist, timesFlown } from './checklist.js';
import { RELAY_URL } from './config.js';
import { flightOf, nearest, parseFlight } from './extras.js';
import { createFeed } from './feed.js';
import { airportsAt, sift } from './filters.js';
import { AIRCRAFT_TYPES, Tracker } from './flights.js';
import { ago, clock, duration, isoDay, toFive } from './format.js';
import { createJournal } from './journal.js';
import { createLogbookView } from './logbookview.js';
import { createMap } from './map.js';
import { NOSE_ART_PAGE, planeName } from './names.js';
import { findPhotos } from './photos.js';
import { tally } from './recap.js';
import { createRecapView } from './recapview.js';
import { sampleAircraft, sampleRoute } from './samples.js';
import { createRouteLookup, fetchAircraft } from './sources.js';
import { createTicks, FLOWN, SPOTTED } from './ticks.js';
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
const storage = () => localStorage;
const flown = createTicks(storage, FLOWN);
const spotted = createTicks(storage, SPOTTED);
const journal = createJournal(storage);
const nameOf = (registration) => planeName(registration) ?? registration;
const alerts = createAlerts({ url: RELAY_URL, storage, nameOf });
let unsaved = false; // the last tick couldn't be saved
const checklist = createChecklist({
  flown, spotted, alerts, journal,
  onFlown: (registration, on) => tick(flown, registration, on),
  onSpotted: (registration, on) => tick(spotted, registration, on),
  onAlert: setAlert,
});
const arrivals = createArrivals((callsign) => select(callsign));
const logbookView = createLogbookView({
  journal,
  nameOf,
  onAdded: (registration) => tick(flown, registration, true),
  onChanged: () => {
    renderList();
    checklist.draw(unsaved);
  },
  onRecap: () => recapView.open(),
  backup: saveBackup,
  restore,
});

const recapView = createRecapView({ journal, flown, nameOf });

/** Ticks or unticks a plane, then redraws what shows it. */
function tick(ticks, registration, on) {
  unsaved = !ticks.set(registration, on);
  renderList();
  checklist.draw(unsaved);
}

let toastTimer = null;
/** A short message over the screen. */
function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 6000);
}

async function setAlert(registration, on) {
  try {
    await alerts.set(registration, on);
    toast(on ? `You’ll be told when ${nameOf(registration)} takes off.` : `Alert for ${nameOf(registration)} turned off.`);
  } catch (error) {
    toast(error instanceof TypeError ? 'The alert couldn’t be saved. Check your connection.' : error.message);
  }
  renderList();
  checklist.draw(unsaved);
}

// The flight being tracked, such as "VS3".
const PINNED = 'redtails.pinned';
function savedPin() {
  try {
    return parseFlight(localStorage.getItem(PINNED));
  } catch {
    return null;
  }
}
let pinned = savedPin();
const isPinned = (f) => pinned !== null && (f.flightNumber ?? flightOf(f.callsign)) === pinned;

function pin(number) {
  pinned = number;
  try {
    if (number) localStorage.setItem(PINNED, number);
    else localStorage.removeItem(PINNED);
  } catch {
    toast('Your browser isn’t letting this save, so it will be forgotten when you close the app.');
  }
  $('pin-form').hidden = true;
  $('pin-open').setAttribute('aria-expanded', 'false');
  renderList();
}

async function saveBackup() {
  const text = makeBackup({ flown: flown.all(), spotted: spotted.all(), journal: journal.all(), pinned });
  const file = new File([text], 'RedTails backup.json', { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      logbookView.say('Backup shared. Make sure you saved it somewhere.');
    } catch (error) {
      if (error.name !== 'AbortError') logbookView.say('The backup couldn’t be shared.');
    }
    return;
  }
  const link = h('a', { href: URL.createObjectURL(file), download: file.name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  logbookView.say('Backup saved to your downloads.');
}

/** Adds what's in a backup to what's here. Nothing already here is taken away. */
function restore(text) {
  const found = readBackup(text);
  for (const registration of found.flown) unsaved = !flown.set(registration, true) || unsaved;
  for (const registration of found.spotted) unsaved = !spotted.set(registration, true) || unsaved;
  const added = found.journal.filter((e) => journal.add(e).added).length;
  if (found.pinned && !pinned) pin(found.pinned);
  renderList();
  checklist.draw(unsaved);
  return `Restored: ${found.flown.length} flown, ${found.spotted.length} spotted and ${added} new logbook ${added === 1 ? 'flight' : 'flights'}.`;
}

let view = 'live';
const VIEWS = ['live', 'arrivals', 'hangar', 'logbook'];

function showView(name) {
  view = name;
  // On a phone only the live view shares the screen with the map.
  document.querySelector('main').classList.toggle('full', name !== 'live');
  for (const id of VIEWS) $(id).hidden = id !== name;
  for (const button of document.querySelectorAll('[data-view]')) button.setAttribute('aria-pressed', String(button.dataset.view === name));
  if (name === 'hangar') checklist.draw(unsaved);
  if (name === 'arrivals') arrivals.draw(data);
  if (name === 'logbook') logbookView.draw();
  if ($('map').offsetWidth) map?.resize();
  if (name === 'live') frameOnce();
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

function tickBox(ticks, key, registration, label) {
  const box = h('input', {
    type: 'checkbox',
    'data-tick': `${key}:${registration}`,
    checked: ticks.has(registration),
    onchange: () => tick(ticks, registration, box.checked),
  });
  return h('label', { class: 'tick' }, box, label);
}

/** Puts this flight in the logbook, dated today. */
function logFlight(f) {
  const { added, saved } = journal.add({
    date: isoDay(f.tookOffAt ?? f.takeoffAt ?? Date.now()),
    from: f.route.origin,
    to: f.route.destination,
    registration: f.registration,
    flight: f.flightNumber ?? flightOf(f.callsign) ?? f.callsign,
  });
  if (!added) return toast('That flight is already in your logbook.');
  if (f.registration) tick(flown, f.registration, true);
  toast(saved ? 'Added to your logbook.' : 'Added, but your browser isn’t letting it save.');
}

/** What you can do with a plane: tick it, be told when it takes off, log the flight or track it. */
function actions(f) {
  const reg = f.registration;
  const number = f.flightNumber ?? flightOf(f.callsign);
  return [
    reg && h('div', { class: 'ticks' },
      tickBox(flown, 'flown', reg, 'I’ve flown on this plane'),
      tickBox(spotted, 'spotted', reg, 'I’ve spotted it')),
    unsaved && h('p', { class: 'times-note' }, 'Your browser isn’t letting this save, so it will be forgotten when you close the app.'),
    h('div', { class: 'actions' },
      reg && h('button', { type: 'button', 'data-tick': `alert:${reg}`, 'aria-pressed': String(alerts.has(reg)), onclick: () => setAlert(reg, !alerts.has(reg)) },
        alerts.has(reg) ? 'Take-off alert on' : 'Alert me at take-off'),
      f.route && h('button', { type: 'button', onclick: () => logFlight(f) }, 'Add to logbook'),
      number && !isPinned(f) && h('button', { type: 'button', onclick: () => pin(number) }, `Track ${number}`)),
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

/** "Flown", with how many times once the logbook knows of more than one. */
function flownLabel(registration) {
  const count = tally(journal.all()).find((p) => p.registration === registration)?.count ?? 0;
  return count > 1 ? timesFlown(count) : 'Flown';
}

function row(f) {
  const chosen = f.callsign === selected;
  const tracked = isPinned(f);
  const arriving = f.minutesToGo !== null && `Lands ~${clock(toFive(f.landingAt))}, about ${duration(f.minutesToGo)} to go`;
  let note = f.outOfRange ? `Last position ${ago(f.seenAt)}` : arriving;
  if (f.lat === null) note = f.outOfRange ? `Last heard ${ago(f.seenAt)}` : 'Not sending its position, so it isn’t on the map';
  return h('li', { class: tracked && 'tracked' },
  // With a letter on the end of the callsign, the flight number is a good guess and no more.
  tracked && h('p', { class: 'tracked-label' }, h('span', {}, f.flightNumber ? `My flight ${pinned}` : `Probably your flight ${pinned}`),
    h('button', { type: 'button', onclick: () => pin(null) }, 'Stop tracking')),
  h('button', {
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
    flown.has(f.registration) && h('span', { class: 'been' }, `✓ ${flownLabel(f.registration)}`)),
  h('span', { class: 'status' }, f.status),
  routeBar(f),
  note && h('span', { class: 'note' }, note)),
  chosen && h('div', { class: 'more' }, actions(f), photoFor(f), noseArtLine(f), times(f), details(f)));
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
  const mine = data.flights.filter(isPinned);
  $('flights').replaceChildren(...[...mine, ...visible.filter((f) => !isPinned(f))].map(row));
  $('pin-open').hidden = pinned !== null;
  const waiting = pinned !== null && !mine.length;
  $('pin').hidden = pinned !== null && mine.length > 0;
  $('pin-status').hidden = !waiting;
  if (waiting) {
    $('pin-status').replaceChildren(`${pinned} isn’t in the air or within range right now. It will appear here. `,
      h('button', { type: 'button', onclick: () => pin(null) }, 'Stop tracking'));
  }
  // Moving an element sends its scrolling back to the start.
  for (const strip of $('flights').querySelectorAll('.strip')) strip.scrollLeft = Number(strip.dataset.at ?? 0);
  if (focused) rowFor(focused)?.focus({ preventScroll: true });
  else if (ticking) $('flights').querySelector(`[data-tick="${CSS.escape(ticking)}"]`)?.focus({ preventScroll: true });
  else if (active?.isConnected) active.focus({ preventScroll: true }); // a photo credit that was moved

  const empty = $('empty');
  empty.hidden = visible.length > 0 || mine.length > 0 || !data.updatedAt;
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

/** What the map shows: the filtered flights, and always the tracked one. */
const onMap = () => [...new Set([...shown(), ...data.flights.filter(isPinned)])];

function render() {
  renderHeader();
  renderList();
  map?.draw(onMap(), selected);
  if (view === 'arrivals') arrivals.draw(data);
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

/** Says which plane is nearest to you. Your location is only used here, on your device. */
function overhead() {
  const card = $('overhead-card');
  const show = (...content) => {
    card.hidden = false;
    card.replaceChildren(h('p', {}, ...content), h('button', { type: 'button', onclick: () => { card.hidden = true; map?.you(null); } }, 'Close'));
    $('live-scroller').scrollTop = 0;
  };
  if (!navigator.geolocation) return show('This browser can’t share your location.');
  show('Finding where you are…');
  navigator.geolocation.getCurrentPosition(({ coords }) => {
    const here = { lat: coords.latitude, lon: coords.longitude };
    const [first] = nearest(data.flights, here);
    if (!first) return show('No Virgin Atlantic plane is being received in the air right now.');
    const { flight, miles, direction } = first;
    for (const id of ['search', ...PICKS]) $(id).value = '';
    select(flight.callsign);
    map?.you(here, flight);
    const far = `${Math.max(1, Math.round(miles)).toLocaleString('en-GB')} miles to the ${direction}`;
    const height = flight.altitudeFt ? `, at ${flight.altitudeFt.toLocaleString('en-GB')} ft` : '';
    show(h('strong', {}, flight.name ?? title(flight)),
      miles <= 100 ? ` is nearest, ${far}${height}.` : ` is the nearest, but not overhead: ${far}.`);
    // Selecting scrolled to the plane; the answer is at the top.
  }, (error) => show(error.code === 1
    ? 'RedTails isn’t allowed to use your location. Turn it on in your phone’s settings.'
    : 'Your location couldn’t be found. Try again in a moment.'), { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 });
}

function select(callsign) {
  if (view !== 'live') showView('live'); // a plane picked from another view or the map
  selected = callsign;
  history.replaceState(null, '', callsign ? `#${callsign}` : location.pathname);
  render();
  map?.frame(onMap(), selected);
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
  map?.draw(onMap(), selected);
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
for (const button of document.querySelectorAll('[data-view]')) button.addEventListener('click', () => showView(button.dataset.view));
$('overhead').addEventListener('click', () => {
  if (view !== 'live') showView('live');
  overhead();
});
$('pin-open').addEventListener('click', () => {
  $('pin-form').hidden = !$('pin-form').hidden;
  $('pin-open').setAttribute('aria-expanded', String(!$('pin-form').hidden));
  if (!$('pin-form').hidden) $('pin-input').focus();
});
$('pin-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const number = parseFlight($('pin-input').value);
  if (!number) return toast('Type a flight number, like VS3.');
  $('pin-input').value = '';
  pin(number);
});
// A notification opens the app at one flight.
window.addEventListener('hashchange', () => {
  const callsign = location.hash.slice(1).toUpperCase();
  if (callsign && callsign !== selected) select(callsign);
});
checklist.draw();
document.addEventListener('visibilitychange', refresh);
refresh();

navigator.serviceWorker?.register('sw.js').catch(() => {});
