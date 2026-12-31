/* Service worker for 35 — offline-first.
 *
 * - Install: precache the whole app shell into a versioned cache. If any
 *   file fails to download, the install fails and the old version stays.
 * - Navigations: always answered with the cached index.html, instantly.
 * - Everything else from this site: cache first, then network (3 s timeout).
 * - Activate: delete old caches and take control of open pages.
 * - A new version waits until the page asks for it ("tap to update").
 *
 * RELEASE CHECKLIST: bump VERSION on every release (and the V-number engraved
 * on the options plate in index.html), and keep PRECACHE in step with the
 * files the app uses.
 */
const VERSION = 'v10';
const CACHE = `film35-${VERSION}`;
const PRECACHE = [
  './',
  'index.html',
  'film.js',
  'develop.js',
  'tolex.webp',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-maskable.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
];
const NET_TIMEOUT = 3000;
const scoped = (p) => new URL(p, self.registration.scope).href;
const INDEX = scoped('index.html');

function fetchWithTimeout(req, ms = NET_TIMEOUT) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(req, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('install', (e) => {
  /* cache: 'reload' skips the HTTP cache so the precache is the real new version */
  e.waitUntil((async () => {
    try {
      const c = await caches.open(CACHE);
      await c.addAll(PRECACHE.map((p) => new Request(scoped(p), { cache: 'reload' })));
    } catch (err) {
      await caches.delete(CACHE);   // don't leave a half-built cache behind
      throw err;                    // fail the install: the current version stays in charge
    }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('film35-') && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'skipWaiting') self.skipWaiting();
});

/* navigations to the app (any hash, query or route) get index.html;
 * direct links to files such as images are left alone */
function isAppNavigation(url) {
  const last = url.pathname.split('/').pop();
  return last === '' || last.endsWith('.html') || !last.includes('.');
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate' && isAppNavigation(url)) {
    e.respondWith((async () => {
      const hit = await caches.match(INDEX, { cacheName: CACHE });
      if (hit) return hit;
      try { return await fetchWithTimeout(req); }
      catch (err) { return new Response('<h1>Offline</h1><p>Open the app once while online to install it.</p>', { status: 503, headers: { 'Content-Type': 'text/html' } }); }
    })());
    return;
  }

  e.respondWith((async () => {
    /* the app can be opened at a deeper address, where film.js becomes some/route/film.js */
    const own = PRECACHE.find((p) => p !== './' && url.pathname.endsWith('/' + p));
    const hit = await caches.match(own ? scoped(own) : req, { cacheName: CACHE, ignoreSearch: true });
    if (hit) return hit;
    try { return await fetchWithTimeout(req); }
    catch (err) { return new Response('', { status: 504, statusText: 'Offline' }); }
  })());
});
