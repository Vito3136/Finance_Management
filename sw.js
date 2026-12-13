const CACHE_NAME = 'finance-app-v59';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/main.js',
  './js/translations.js',
  './js/demo_data.js',
  './js/faceid.js',
  './js/access_history.js',
  './vendor/supabase-js-2.119.2/supabase.js',
  './vendor/chart.js-4.6.2/chart.umd.min.js',
  './vendor/phosphor-icons-2.1.2/regular/style.css',
  './vendor/phosphor-icons-2.1.2/regular/Phosphor.woff2',
  './manifest.json',
  './icon.png'
];

// Install event (Skip waiting immediately)
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        return cache.addAll(ASSETS);
      })
  );
});

// Activate event (Clean up old caches immediately and claim clients)
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.map(key => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch event (Network First, fallback to cache)
// Solo i file statici dell'app (stessa origine, GET): le chiamate a Supabase
// (dati, login, passkey) non passano mai dalla cache.
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  event.respondWith(
    fetch(request)
      .then(networkResponse => {
        // Se la rete funziona, aggiorniamo la cache con la nuova versione
        if (networkResponse.ok) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return networkResponse;
      })
      .catch(() => {
        // Se non c'è rete (offline), usiamo la cache
        return caches.match(request, { ignoreSearch: true });
      })
  );
});
