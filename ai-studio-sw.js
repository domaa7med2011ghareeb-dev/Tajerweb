const CACHE_NAME = 'tajer-engineer-shell-v1';
const SHELL_ASSETS = [
  '/ai-studio.html',
  '/css/ai-studio.css',
  '/js/ai-studio-app.js',
  '/ai-preview.html',
  '/js/ai-preview-host.js',
  '/ai-studio-manifest.json'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((c) => c.addAll(SHELL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/ai-preview.html')) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
