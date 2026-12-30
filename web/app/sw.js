// Lets the app open without a connection. The newest version is used whenever there is one.
const CACHE = 'redtails';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/Montserrat.woff',
  ...['app', 'checklist', 'config', 'feed', 'filters', 'flights', 'geo', 'logbook', 'map', 'names', 'photos', 'samples', 'sources', 'ui'].map((name) => `js/${name}.js`),
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE)
    .then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Positions, routes and map tiles come from elsewhere and are never saved here.
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Only the wait for an answer is limited, so a slow download can still finish.
    const patience = new AbortController(), timer = setTimeout(() => patience.abort(), 4000);
    try {
      const response = await fetch(request.url, { cache: 'no-cache', signal: patience.signal });
      if (response.ok) event.waitUntil(cache.put(request.url, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request.url, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  })());
});
