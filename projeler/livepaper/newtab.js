(() => {
  const root = document.documentElement;
  const $ = (id) => document.getElementById(id);
  // Panelin içindeki canlı önizlemede çalışıyorsak: kaldığı yeri kaydetme, sürükle-bırak yok.
  const PREVIEW = new URLSearchParams(location.search).has('preview');
  if (PREVIEW) root.classList.add('preview');
  const stage = $('stage');
  let settings = PA.loadSettings();
  let el = null;          // <video> ya da <img>
  let url = null;
  let kind = null;
  let onBattery = false;

  const LOGO_LIGHT = 'https://www.google.com/images/branding/googlelogo/2x/googlelogo_light_color_272x92dp.png';
  const LOGO_COLOR = 'https://www.google.com/images/branding/googlelogo/2x/googlelogo_color_272x92dp.png';

  const TEXT = {
    default: { ph: "Google'da arayın veya bir URL yazın", add: 'Kısayol ekle' },
    pixel:   { ph: 'ARA YA DA ADRES YAZ', add: 'EKLE' },
    art:     { ph: 'Ne arıyorsun?', add: 'ekle' },
    minimal: { ph: 'Ara', add: 'Kısayol ekle' },
    dark:    { ph: 'Ara ya da adres yaz', add: 'Ekle' },
    epic:    { ph: 'Yolun nereye, yolcu?', add: 'Ekle' },
    eerie:   { ph: 'Ara', add: 'Ekle' }
  };

  function greeting(h) {
    if (h >= 5 && h < 12) return 'Günaydın';
    if (h >= 12 && h < 18) return 'Tünaydın';
    if (h >= 18 && h < 22) return 'İyi akşamlar';
    return 'İyi geceler';
  }

  // ================= Tema =================
  function applyTheme() {
    const t = TEXT[settings.theme] ? settings.theme : 'default';
    $('q').placeholder = TEXT[t].ph;
    if (t === 'default') loadLogo();
    renderClock();
    renderShortcuts();
  }

  // Koyu arka planda beyaz logo, açık arka planda renkli logo.
  function loadLogo() {
    if (settings.theme !== 'default') return;
    const want = root.classList.contains('ad-light') ? LOGO_COLOR : LOGO_LIGHT;
    const img = $('logo');
    if (img.dataset.src === want) return;
    img.dataset.src = want;
    img.onload = () => { img.hidden = false; $('logoText').hidden = true; };
    img.onerror = () => { img.hidden = true; $('logoText').hidden = false; };
    img.src = want;
  }
  const _applyPalette = PA.applyPalette;
  PA.applyPalette = (s) => { _applyPalette(s); loadLogo(); };

  // ================= Oynatma kuralı =================
  // Sadece sekme görünürken oynar; pildeyken (ayar açıksa) durur.
  function shouldPlay() {
    return !document.hidden && !(settings.batteryPause && onBattery);
  }

  function update() {
    if (!el) return;
    const play = shouldPlay();
    if (kind === 'video') {
      if (play) {
        if (el.paused) el.play().catch(() => {});
      } else if (!el.paused) {
        el.pause();
      }
    } else {
      // GIF durdurulamaz; gizleyip ilk kareyi gösteriyoruz, böylece çözümleme de durur.
      root.classList.toggle('gif-paused', !play);
    }
  }

  function saveTime() {
    if (PREVIEW) return;
    if (kind === 'video' && el && settings.resume && el.currentTime > 0) {
      try { localStorage.setItem(PA.LS.time, el.currentTime.toFixed(2)); } catch (e) {}
    }
  }

  // ================= Medya =================
  function unload() {
    if (el) {
      if (kind === 'video') { el.pause(); el.removeAttribute('src'); el.load(); }
      el.remove();
    }
    if (url) URL.revokeObjectURL(url);
    el = url = kind = null;
    root.classList.remove('ready', 'gif-paused');
  }

  async function load() {
    let rec = null;
    try { rec = await PA.getMedia(); } catch (e) { console.error(e); }
    unload();

    if (!rec) {
      root.classList.remove('has-media');
      root.style.removeProperty('--poster');
      root.classList.add('no-media');
      PA.applyPalette(settings);
      return;
    }
    root.classList.remove('no-media');
    root.classList.add('has-media');
    const poster = localStorage.getItem(PA.LS.poster);
    if (poster) root.style.setProperty('--poster', 'url("' + poster + '")');
    PA.applyPalette(settings);
    // Renk analizi olmayan eski bir arka plansa, kayıtlı ilk kareden bir kez çıkar.
    if (settings.adaptive && poster && !PA.palette()) {
      PAMedia.paletteFromPoster(poster).then((p) => { PAMedia.savePalette(p); PA.applyPalette(settings); });
    }

    kind = rec.kind;
    url = URL.createObjectURL(rec.blob);

    if (kind === 'video') {
      const v = document.createElement('video');
      v.muted = true;
      v.defaultMuted = true;
      v.loop = true;
      v.playsInline = true;
      v.preload = 'auto';
      v.disablePictureInPicture = true;
      v.disableRemotePlayback = true;
      v.setAttribute('aria-hidden', 'true');
      v.tabIndex = -1;
      v.addEventListener('loadedmetadata', () => {
        v.defaultPlaybackRate = v.playbackRate = settings.speed;
        if (settings.resume) {
          const t = parseFloat(localStorage.getItem(PA.LS.time));
          if (t > 0 && v.duration > 1) v.currentTime = t % v.duration;
        }
        update();
      }, { once: true });
      v.addEventListener('playing', () => root.classList.add('ready'), { once: true });
      v.addEventListener('loadeddata', () => { if (!shouldPlay()) root.classList.add('ready'); }, { once: true });
      v.src = url;
      el = v;
    } else {
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.onload = () => root.classList.add('ready');
      img.src = url;
      el = img;
    }
    stage.appendChild(el);
    update();
  }

  // ================= Saat ve tarih =================
  let clockTimer = 0;
  const dateFmt = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' });
  function renderClock() {
    clearTimeout(clockTimer);
    if (settings.theme === 'default') return;   // Google tarzı temada saat yok
    const n = new Date();
    const h = String(n.getHours()).padStart(2, '0');
    const m = String(n.getMinutes()).padStart(2, '0');
    const clock = $('clock');
    if (settings.theme === 'dark') {
      clock.textContent = '';
      clock.append(h, Object.assign(document.createElement('b'), { textContent: ':' }), m);
    } else {
      clock.textContent = h + ':' + m;
    }
    $('greet').textContent = greeting(n.getHours());
    let d = dateFmt.format(n);
    if (settings.theme === 'art') d = d.toLocaleLowerCase('tr-TR');
    $('date').textContent = d;
    // Dakikada bir güncelle, saniyelik iş yok.
    clockTimer = setTimeout(renderClock, 60000 - (n.getSeconds() * 1000 + n.getMilliseconds()) + 30);
  }

  // ================= Arama =================
  function looksLikeUrl(text) {
    return !/\s/.test(text) && (/^https?:\/\//i.test(text) || /^[^\s.]+(\.[^\s.]+)+(\/.*)?$/i.test(text) && /\.[a-z]{2,}(\/|$|:)/i.test(text));
  }
  function toUrl(text) {
    return /^https?:\/\//i.test(text) ? text : 'https://' + text;
  }

  $('search').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('q').value.trim();
    if (!text) return;
    if (looksLikeUrl(text)) location.href = toUrl(text);
    else chrome.search.query({ text, disposition: 'CURRENT_TAB' });
  });

  $('ai').addEventListener('click', () => {
    const text = $('q').value.trim();
    location.href = 'https://www.google.com/search?udm=50' + (text ? '&q=' + encodeURIComponent(text) : '');
  });

  // ================= Kısayollar =================
  const MAX_SC = 10;
  function readShortcuts() {
    try { return JSON.parse(localStorage.getItem(PA.LS.shortcuts)); } catch (e) { return null; }
  }
  function writeShortcuts(list) {
    try { localStorage.setItem(PA.LS.shortcuts, JSON.stringify(list)); } catch (e) {}
    PA.notify('shortcuts');
  }
  function nameFor(title, link) {
    let host = '';
    try { host = new URL(link).hostname.replace(/^www\./, ''); } catch (e) {}
    const t = (title || '').trim();
    return t && t.length <= 18 ? t : (host.split('.')[0] || t || link);
  }
  function favicon(link) {
    return chrome.runtime.getURL('/_favicon/?pageUrl=' + encodeURIComponent(link) + '&size=32');
  }

  async function ensureShortcuts() {
    let list = readShortcuts();
    if (Array.isArray(list)) return list;
    list = [];
    try {
      const top = await chrome.topSites.get();
      list = top.filter((s) => /^https?:/.test(s.url)).slice(0, 8)
        .map((s) => ({ title: nameFor(s.title, s.url), url: s.url }));
    } catch (e) {}
    writeShortcuts(list);
    return list;
  }

  function renderShortcuts() {
    const box = $('shortcuts');
    const list = readShortcuts() || [];
    const label = (TEXT[settings.theme] || TEXT.default).add;
    box.textContent = '';
    list.forEach((s, i) => {
      const wrap = document.createElement('div');
      wrap.className = 'sc';
      const a = document.createElement('a');
      a.href = s.url;
      a.title = s.title;
      const ico = document.createElement('span');
      ico.className = 'sc-ico';
      const img = document.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = favicon(s.url);
      ico.appendChild(img);
      const lab = document.createElement('span');
      lab.className = 'sc-label';
      lab.lang = 'en';   // 8-bit temada büyük harfe çevirirken "i" -> "I" olsun
      lab.textContent = s.title;
      a.append(ico, lab);
      const del = document.createElement('button');
      del.className = 'sc-del';
      del.type = 'button';
      del.title = 'Kaldır';
      del.setAttribute('aria-label', s.title + ' kısayolunu kaldır');
      del.textContent = '×';
      del.addEventListener('click', () => {
        const cur = readShortcuts() || [];
        cur.splice(i, 1);
        writeShortcuts(cur);
        renderShortcuts();
      });
      wrap.append(a, del);
      box.appendChild(wrap);
    });
    if (list.length < MAX_SC) {
      const wrap = document.createElement('div');
      wrap.className = 'sc';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sc-main';
      b.title = label;
      b.innerHTML = '<span class="sc-ico">+</span>';
      const lab = document.createElement('span');
      lab.className = 'sc-label';
      lab.textContent = label;
      b.appendChild(lab);
      b.addEventListener('click', openDialog);
      wrap.appendChild(b);
      box.appendChild(wrap);
    }
  }

  const dlg = $('scDialog');
  function openDialog() {
    $('scName').value = '';
    $('scUrl').value = '';
    dlg.showModal();
    $('scName').focus();
  }
  $('scCancel').addEventListener('click', () => dlg.close());
  $('scForm').addEventListener('submit', (e) => {
    const name = $('scName').value.trim();
    const link = $('scUrl').value.trim();
    if (!name || !link) { e.preventDefault(); return; }
    const cur = readShortcuts() || [];
    cur.push({ title: name, url: toUrl(link) });
    writeShortcuts(cur.slice(0, MAX_SC));
    renderShortcuts();
  });

  // ================= Paneli aç =================
  $('gear').addEventListener('click', () => chrome.runtime.openOptionsPage());

  // ================= Bu sayfaya sürükle-bırak =================
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  if (!PREVIEW) window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; root.classList.add('dragging'); });
  window.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  window.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; root.classList.remove('dragging'); } });
  window.addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    root.classList.remove('dragging');
    root.classList.add('saving');
    const text = $('dropText');
    try {
      await PAMedia.save(e.dataTransfer.files[0], (step) => { text.textContent = step; });
      await load();
    } catch (err) {
      text.textContent = PAMedia.errorText(err);
      await new Promise((r) => setTimeout(r, 3000));
    } finally {
      root.classList.remove('saving');
      text.textContent = 'Yeni arka plan olarak kaydedilecek';
    }
  });

  // ================= Olaylar =================
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveTime(); else renderClock();
    update();
  });
  window.addEventListener('pagehide', saveTime);

  if (navigator.getBattery) {
    navigator.getBattery().then((b) => {
      const sync = () => { onBattery = !b.charging; update(); };
      b.addEventListener('chargingchange', sync);
      sync();
    }).catch(() => {});
  }

  PA.listen((m) => {
    if (m.type === 'media') load();
    if (m.type === 'shortcuts') renderShortcuts();
    if (m.type === 'settings') {
      const prevTheme = settings.theme;
      settings = PA.loadSettings();
      PA.applySettings(settings);
      PA.applyPalette(settings);
      if (kind === 'video' && el) el.defaultPlaybackRate = el.playbackRate = settings.speed;
      if (prevTheme !== settings.theme) applyTheme(); else renderClock();
      update();
    }
  });

  applyTheme();
  ensureShortcuts().then(renderShortcuts);
  load();
})();
