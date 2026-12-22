// Derevuşka service worker: the game opens fast and works offline once loaded.
// The page itself is fetched from the network first, so a new Netlify deploy shows up on the next launch.
const CACHE = 'derevuska-v4';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png?v=2', './icons/icon-512.png?v=2', './icons/apple-touch-icon.png?v=2'];

// recorded sounds, stored for offline play. If one is ever replaced, raise the number in CACHE
const SOUNDS = ['balta1', 'balta2', 'balta3', 'balta4', 'tas1', 'tas2', 'tas3', 'cevher1', 'cevher2', 'cevher3', 'ors1', 'ors2', 'ors3', 'devrilme', 'cekic1', 'cekic2', 'koy1', 'koy2', 'cimen1', 'cimen2', 'cimen3', 'cimen4', 'toprak1', 'toprak2', 'toprak3', 'toprak4', 'ahsap1', 'ahsap2', 'ahsap3', 'ahsap4', 'cup1', 'cup2', 'su1', 'su2', 'su3', 'nehir', 'yagmur', 'kuslar', 'circir', 'ates'].map(f => './sesler/' + f + '.mp3');

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE).then(() => Promise.all(SOUNDS.map(u => c.add(u).catch(() => {}))))).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isPage = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  if (isPage) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(m => m || caches.match('./index.html'))));
    return;
  }
  // icons, fonts: cache first, then network
  e.respondWith(caches.match(req).then(m => m || fetch(req).then(res => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
