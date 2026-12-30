// The arrivals board: what's on its way to one airport.
import { arrivalAirports, arrivals } from './extras.js';
import { clock, toFive } from './format.js';
import { h } from './ui.js';

export function createArrivals(onPick) {
  const $ = (id) => document.getElementById(id);
  let flights = [];
  let ready = false;

  function row(f) {
    const due = f.landingAt ? `~${clock(toFive(f.landingAt))}` : 'No time';
    let note = `from ${f.route.origin.city}`;
    if (f.landingAt && f.landingAt < Date.now()) note += ', should have landed';
    else if (f.outOfRange) note += ', worked out from its last position';
    return h('li', {}, h('button', { type: 'button', class: 'arrival', onclick: () => onPick(f.callsign) },
      h('span', { class: 'due' }, due),
      h('span', { class: 'who' },
        h('span', { class: 'name' }, f.name ?? f.flightNumber ?? f.callsign),
        h('span', { class: 'flight-no' }, note))));
  }

  function draw() {
    const select = $('airport');
    const chosen = select.value || 'LHR';
    const found = arrivalAirports(flights);
    if (!found.some(([code]) => code === chosen)) found.push([chosen, '']);
    if (select.dataset.offered !== found.join()) {
      select.dataset.offered = found.join();
      select.replaceChildren(...found.map(([code, city]) => h('option', { value: code }, ['Into', code, city].filter(Boolean).join(' '))));
      select.value = chosen;
    }
    const due = arrivals(flights, chosen);
    $('arrival-list').replaceChildren(...due.map(row));
    $('no-arrivals').hidden = due.length > 0;
    $('no-arrivals').textContent = ready ? 'Nothing is on its way there right now.' : 'Finding flights…';
  }

  $('airport').addEventListener('change', draw);
  return {
    draw(data) {
      flights = data.flights;
      ready = Boolean(data.updatedAt);
      draw();
    },
  };
}
