const CACHE_NAME = 'falsestar-v2';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((k) => caches.delete(k)))
    ).then(() => clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  try {
    const url = new URL(e.request.url);
    if (url.origin !== self.location.origin) return;

    e.respondWith(
      fetch(e.request).catch(async () => {
        const cached = await caches.match(e.request);
        if (cached) return cached;
        return new Response('Network error', { status: 503, statusText: 'Service Unavailable' });
      })
    );
  } catch (err) {}
});
