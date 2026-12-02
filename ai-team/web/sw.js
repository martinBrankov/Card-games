/**
 * Service worker: keeps the app shell available offline (so the PWA opens instantly from the home screen).
 * GitHub API calls are never cached here – the panel always shows the live state.
 * __VERSION__ is replaced with the commit on deploy, so every release refreshes the cache.
 */
const CACHE = 'ai-team-__VERSION__';
const SHELL = [
    './', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png',
    'src/main.js', 'src/ui.js', 'src/i18n.js', 'src/github.js', 'src/model.js', 'src/views/tasks.js', 'src/views/more.js',
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const url = new URL(e.request.url);
    if (e.request.method !== 'GET' || url.origin !== location.origin) return; // API and uploads: straight to the network
    // Network first (fresh after a deploy), cache as the offline fallback.
    e.respondWith(fetch(e.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
    }).catch(() => caches.match(e.request).then((hit) => hit ?? caches.match('index.html'))));
});
