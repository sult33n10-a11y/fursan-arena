// Offline single player. Always the network first, so a new version is never mixed with old files;
// the saved copy is used only without a connection. Server requests (other origins) are never cached.
// A stamped build replaces CACHE and PRECACHE (see tools/stamp.mjs).
const CACHE = 'fursan-v9';
const PRECACHE = [];

self.addEventListener('install', e =>
    e.waitUntil((PRECACHE.length ? caches.open(CACHE).then(c => c.addAll(PRECACHE)) : Promise.resolve()).then(() => self.skipWaiting()))
);
self.addEventListener('activate', e =>
    e.waitUntil(
        caches
            .keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    )
);
self.addEventListener('fetch', e => {
    const url = new URL(e.request.url);
    if (e.request.method !== 'GET' || url.origin !== location.origin) return;
    e.respondWith(
        fetch(e.request, { cache: 'no-cache' })
            .then(res => {
                if (res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE).then(c => c.put(e.request, copy));
                }
                return res;
            })
            .catch(() => caches.match(e.request, { ignoreSearch: true }))
    );
});
