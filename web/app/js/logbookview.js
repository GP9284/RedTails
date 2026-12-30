// The logbook tab: your flights, the totals, and saving a backup.
import { AIRPORTS, airportByCode } from './airports.js';
import { isoDay } from './format.js';
import { milesOf, totals } from './journal.js';
import { tally } from './recap.js';
import { FLEET } from './names.js';
import { h } from './ui.js';

const day = (date) => (date ? new Date(`${date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date');

/** `onAdded` is told about each flight added by hand, `backup` and `restore` handle the file, `onRecap` makes the video. */
export function createLogbookView({ journal, nameOf, onAdded, onChanged, onRecap, backup, restore }) {
  const $ = (id) => document.getElementById(id);
  const say = (text) => { $('log-message').textContent = text; };

  const places = () => AIRPORTS.map((a) => h('option', { value: a.code }, `${a.city} (${a.code})`));
  $('log-from').append(...places());
  $('log-to').append(...places());
  $('log-plane').append(...Object.entries(FLEET).map(([type, planes]) => h('optgroup', { label: type },
    Object.entries(planes).sort(([, a], [, b]) => a.localeCompare(b, 'en-GB'))
      .map(([registration, name]) => h('option', { value: registration }, name)))));
  $('log-date').value = isoDay();
  $('log-from').value = 'LHR';
  let allPlanes = false; // the tally shows the top few until asked for the rest
  const TOP = 3;

  /** How many times you've flown on each plane, with a bar against the most flown. */
  function drawTally(all) {
    const planes = tally(all);
    const most = planes[0]?.count ?? 1;
    $('tally-list').replaceChildren(...planes.slice(0, allPlanes ? planes.length : TOP).map((p) => {
      const bar = h('span', { class: 'meter', 'aria-hidden': 'true' }, h('span', {}));
      bar.firstChild.style.width = `${(p.count / most) * 100}%`;
      return h('li', {},
        h('span', { class: 'tally-name' }, nameOf(p.registration)),
        h('span', { class: 'tally-count' }, p.count === 1 ? '1 flight' : `${p.count} flights`),
        bar);
    }));
    $('tally-more').hidden = planes.length <= TOP;
    $('tally-more').textContent = allPlanes ? 'Show fewer' : `Show all ${planes.length} planes`;
    $('no-tally').hidden = planes.length > 0;
    $('tally').hidden = all.length === 0;
  }
  $('tally-more').addEventListener('click', () => {
    allPlanes = !allPlanes;
    drawTally(journal.all());
  });
  $('make-recap').addEventListener('click', onRecap);

  function row(e) {
    const plane = e.registration ? nameOf(e.registration) : '';
    return h('li', { class: 'trip' },
      h('span', { class: 'who' },
        h('strong', {}, `${e.from.city} to ${e.to.city}`),
        h('span', { class: 'flight-no' }, [day(e.date), e.flight, plane, `${milesOf(e).toLocaleString('en-GB')} miles`].filter(Boolean).join(', '))),
      h('button', {
        type: 'button',
        'aria-label': `Remove ${e.from.city} to ${e.to.city}, ${day(e.date)}`,
        onclick: () => {
          if (!confirm(`Remove ${e.from.city} to ${e.to.city} from your logbook?`)) return;
          journal.remove(e.id);
          draw();
          onChanged();
        },
      }, 'Remove'));
  }

  function draw() {
    const all = journal.all();
    const t = totals(all);
    $('totals').replaceChildren(...[
      [t.flights, t.flights === 1 ? 'flight' : 'flights'], [t.miles, 'miles'],
      [t.airports, t.airports === 1 ? 'airport' : 'airports'], [t.countries, t.countries === 1 ? 'country' : 'countries'],
    ].map(([number, word]) => h('span', {}, h('strong', {}, number.toLocaleString('en-GB')), word)));
    drawTally(all);
    $('make-recap').hidden = all.length === 0;
    $('trips').replaceChildren(...all.map(row));
    $('no-trips').hidden = all.length > 0;
  }

  $('log-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const registration = $('log-plane').value;
    const made = {
      date: $('log-date').value,
      from: airportByCode($('log-from').value),
      to: airportByCode($('log-to').value),
      registration,
      flight: $('log-flight').value.trim(),
    };
    if (!made.from) return say('Choose where you flew from.');
    if (!made.to) return say('Choose where you flew to.');
    if (made.from.code === made.to.code) return say('Choose two different airports.');
    const { added, saved } = journal.add(made);
    if (!added) return say('That flight is already in your logbook.');
    say(saved ? 'Added to your logbook.' : 'Added, but your browser isn’t letting it save.');
    if (registration) onAdded(registration);
    $('log-flight').value = '';
    draw();
    onChanged();
  });

  $('save-backup').addEventListener('click', backup);
  $('restore-backup').addEventListener('change', async () => {
    const [file] = $('restore-backup').files;
    $('restore-backup').value = '';
    if (!file) return;
    try {
      say(restore(await file.text()));
    } catch (error) {
      say(error.message);
    }
    draw();
  });

  return { draw, say };
}
