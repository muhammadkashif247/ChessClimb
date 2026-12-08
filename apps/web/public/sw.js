// ChessClimb service worker. Hand-written; see specs/04-frontend.md (PWA).
// Only the app shell is cached: /offline, static assets, icons and the engine. Authenticated HTML pages
// are never cached, so a shared device cannot show another account's pages offline.
const CACHE = 'cc-v2';
const PRECACHE = ['/offline'];
const SWR_API = '/api/puzzles/batch';
const SHELL_PREFIXES = ['/_next/static/', '/icons/', '/engine/'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            const res = await fetch(url, { credentials: 'same-origin' });
            if (res.ok && !res.redirected) await cache.put(url, res);
          } catch {
            // Offline during install: the offline page is fetched on first failed navigation instead.
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  if (SHELL_PREFIXES.some((p) => url.pathname.startsWith(p))) {
    event.respondWith(cacheFirst(req));
  } else if (url.pathname === SWR_API) {
    // Keyed by URL only, not by user: clearLocalData() on login drops it so another account never sees it.
    event.respondWith(staleWhileRevalidate(req));
  } else if (url.pathname.startsWith('/api/')) {
    return; // never cached
  } else if (req.mode === 'navigate') {
    event.respondWith(networkOnlyPage(req));
  }
});

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(req, res.clone());
  return res;
}

// Pages go to the network and are never stored. Offline, only the cached /offline page is shown.
async function networkOnlyPage(req) {
  try {
    return await fetch(req);
  } catch {
    const cache = await caches.open(CACHE);
    return (await cache.match('/offline')) || Response.error();
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(req);
  const fresh = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  return cached || (await fresh) || Response.error();
}
