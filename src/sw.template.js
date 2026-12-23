// Filled in by the build; see vite.config.ts.
const CACHE = 'pet-__VERSION__';
const FILES = __FILES__;
// Some servers send 'Vary: Origin', which would otherwise make cached scripts miss.
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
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
      ? fetch(request).catch(() => caches.match('./', MATCH))
      : caches.match(request, MATCH).then((hit) => hit ?? fetch(request)),
  );
});
