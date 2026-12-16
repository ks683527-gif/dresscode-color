const CACHE = 'dresscode-v3';
const FILES = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './color.js',
  './controller.js',
  './zoom.js',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

// 네트워크 우선: 게임 당일에 고친 내용이 바로 반영되고, 끊기면 캐시로 동작
self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request.url, { cache: 'no-cache' }) // 새 버전과 옛 파일이 섞이지 않게 서버에 확인
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })),
  );
});
