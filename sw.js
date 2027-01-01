// Keeps judge.html working with no signal after the first visit.
const CACHE = 'judge-v14';
const PRECACHE = ['judge.html', 'room.js', 'play.html', 'buzzer-host.js', 'phone-round.js', 'menu-offline.js', 'quip_clash.html', 'draw_and_guess.html', 'ydkj.html', 'fib_finder.html'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting())
));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));

function isFirebaseTraffic(url) {
  const host = url.hostname;
  return host === 'gstatic.com' || host.endsWith('.gstatic.com')
    || host === 'firebaseio.com' || host.endsWith('.firebaseio.com')
    || host.endsWith('.firebasedatabase.app')
    || host.endsWith('.googleapis.com')
    || host.endsWith('.firebaseapp.com');
}

self.addEventListener('fetch', e => {
  let url;
  try { url = new URL(e.request.url); } catch (err) { return; }
  // Never intercept or cache Firebase / Google SDK traffic.
  if (isFirebaseTraffic(url)) return;
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
