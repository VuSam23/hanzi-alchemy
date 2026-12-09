const CACHE_NAME = 'hanzi-alchemy-v1.8.0';
const PRECACHE_URLS = [
    './',
    './index.html',
    './css/tailwind.min.css?v=1.8.0',
    './css/styles.css?v=1.8.0',
    './css/mobile.css?v=1.8.0',
    './js/app.js?v=1.8.0',
    './js/models/session-tracker.js',
    './js/models/streak-engine.js',
    './js/services/board-hints.js',
    './js/views/session-summary-modal.js',
    './manifest.json'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE_URLS))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // Never cache version check manifest
    if (url.pathname.endsWith('/version.json')) {
        event.respondWith(fetch(req, { cache: 'no-store' }));
        return;
    }

    // Network-first for HTML / navigation with offline cache fallback
    if (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/')) {
        event.respondWith(
            fetch(req).then((resp) => {
                if (resp && resp.status === 200) {
                    const copy = resp.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
                }
                return resp;
            }).catch(() => caches.match('./index.html'))
        );
        return;
    }

    // Cache-first for same-origin static assets (CSS, JS, JSON, MP3, SVG, PNG)
    event.respondWith(
        caches.match(req).then((cached) => {
            if (cached) return cached;
            return fetch(req).then((resp) => {
                if (resp && resp.status === 200) {
                    const copy = resp.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
                }
                return resp;
            });
        })
    );
});

