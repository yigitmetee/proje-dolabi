// Dosyayı inceler (oynatılabilir mi, boyutu, ilk kare) ve kaydeder.
const PAMedia = (() => {
  const POSTER_MAX_W = 1280;

  function kindOf(file) {
    const t = (file.type || '').toLowerCase();
    const n = (file.name || '').toLowerCase();
    if (t.startsWith('video/') || /\.(mp4|m4v|webm|mov|ogv)$/.test(n)) return 'video';
    if (t.startsWith('image/') || /\.(gif|png|jpe?g|webp|avif)$/.test(n)) return 'image';
    return null;
  }

  function withTimeout(p, ms, msg) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms))]);
  }

  function snapshot(source, w, h) {
    const scale = Math.min(1, POSTER_MAX_W / w);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * scale));
    c.height = Math.max(1, Math.round(h * scale));
    c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.75);
  }

  // ---------- Renk analizi (yüklemede bir kez çalışır) ----------
  function sample(source, w, h) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = Math.max(1, Math.round(64 * h / w));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, c.width, c.height);
    return ctx.getImageData(0, 0, c.width, c.height).data;
  }

  function hsl(h, s, l, a) {
    const f = (x) => Math.round(x * 1000) / 10;
    return a == null ? `hsl(${Math.round(h)} ${f(s)}% ${f(l)}%)` : `hsl(${Math.round(h)} ${f(s)}% ${f(l)}% / ${a})`;
  }

  // Örnek karelerden baskın tonu ve genel parlaklığı bulur, arama çubuğu renklerini üretir.
  function buildPalette(samples) {
    const BINS = 36;
    const bins = new Float64Array(BINS), sx = new Float64Array(BINS), sy = new Float64Array(BINS), ss = new Float64Array(BINS);
    let n = 0, lumSum = 0;
    for (const d of samples) {
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const chroma = max - min;
        lumSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
        n++;
        if (chroma < 0.08) continue;
        let h;
        if (max === r) h = ((g - b) / chroma) % 6;
        else if (max === g) h = (b - r) / chroma + 2;
        else h = (r - g) / chroma + 4;
        h = (h * 60 + 360) % 360;
        const l = (max + min) / 2;
        const sat = chroma / (1 - Math.abs(2 * l - 1) || 1);
        const k = Math.floor(h / (360 / BINS)) % BINS;
        bins[k] += chroma;
        sx[k] += Math.cos(h * Math.PI / 180) * chroma;
        sy[k] += Math.sin(h * Math.PI / 180) * chroma;
        ss[k] += sat * chroma;
      }
    }
    if (!n) return null;
    let best = 0, bestW = -1;
    for (let k = 0; k < BINS; k++) {
      const w = bins[(k + BINS - 1) % BINS] + bins[k] + bins[(k + 1) % BINS];
      if (w > bestW) { bestW = w; best = k; }
    }
    let x = 0, y = 0, sw = 0;
    for (const k of [(best + BINS - 1) % BINS, best, (best + 1) % BINS]) { x += sx[k]; y += sy[k]; sw += ss[k]; }
    const hue = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
    const sat = bestW > 0 ? sw / bestW : 0;
    const share = bestW / n;              // renkli alanın oranı
    const lum = lumSum / n;               // ortalama parlaklık
    const colorful = share > 0.06;
    const dark = lum < 0.5;
    const s = colorful ? Math.min(0.6, Math.max(0.32, sat * 0.75)) : 0;

    let bg, chip, fg, ph;
    if (dark) {
      const l = colorful ? 0.24 : 0.12;
      bg = [hue, s, l]; chip = [hue, s, l + 0.08];
      fg = '#f1f3f4'; ph = 'rgba(255, 255, 255, .62)';
    } else {
      const l = colorful ? 0.9 : 0.97;
      bg = [hue, s, l]; chip = [hue, s, l - 0.07];
      fg = '#1f1f1f'; ph = 'rgba(0, 0, 0, .55)';
    }
    return {
      dark,
      colorful,
      bg: hsl(...bg),
      bgA: hsl(...bg, dark ? 0.82 : 0.7),
      chip: hsl(...chip),
      fg,
      ph,
      acc: colorful ? hsl(hue, 0.72, dark ? 0.6 : 0.45) : (dark ? '#e8eaed' : '#3c4043'),
      accA: colorful ? hsl(hue, 0.72, 0.6, 0.55) : 'rgba(255, 255, 255, .4)',
      dot: hsl(hue, colorful ? 0.35 : 0, 0.16, 0.85)
    };
  }

  function savePalette(p) {
    try {
      if (p) localStorage.setItem(PA.LS.palette, JSON.stringify(p));
      else localStorage.removeItem(PA.LS.palette);
    } catch (e) {}
  }

  // Eski sürümde yüklenmiş arka planlar için: kayıtlı ilk kareden renk çıkar.
  function paletteFromPoster(dataUrl) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(buildPalette([sample(img, img.naturalWidth, img.naturalHeight)]));
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  async function analyzeVideo(file) {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    try {
      v.src = url;
      await withTimeout(new Promise((res, rej) => {
        v.onloadeddata = res;
        v.onerror = () => rej(new Error('codec'));
      }), 20000, 'codec');
      if (!v.videoWidth) throw new Error('codec');
      const t = Math.min(0.05, (v.duration || 1) / 2);
      if (Math.abs(v.currentTime - t) > 0.01) {
        v.currentTime = t;
        await withTimeout(new Promise((res) => { v.onseeked = res; }), 5000, 'codec').catch(() => {});
      }
      const poster = snapshot(v, v.videoWidth, v.videoHeight);
      const samples = [sample(v, v.videoWidth, v.videoHeight)];
      // Videonun ortasından ve sonuna yakın bir yerden de renk örneği al.
      if (v.duration > 1 && isFinite(v.duration)) {
        for (const f of [0.5, 0.85]) {
          v.currentTime = v.duration * f;
          const ok = await withTimeout(new Promise((res) => { v.onseeked = () => res(true); }), 4000, 'seek').catch(() => false);
          if (ok) samples.push(sample(v, v.videoWidth, v.videoHeight));
        }
      }
      return {
        kind: 'video',
        w: v.videoWidth,
        h: v.videoHeight,
        duration: v.duration,
        poster,
        palette: buildPalette(samples)
      };
    } finally {
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
    }
  }

  async function analyzeImage(file) {
    let bmp;
    try {
      bmp = await createImageBitmap(file);
    } catch (e) {
      throw new Error('codec');
    }
    const out = {
      kind: 'image',
      gif: /gif/i.test(file.type) || /\.gif$/i.test(file.name),
      w: bmp.width,
      h: bmp.height,
      poster: snapshot(bmp, bmp.width, bmp.height),
      palette: buildPalette([sample(bmp, bmp.width, bmp.height)])
    };
    bmp.close();
    return out;
  }

  async function save(file, onStep) {
    const kind = kindOf(file);
    if (!kind) throw new Error('type');
    onStep && onStep('İnceleniyor…');
    const info = kind === 'video' ? await analyzeVideo(file) : await analyzeImage(file);
    onStep && onStep('Kaydediliyor…');
    const blob = file.slice(0, file.size, file.type || (kind === 'video' ? 'video/mp4' : 'image/gif'));
    await PA.putMedia({ blob, name: file.name, size: file.size, kind, savedAt: Date.now() });

    const meta = { name: file.name, size: file.size, type: file.type, kind,
                   gif: !!info.gif, w: info.w, h: info.h, duration: info.duration || 0 };
    try { localStorage.setItem(PA.LS.meta, JSON.stringify(meta)); } catch (e) {}
    try { localStorage.setItem(PA.LS.poster, info.poster); } catch (e) { localStorage.removeItem(PA.LS.poster); }
    savePalette(info.palette);
    localStorage.removeItem(PA.LS.time);
    PA.notify('media');
    return meta;
  }

  async function clear() {
    await PA.deleteMedia();
    [PA.LS.meta, PA.LS.poster, PA.LS.time, PA.LS.palette].forEach((k) => localStorage.removeItem(k));
    PA.notify('media');
  }

  function errorText(err) {
    const m = err && err.message;
    if (m === 'type') return 'Bu dosya türü desteklenmiyor. Video, GIF ya da resim seç.';
    if (m === 'codec') return 'Chrome bu dosyayı oynatamıyor. MP4 (H.264) ya da WebM dene.';
    if (err && err.name === 'QuotaExceededError') return 'Diskte yeterli yer yok.';
    return 'Bir şeyler ters gitti, tekrar dene.';
  }

  function warnings(meta) {
    const out = [];
    if (!meta) return out;
    if (meta.gif && meta.size > 8 * 1024 * 1024)
      out.push('Büyük GIF: aynı görüntünün MP4 hali çok daha hafif çalışır.');
    if (meta.kind === 'video' && Math.max(meta.w, meta.h) > 2600)
      out.push('4K video: 1080p sürümü ekranında aynı görünür, daha az güç harcar.');
    if (meta.size > 150 * 1024 * 1024)
      out.push('Dosya çok büyük: kısa bir döngü (10-30 sn) daha iyi olur.');
    return out;
  }

  return { kindOf, save, clear, errorText, warnings, paletteFromPoster, savePalette };
})();
