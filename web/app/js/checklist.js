// "My planes": every aircraft in the fleet, to tick off.
import { FLEET } from './names.js';
import { h } from './ui.js';

const byName = (a, b) => a.name.localeCompare(b.name, 'en-GB');

/** The fleet by aircraft type, plus anything ticked that isn't listed, such as a new arrival. */
export function fleetGroups(ticked) {
  const groups = Object.entries(FLEET).map(([type, planes]) => ({
    type,
    planes: Object.entries(planes).map(([registration, name]) => ({ registration, name })).sort(byName),
  }));
  const listed = new Set(groups.flatMap((group) => group.planes.map((plane) => plane.registration)));
  const others = ticked.filter((registration) => !listed.has(registration))
    .map((registration) => ({ registration, name: registration }))
    .sort(byName);
  return others.length ? [...groups, { type: 'Other aircraft', planes: others }] : groups;
}

const NOTHING = {
  flown: 'No planes ticked yet. Choose All, then tick the ones you’ve flown on.',
  not: 'You’ve flown on every plane in the list.',
};

export function createChecklist(logbook, onTick) {
  const $ = (id) => document.getElementById(id);
  const filters = [...document.querySelectorAll('[data-show]')];
  let show = 'all';

  function row({ registration, name }) {
    const box = h('input', {
      type: 'checkbox',
      'data-own': registration,
      checked: logbook.has(registration),
      onchange: () => onTick(registration, box.checked),
    });
    return h('li', {}, h('label', { class: 'plane' }, box,
      h('span', { class: 'name' }, name),
      name !== registration && h('span', { class: 'flight-no' }, registration)));
  }

  function draw(unsaved) {
    const groups = fleetGroups(logbook.all());
    const total = groups.reduce((sum, group) => sum + group.planes.length, 0);
    const flown = logbook.all().length;

    $('tab-score').textContent = `${flown}/${total}`;
    $('score').replaceChildren(h('strong', {}, `${flown} of ${total}`), ' planes flown on');
    $('meter').style.width = `${(flown / total) * 100}%`;
    $('save-warning').hidden = !unsaved;
    for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.show === show));

    const wanted = (plane) => show === 'all' || logbook.has(plane.registration) === (show === 'flown');
    const ticking = document.activeElement?.dataset?.own;
    const sections = groups.flatMap(({ type, planes }) => {
      const shown = planes.filter(wanted);
      if (!shown.length) return [];
      const count = planes.filter((plane) => logbook.has(plane.registration)).length;
      return [
        h('h2', { class: 'group' }, h('span', {}, type), h('span', {}, `${count} of ${planes.length}`)),
        h('ul', {}, shown.map(row)),
      ];
    });
    $('planes').replaceChildren(...sections);
    if (ticking) $('planes').querySelector(`[data-own="${CSS.escape(ticking)}"]`)?.focus({ preventScroll: true });
    $('no-planes').hidden = sections.length > 0;
    $('no-planes').textContent = NOTHING[show] ?? '';
  }

  let unsavedNow = false;
  for (const button of filters) {
    button.addEventListener('click', () => {
      show = button.dataset.show;
      draw(unsavedNow);
      $('planes').parentElement.scrollTop = 0;
    });
  }
  return {
    draw(unsaved = false) {
      unsavedNow = unsaved;
      draw(unsaved);
    },
  };
}
