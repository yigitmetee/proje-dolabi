(() => {
  const $ = (id) => document.getElementById(id);
  const drop = $('drop'), fileInput = $('file');
  let settings = PA.loadSettings();
  let busy = false;

  const THEME_NOTES = {
    default: 'Google yeni sekmesi gibi; arka plan senin.',
    pixel: 'Retro piksel saat ve kutular.',
    art: 'Sol altta serif saat, ince arama çizgisi.',
    minimal: 'İnce saat, yalnızca simgeler.',
    dark: 'Koyu kutular, renkli vurgu.',
    epic: 'Altın süslemeler ve selamlama.',
    eerie: 'Soğuk tonlar, arada titreyen saat.'
  };

  // ---------- Durum satırı ----------
  let toastTimer = 0;
  function say(text, kind) {
    const t = $('toast');
    clearTimeout(toastTimer);
    t.textContent = text || 'hazır.';
    t.className = kind || '';
    if (text) toastTimer = setTimeout(() => { t.textContent = 'hazır.'; t.className = ''; }, kind === 'err' ? 7000 : 4000);
  }

  // Başlıktaki tarih damgası
  (function stamp() {
    const n = new Date();
    const pad = (x) => String(x).padStart(2, '0');
    $('stamp').textContent = 'v' + chrome.runtime.getManifest().version + ' — ' + pad(n.getDate()) + '.' + pad(n.getMonth() + 1) + '.' + n.getFullYear();
  })();

  function fmtSize(b) {
    return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  }

  // ---------- Dosya işleme ----------
  async function handle(file) {
    if (!file || busy) return;
    busy = true;
    drop.classList.add('working');
    try {
      const meta = await PAMedia.save(file, (step) => { $('busyText').textContent = step; });
      say('kaydedildi — yeni sekme artık bu arka planı kullanıyor.', 'ok');
      await renderCurrent(meta);
    } catch (err) {
      console.error(err);
      say(PAMedia.errorText(err), 'err');
    } finally {
      busy = false;
      drop.classList.remove('working');
      fileInput.value = '';
    }
  }

  const pick = () => { if (!busy) fileInput.click(); };
  $('pick').addEventListener('click', (e) => { e.stopPropagation(); pick(); });
  $('change').addEventListener('click', pick);
  drop.addEventListener('click', () => { if (drop.classList.contains('empty')) pick(); });
  drop.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === drop) { e.preventDefault(); pick(); }
  });
  fileInput.addEventListener('change', () => handle(fileInput.files[0]));

  // Sürükle-bırak: sayfanın her yerine bırakılabilir.
  let depth = 0;
  const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files');
  window.addEventListener('dragenter', (e) => { if (!hasFiles(e)) return; e.preventDefault(); depth++; drop.classList.add('over'); });
  window.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
  window.addEventListener('dragleave', () => { if (--depth <= 0) { depth = 0; drop.classList.remove('over'); } });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    drop.classList.remove('over');
    handle(e.dataTransfer.files[0]);
  });
  window.addEventListener('paste', (e) => {
    const f = e.clipboardData && e.clipboardData.files[0];
    if (f) handle(f);
  });

  // ---------- Şu anki arka plan ----------
  async function renderCurrent(meta) {
    meta = meta || PA.meta();
    const preview = $('preview');
    preview.textContent = '';
    const rec = await PA.getMedia().catch(() => null);
    if (!rec) {
      drop.classList.add('empty');
      $('info').hidden = true;
      return;
    }
    drop.classList.remove('empty');
    meta = meta || { name: rec.name, size: rec.size, kind: rec.kind };

    // Canlı önizleme: gerçek yeni sekme sayfası, küçültülmüş halde.
    const frame = document.createElement('iframe');
    frame.src = 'newtab.html?preview=1';
    frame.title = 'Yeni sekme önizlemesi';
    frame.tabIndex = -1;
    frame.setAttribute('aria-hidden', 'true');
    preview.appendChild(frame);
    fitPreview();

    $('metaName').textContent = meta.name || 'Dosya';
    const bits = [];
    if (meta.w) bits.push(meta.w + '×' + meta.h);
    if (meta.duration) bits.push(Math.round(meta.duration) + ' sn');
    bits.push(fmtSize(meta.size || rec.size));
    bits.push(meta.kind === 'video' ? 'Video' : meta.gif ? 'GIF' : 'Resim');
    $('metaInfo').textContent = bits.join(' · ');

    const warns = PAMedia.warnings(meta);
    $('warn').hidden = !warns.length;
    $('warn').textContent = warns.join(' ');

    const pal = PA.palette();
    $('swatches').hidden = !pal;
    if (pal) {
      $('swBg').style.background = pal.bg;
      $('swAcc').style.background = pal.acc;
    }
    $('info').hidden = false;
  }

  $('openTab').addEventListener('click', () => chrome.tabs.create({}));

  // Sekme çubuğu rengi: arka plandan bulunan rengi panoya kopyala, Chrome'un tema ayarını aç.
  function toHex(color) {
    const c = document.createElement('canvas').getContext('2d');
    c.fillStyle = '#000';
    c.fillStyle = color;
    return c.fillStyle;   // tarayıcı #rrggbb biçimine çevirir
  }
  $('tabColor').addEventListener('click', async () => {
    const pal = PA.palette();
    let copied = '';
    if (pal) {
      copied = toHex(pal.bg).toUpperCase();
      try { await navigator.clipboard.writeText(copied); } catch (e) { copied = ''; }
    }
    chrome.tabs.create({ url: 'chrome://settings/appearance' });
    say(copied
      ? copied + ' kopyalandı — Tema > özel renk alanına yapıştır.'
      : 'Görünüm > Tema bölümünden renk seç.', 'ok');
  });
  $('remove').addEventListener('click', async () => {
    await PAMedia.clear();
    await renderCurrent();
    say('arka plan kaldırıldı.', 'ok');
  });

  // Önizleme ekran oranında ve ekran çözünürlüğünde çizilir, sonra kutuya sığacak kadar küçültülür.
  const SCREEN_W = Math.max(1024, screen.width || 1920);
  const SCREEN_H = Math.max(576, screen.height || 1080);
  drop.style.aspectRatio = SCREEN_W + ' / ' + SCREEN_H;
  function fitPreview() {
    const f = $('preview').querySelector('iframe');
    if (!f) return;
    const scale = drop.clientWidth / SCREEN_W;
    f.style.width = SCREEN_W + 'px';
    f.style.height = SCREEN_H + 'px';
    f.style.transform = 'scale(' + scale + ')';
  }
  new ResizeObserver(fitPreview).observe(drop);

  // ---------- Ayarlar ----------
  function commit() {
    PA.saveSettings(settings);
    PA.notify('settings');
  }

  function paintRange() {
    const r = $('dim');
    r.value = settings.dim;
    r.style.setProperty('--p', (settings.dim / Number(r.max)) * 100 + '%');
    $('dimOut').textContent = settings.dim + '%';
  }

  function paint() {
    document.querySelectorAll('.sw').forEach((b) => b.setAttribute('aria-checked', String(!!settings[b.dataset.key])));
    document.querySelectorAll('.seg').forEach((seg) => {
      seg.querySelectorAll('button').forEach((b) => {
        const v = seg.hasAttribute('data-num') ? Number(b.dataset.v) : b.dataset.v;
        const on = settings[seg.dataset.key] === v;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
    });
    $('themeNote').textContent = THEME_NOTES[settings.theme] || '';
    paintRange();
  }

  document.querySelectorAll('.sw').forEach((b) => b.addEventListener('click', () => {
    settings[b.dataset.key] = !settings[b.dataset.key];
    paint(); commit();
  }));
  document.querySelectorAll('.seg').forEach((seg) => seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    settings[seg.dataset.key] = seg.hasAttribute('data-num') ? Number(b.dataset.v) : b.dataset.v;
    paint(); commit();
  }));
  $('dim').addEventListener('input', (e) => {
    settings.dim = Number(e.target.value);
    paintRange();
    commit();
  });

  // Başka sekmeden gelen değişiklikleri yansıt.
  PA.listen((m) => {
    if (m.type === 'media' && !busy) renderCurrent();
    if (m.type === 'settings') { settings = PA.loadSettings(); paint(); }
  });

  paint();
  renderCurrent();
})();
