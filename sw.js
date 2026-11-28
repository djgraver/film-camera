/* Service worker for 35.
 *
 * The app always opens from its own cache: instant, and it works offline.
 * When the page asks (on launch, and when the app comes back to the
 * foreground), the worker quietly downloads the latest files into the cache.
 * Nothing changes while you're shooting; the new version is used from the
 * next reload.
 */
const CACHE = 'film35-shell';
const SHELL = [
  'index.html', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
].map(p => new URL(p, self.registration.scope).href);
const INDEX = SHELL[0];

/* fetch every file fresh; only replace the cache if all of them arrived */
async function refresh() {
  const got = await Promise.all(SHELL.map(async (url) => {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      return r.ok ? [url, r] : null;
    } catch (e) { return null; }
  }));
  if (got.some(x => !x)) return false;
  const cache = await caches.open(CACHE);
  const old = await cache.match(INDEX);
  const before = old ? await old.text() : null;
  const after = await got[0][1].clone().text();
  await Promise.all(got.map(([url, r]) => cache.put(url, r)));
  return before !== null && before !== after;
}

self.addEventListener('install', (e) => {
  e.waitUntil(refresh().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'check') {
    e.waitUntil(refresh().then((updated) => {
      if (updated && e.source) e.source.postMessage({ type: 'updated' });
    }));
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  const key = req.mode === 'navigate' ? INDEX : req.url.split(/[?#]/)[0];
  if (req.mode !== 'navigate' && !SHELL.includes(key)) return;   // anything else: straight to the network
  e.respondWith((async () => {
    const hit = await caches.match(key, { cacheName: CACHE });
    if (hit) return hit;
    const r = await fetch(req);
    if (r.ok && req.mode !== 'navigate') (await caches.open(CACHE)).put(key, r.clone());
    return r;
  })());
});
