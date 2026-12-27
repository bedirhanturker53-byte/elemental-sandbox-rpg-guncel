/* Elemental Sandbox RPG — v5.1.5 Offline Service Worker
 * Network-first with versioned cache fallback for same-origin navigation & static assets.
 * Bypassed automatically on dev/preview hosts (localhost, 127.0.0.1, *.run.app) and Vite dev routes
 * so new builds never collide with stale HTML/JS caches.
 */

const CACHE_PREFIX = 'elemental-rpg-';
const CACHE_NAME = 'elemental-rpg-v5.1.5';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-192.svg',
  './icon-512.svg',
];

function isDevOrPreviewHost(hostname) {
  if (!hostname) {
    return false;
  }
  const h = String(hostname).toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '[::1]' ||
    h.endsWith('.run.app') ||
    h.endsWith('.webcontainer.io') ||
    h.endsWith('.googleusercontent.com')
  );
}

function isBypassedDevOrHeavyPath(pathname) {
  return (
    pathname.startsWith('/@vite') ||
    pathname.startsWith('/@react-refresh') ||
    pathname.startsWith('/@fs/') ||
    pathname.startsWith('/@id/') ||
    pathname.startsWith('/src/') ||
    pathname.startsWith('/node_modules/')
  );
}

self.addEventListener('install', (event) => {
  if (isDevOrPreviewHost(self.location.hostname)) {
    event.waitUntil(self.skipWaiting());
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => {
        // Install continues cleanly even if an optional asset is temporarily unavailable.
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) =>
              isDevOrPreviewHost(self.location.hostname)
                ? key.startsWith(CACHE_PREFIX)
                : key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME
            )
            .map((obsoleteKey) => caches.delete(obsoleteKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') {
    return;
  }

  if (isDevOrPreviewHost(self.location.hostname)) {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  if (isBypassedDevOrHeavyPath(url.pathname)) {
    return;
  }

  // Strict network-first for HTML navigation so new builds never boot stale index.html
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((networkResponse) => {
          const contentType = (networkResponse.headers.get('content-type') || '').toLowerCase();
          if (
            networkResponse &&
            networkResponse.status === 200 &&
            (networkResponse.type === 'basic' || networkResponse.type === 'default') &&
            contentType.includes('text/html')
          ) {
            const responseClone = networkResponse.clone();
            void caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseClone))
              .catch(() => {
                // Storage quota errors must not break navigation.
              });
          }
          return networkResponse;
        })
        .catch(async () => {
          const fallbackShell =
            (await caches.match(request)) ||
            (await caches.match('./index.html')) ||
            (await caches.match('./'));
          if (fallbackShell) {
            return fallbackShell;
          }
          return new Response('Çevrimdışı önbellek bulunamadı.', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        })
    );
    return;
  }

  // Network-first with cache fallback for same-origin static assets (never serve HTML for JS/CSS)
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (networkResponse.type === 'basic' || networkResponse.type === 'default')
        ) {
          const contentType = (networkResponse.headers.get('content-type') || '').toLowerCase();
          const isScriptOrStyle =
            request.destination === 'script' || request.destination === 'style';
          if (!(isScriptOrStyle && contentType.includes('text/html'))) {
            const responseClone = networkResponse.clone();
            void caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, responseClone))
              .catch(() => {
                // Storage quota or opaque cache errors must not break network response.
              });
          }
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) {
          return cached;
        }
        return new Response('Çevrimdışı kaynak bulunamadı.', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
  );
});
