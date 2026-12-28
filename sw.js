// Keeps judge.html working with no signal after the first visit.
self.addEventListener('install', e => e.waitUntil(caches.open('judge-v1').then(c => c.add('judge.html'))));
self.addEventListener('fetch', e => e.respondWith(
  fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))
));
