// Filled in by the build; see vite.config.ts.
const CACHE = 'pet-__VERSION__';
const FILES = __FILES__;
// Some servers send 'Vary: Origin', which would otherwise make cached scripts miss.
const MATCH = { ignoreVary: true };

// Past the browser's own cache, which may still hold the previous page, whose scripts are gone.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pet-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Pages come from the network when possible, so updates arrive; everything else is cache-first.
  event.respondWith(
    request.mode === 'navigate'
      ? fetch(request, { cache: 'no-cache' }).catch(() => caches.match('./', MATCH))
      : caches.match(request, MATCH).then((hit) => hit ?? fetch(request)),
  );
});

self.addEventListener('push', (event) => {
  const { title = 'Tamagotcha', body = '', tag = 'pet' } = event.data?.json() ?? {};
  event.waitUntil(self.registration.showNotification(title, { body, tag, renotify: true, icon: './icon-192.png' }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then((open) => (open.length ? open[0].focus() : self.clients.openWindow('./'))),
  );
});
