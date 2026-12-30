// "My planes": every aircraft in the fleet, to tick off, with badges for how you're getting on.
import { badges } from './badges.js';
import { FLEET } from './names.js';
import { tally } from './recap.js';
import { h } from './ui.js';

const byName = (a, b) => a.name.localeCompare(b.name, 'en-GB');

/** The fleet by aircraft type, plus anything ticked that isn't listed, such as a new arrival. */
export function fleetGroups(ticked) {
  const groups = Object.entries(FLEET).map(([type, planes]) => ({
    type,
    planes: Object.entries(planes).map(([registration, name]) => ({ registration, name })).sort(byName),
  }));
  const listed = new Set(groups.flatMap((group) => group.planes.map((plane) => plane.registration)));
  const others = [...new Set(ticked)].filter((registration) => !listed.has(registration))
    .map((registration) => ({ registration, name: registration }))
    .sort(byName);
  return others.length ? [...groups, { type: 'Other aircraft', planes: others }] : groups;
}

export const timesFlown = (count) => `Flown ${count === 1 ? 'once' : count === 2 ? 'twice' : `${count} times`}`;

const NOTHING = {
  flown: 'No planes ticked as flown yet. Choose All, then tick the ones you’ve flown on.',
  spotted: 'No planes spotted yet. Choose All, then tick the ones you’ve seen.',
  not: 'You’ve flown on every plane in the list.',
};

/** `flown`, `spotted` and `alerts` say which planes are ticked; the callbacks change them. */
export function createChecklist({ flown, spotted, alerts, journal, onFlown, onSpotted, onAlert }) {
  const $ = (id) => document.getElementById(id);
  const filters = [...document.querySelectorAll('[data-show]')];
  let show = 'all';
  let unsavedNow = false;
  let times = new Map(); // logged flights on each plane

  const wanted = ({ registration }) => ({
    all: true,
    flown: flown.has(registration),
    spotted: spotted.has(registration),
    not: !flown.has(registration),
  })[show];

  function box(kind, ticks, plane, label, onChange) {
    const input = h('input', {
      type: 'checkbox',
      'data-own': `${kind}:${plane.registration}`,
      'aria-label': `${label}: ${plane.name}`,
      checked: ticks.has(plane.registration),
      onchange: () => onChange(plane.registration, input.checked),
    });
    return h('label', { class: 'box' }, input);
  }

  function row(plane) {
    const on = alerts.has(plane.registration);
    const bell = h('button', {
      type: 'button',
      class: 'bell',
      'data-own': `alert:${plane.registration}`,
      'aria-pressed': String(on),
      'aria-label': `Tell me when ${plane.name} takes off`,
      onclick: () => onAlert(plane.registration, !on),
    }, on ? 'On' : 'Off');
    return h('li', { class: 'plane' },
      h('span', { class: 'who' },
        h('span', { class: 'name' }, plane.name),
        plane.name !== plane.registration && h('span', { class: 'flight-no' }, plane.registration),
        times.has(plane.registration) && h('span', { class: 'times-flown' }, timesFlown(times.get(plane.registration)))),
      box('flown', flown, plane, 'Flown on', onFlown),
      box('spotted', spotted, plane, 'Spotted', onSpotted),
      bell);
  }

  function drawBadges() {
    const all = badges({ flown: flown.all(), spotted: spotted.all(), journal: journal.all() });
    $('badge-score').textContent = `Badges: ${all.filter((b) => b.earned).length} of ${all.length}`;
    $('badge-list').replaceChildren(...all.map((b) => {
      const bar = h('span', { class: 'meter', 'aria-hidden': 'true' }, h('span', {}));
      bar.firstChild.style.width = `${(b.have / b.need) * 100}%`;
      return h('li', { class: b.earned ? 'badge earned' : 'badge' },
        h('span', { class: 'medal', 'aria-hidden': 'true' }, b.earned ? '★' : '☆'),
        h('span', { class: 'badge-text' },
          h('strong', {}, b.name),
          h('span', {}, b.earned ? 'Earned' : `${b.detail}: ${b.have} of ${b.need}`),
          bar));
    }));
  }

  function draw() {
    const groups = fleetGroups([...flown.all(), ...spotted.all()]);
    const total = groups.reduce((sum, group) => sum + group.planes.length, 0);
    const count = flown.all().length;

    $('score').replaceChildren(h('strong', {}, `${count} of ${total}`), ` flown on, ${spotted.all().length} spotted`);
    $('meter').style.width = `${(count / total) * 100}%`;
    $('save-warning').hidden = !unsavedNow;
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.show === show));
    drawBadges();
    times = new Map(tally(journal.all()).map((p) => [p.registration, p.count]));

    const ticking = document.activeElement?.dataset?.own;
    const sections = groups.flatMap(({ type, planes }) => {
      const shown = planes.filter(wanted);
      if (!shown.length) return [];
      return [
        h('h2', { class: 'group' },
          h('span', { class: 'who' }, `${type}, ${planes.filter((p) => flown.has(p.registration)).length} of ${planes.length}`),
          h('span', {}, 'Flown'), h('span', {}, 'Spotted'), h('span', {}, 'Alert')),
        h('ul', {}, shown.map(row)),
      ];
    });
    $('planes').replaceChildren(...sections);
    if (ticking) $('planes').querySelector(`[data-own="${CSS.escape(ticking)}"]`)?.focus({ preventScroll: true });
    $('no-planes').hidden = sections.length > 0;
    $('no-planes').textContent = NOTHING[show] ?? '';
  }

  for (const button of filters) {
    button.addEventListener('click', () => {
      show = button.dataset.show;
      draw();
      $('planes').parentElement.scrollTop = 0;
    });
  }
  return {
    draw(unsaved = false) {
      unsavedNow = unsaved;
      draw();
    },
  };
}
