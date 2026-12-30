// Lets the app open without a connection. The newest version is used whenever there is one.
const CACHE = 'redtails';
const FILES = [
  './', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'fonts/Montserrat.woff',
  ...['airports', 'alerts', 'app', 'arrivalsview', 'backup', 'badges', 'checklist', 'config', 'extras', 'feed', 'filters', 'flights', 'format', 'geo', 'globe', 'journal', 'land', 'logbookview', 'map', 'names', 'photos', 'recap', 'recapfilm', 'recapview', 'samples', 'sources', 'ticks', 'ui'].map((name) => `js/${name}.js`),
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

// Take-off alerts, sent by the relay.
self.addEventListener('push', (event) => {
  let note = {};
  try {
    note = event.data.json();
  } catch {
    // Show something anyway: a browser expects a notification for every message.
  }
  event.waitUntil(self.registration.showNotification(note.title ?? 'RedTails', {
    body: note.body ?? '',
    tag: note.tag,
    icon: 'icons/icon-192.png',
    data: { url: note.url ?? './' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url ?? './', self.registration.scope).href;
  event.waitUntil((async () => {
    const [open] = (await self.clients.matchAll({ type: 'window' })).filter((c) => c.url.startsWith(self.registration.scope));
    if (!open) return self.clients.openWindow(url);
    await open.focus();
    return open.navigate(url);
  })());
});
