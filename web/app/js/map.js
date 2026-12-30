// The map, drawn with Leaflet. Everything else works without it.
import { greatCircle } from './geo.js';
import { h, planeIcon } from './ui.js';

const RED = '#d5102f';
const CLOSE_UP = 7; // the zoom for one plane: a few hundred miles around it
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
  // The plane the map is keeping in the middle, until the map is dragged somewhere else.
  let followed = null;
  let place = '';
  map.on('dragstart', () => { followed = null; });

  const icon = (f, selected) => L.divIcon({
    className: ['plane-marker', f.outOfRange && 'lost', selected && 'selected'].filter(Boolean).join(' '),
    html: planeIcon(f.track ?? 0),
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });

  function draw(listed, selected) {
    const flights = listed.filter((f) => f.lat !== null);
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
      if (chosen && f.name) marker.bindTooltip(h('span', {}, f.name), { permanent: true, direction: 'top', offset: [0, -24] });
    }
    for (const [callsign, marker] of markers) {
      if (!current.has(callsign)) {
        marker.remove();
        markers.delete(callsign);
      }
    }

    routeLayer.clearLayers();
    const f = flights.find((x) => x.callsign === selected);
    if (f && f.callsign === followed && place !== `${f.lat},${f.lon}`) {
      place = `${f.lat},${f.lon}`;
      map.panTo([f.lat, f.lon], { animate: !stillness.matches });
    }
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

  /** Moves the map in close to the chosen plane, or out to show every flight. */
  function frame(listed, selected) {
    // A plane with no position leaves the map where it is.
    if (listed.some((x) => x.callsign === selected && x.lat === null)) return;
    const flights = listed.filter((f) => f.lat !== null);
    const f = flights.find((x) => x.callsign === selected);
    const animate = !stillness.matches;
    followed = f?.callsign ?? null;
    if (f) {
      place = `${f.lat},${f.lon}`;
      // Never zooms back out if you are already closer than this.
      const zoom = Math.max(CLOSE_UP, map.getZoom());
      if (animate) map.flyTo([f.lat, f.lon], zoom, { duration: 1 });
      else map.setView([f.lat, f.lon], zoom, { animate });
    } else if (flights.length) {
      map.fitBounds(flights.map((x) => [x.lat, x.lon]), { padding: [40, 40], maxZoom: 6, animate });
    }
  }

  let youDot = null;
  /** Marks where you are and shows it together with a plane. With nothing to mark, takes the mark away. */
  function you(here, plane) {
    youDot?.remove();
    youDot = null;
    if (!here) return;
    youDot = L.circleMarker([here.lat, here.lon], { radius: 8, color: '#fff', weight: 3, fillColor: '#1a73e8', fillOpacity: 1 })
      .bindTooltip(h('span', {}, 'You'), { permanent: true, direction: 'top', offset: [0, -10] })
      .addTo(map);
    followed = null;
    map.fitBounds([[here.lat, here.lon], [plane.lat, plane.lon]], { padding: [60, 60], maxZoom: 9, animate: !stillness.matches });
  }

  /** Call after the map has been hidden and shown again. */
  const resize = () => map.invalidateSize();

  return { draw, frame, resize, you };
}
