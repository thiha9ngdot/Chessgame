const CACHE_NAME = 'three-choice-chess-v1';
const FILES_TO_CACHE = ['/', '/index.html', '/app.js', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png', 'https://cdnjs.cloudflare.com/ajax/libs/chess.js/0.12.1/chess.min.js'];

self.addEventListener('install', evt => {
  self.skipWaiting();
  evt.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(FILES_TO_CACHE))
  );
});

self.addEventListener('activate', evt => { clients.claim(); });

self.addEventListener('fetch', evt => {
  if (evt.request.method !== 'GET') return;
  evt.respondWith(caches.match(evt.request).then(res => res || fetch(evt.request)));
});