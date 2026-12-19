// Ortak depolama: video/GIF dosyası IndexedDB'de, küçük ayarlar localStorage'da.
// localStorage senkron okunduğu için yeni sekme ilk karede doğru görünür (beyaz flaş yok).
const PA = (() => {
  const DB_NAME = 'piksel-arkaplan';
  const STORE = 'media';
  const KEY = 'current';
  const LS = { palette: 'pa.palette', shortcuts: 'pa.shortcuts', settings: 'pa.settings', poster: 'pa.poster', meta: 'pa.meta', time: 'pa.t' };

  const DEFAULTS = {
    theme: 'default',   // default | pixel | art | minimal | dark
    dim: 20,            // karartma %
    fit: 'cover',       // cover | contain
    pos: 'center',      // top | center | bottom
    speed: 1,
    clock: true,
    date: true,
    search: true,
    shortcuts: true,
    links: true,        // Gmail / Görseller (varsayılan tema)
    adaptive: true,     // arama çubuğu rengi arka plana uysun
    vignette: true,
    scanlines: false,
    resume: true,
    batteryPause: true
  };

  let dbPromise = null;
  function db() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }

  async function run(mode, fn) {
    const d = await db();
    return new Promise((resolve, reject) => {
      const tx = d.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  function readJSON(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  const channel = 'BroadcastChannel' in self ? new BroadcastChannel('piksel-arkaplan') : null;

  return {
    LS,
    DEFAULTS,
    getMedia: () => run('readonly', (s) => s.get(KEY)),
    putMedia: (rec) => run('readwrite', (s) => s.put(rec, KEY)),
    deleteMedia: () => run('readwrite', (s) => s.delete(KEY)),

    loadSettings() {
      return Object.assign({}, DEFAULTS, readJSON(LS.settings, {}));
    },
    saveSettings(s) {
      try { localStorage.setItem(LS.settings, JSON.stringify(s)); } catch (e) {}
    },
    meta: () => readJSON(LS.meta, null),
    palette: () => readJSON(LS.palette, null),

    notify(type) { if (channel) channel.postMessage({ type }); },
    listen(fn) { if (channel) channel.addEventListener('message', (e) => fn(e.data)); }
  };
})();
