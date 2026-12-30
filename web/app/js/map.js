// The map, drawn with Leaflet. Everything else works without it.
import { greatCircle } from './geo.js';
import { h, planeIcon } from './ui.js';

const RED = '#d5102f';
const dark = matchMedia('(prefers-color-scheme: dark)');
const stillness = matchMedia('(prefers-reduced-motion: reduce)');
// OpenStreetMap's own tiles need no key. style.css mutes them, and darkens them in dark mode.
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Returns null if Leaflet could not be loaded. */
export function createMap(node, onSelect) {
  const L = window.L;
  if (!L) return null;

  const map = L.map(node, { zoomControl: false, minZoom: 2, worldCopyJump: true }).setView([45, -35], 3);
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer(TILES, {
    maxZoom: 12,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  const routeLayer = L.layerGroup().addTo(map);
  const markers = new Map();

  const icon = (f, selected) => L.divIcon({
    className: ['plane-marker', f.outOfRange && 'lost', selected && 'selected'].filter(Boolean).join(' '),
    html: planeIcon(f.track ?? 0),
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

  function draw(flights, selected) {
    const current = new Set();
    for (const f of flights) {
      current.add(f.callsign);
      const chosen = f.callsign === selected;
      let marker = markers.get(f.callsign);
      if (!marker) {
        marker = L.marker([f.lat, f.lon], { icon: icon(f, chosen) })
          .on('click', () => onSelect(f.callsign))
          .addTo(map);
        markers.set(f.callsign, marker);
      }
      const number = f.flightNumber ?? f.callsign;
      marker.setLatLng([f.lat, f.lon]).setIcon(icon(f, chosen)).setZIndexOffset(chosen ? 1000 : 0);
      // Set on the element: Leaflet keeps it between icons and only reads a title when making one.
      const element = marker.getElement();
      if (element) element.title = f.name ? `${f.name}, ${number}` : number;
      marker.unbindTooltip();
      if (chosen && f.name) marker.bindTooltip(h('span', {}, f.name), { permanent: true, direction: 'top', offset: [0, -18] });
    }
    for (const [callsign, marker] of markers) {
      if (!current.has(callsign)) {
        marker.remove();
        markers.delete(callsign);
      }
    }

    routeLayer.clearLayers();
    const f = flights.find((x) => x.callsign === selected);
    if (!f?.route) return;
    const { origin, destination } = f.route;
    const ahead = dark.matches ? '#d9c2ee' : '#3a1151';
    L.polyline(greatCircle(origin, f), { color: RED, weight: 3, interactive: false }).addTo(routeLayer);
    L.polyline(greatCircle(f, destination), { color: ahead, weight: 2, dashArray: '4 7', interactive: false }).addTo(routeLayer);
    for (const a of [origin, destination]) {
      L.circleMarker([a.lat, a.lon], { radius: 5, color: ahead, fillColor: '#fff', fillOpacity: 1, weight: 2 })
        .bindTooltip(h('span', {}, a.code), { permanent: true, direction: 'bottom' })
        .addTo(routeLayer);
    }
  }

  /** Moves the map to show the chosen route, or every flight. */
  function frame(flights, selected) {
    const f = flights.find((x) => x.callsign === selected);
    const options = { padding: [40, 40], maxZoom: 6, animate: !stillness.matches };
    if (f?.route) {
      map.fitBounds([...greatCircle(f.route.origin, f), ...greatCircle(f, f.route.destination)], options);
    } else if (f) {
      map.setView([f.lat, f.lon], 5, { animate: !stillness.matches });
    } else if (flights.length) {
      map.fitBounds(flights.map((x) => [x.lat, x.lon]), options);
    }
  }

  return { draw, frame };
}
