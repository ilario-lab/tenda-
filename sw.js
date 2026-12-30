// sw.js — Tenda di Convegno
// Strategia:
//  - Pagina, manifest e meditazioni: NETWORK-FIRST (gli aggiornamenti arrivano subito, la cache serve offline)
//  - Bibbie, dizionari, icone: CACHE-FIRST (file pesanti e statici)
// Alzare CACHE_NAME solo se cambiano i file pesanti (bibles/, dicts/) o le icone.

const CACHE_NAME = 'tenda-v9';

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './meditations.json',
  // Versioni Bibbia (JSON locali)
  './bibles/NuovaRiveduta.json',
  './bibles/NuovaDiodati.json',
  './bibles/KJV.json',
  './bibles/NKJV.json',
  './bibles/AMP.json',
  './bibles/NR2020.json',
];

// File che devono sempre essere freschi quando c'è rete
function isAppShell(url) {
  const p = url.pathname;
  return (
    p.endsWith('/') ||
    p.endsWith('/index.html') ||
    p.endsWith('/manifest.json') ||
    p.endsWith('/meditations.json')
  );
}

// ── Install: pre-cacha saltando la cache HTTP del browser ─────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache =>
      Promise.all(
        PRECACHE.map(url =>
          fetch(new Request(url, { cache: 'reload' }))
            .then(resp => (resp && resp.ok ? cache.put(url, resp) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

// ── Activate: elimina cache vecchie e prende il controllo ─────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ── Fetch ─────────────────────────────────────────────────────────────────
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // API esterne → network-first, fallback cache
  const isExternal =
    url.hostname !== self.location.hostname && url.hostname !== 'localhost';

  if (isExternal) {
    event.respondWith(
      fetch(event.request)
        .then(resp => {
          if (resp && resp.status === 200 && resp.type !== 'opaque') {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // Pagina, manifest, meditazioni → network-first (sempre aggiornati)
  if (event.request.mode === 'navigate' || isAppShell(url)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then(resp => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
          }
          return resp;
        })
        .catch(() =>
          caches.match(event.request).then(
            cached => cached || caches.match('./index.html')
          )
        )
    );
    return;
  }

  // Tutto il resto (bibles/, dicts/, icone) → cache-first
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(resp => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return resp;
      });
    })
  );
});
