// İlk çizimden önce çalışır: tema, ayarlar ve kayıtlı ilk kare.
(function () {
  const root = document.documentElement;
  PA.applySettings = function (s) {
    root.dataset.theme = s.theme;
    root.style.setProperty('--dim', String(s.dim / 100));
    root.dataset.fit = s.fit;
    root.dataset.pos = s.pos;
    root.classList.toggle('no-clock', !s.clock);
    root.classList.toggle('no-date', !s.date);
    root.classList.toggle('no-search', !s.search);
    root.classList.toggle('no-shortcuts', !s.shortcuts);
    root.classList.toggle('no-links', !s.links);
    root.classList.toggle('no-vignette', !s.vignette);
    root.classList.toggle('scanlines', !!s.scanlines);
  };
  // Arka plandan çıkarılan renkleri CSS değişkeni olarak uygular (kapalıysa temanın kendi renkleri).
  const VARS = ['bg', 'bgA', 'chip', 'fg', 'ph', 'acc', 'accA', 'dot'];
  PA.applyPalette = function (s) {
    const p = s.adaptive && root.classList.contains('has-media') ? PA.palette() : null;
    VARS.forEach((k) => {
      if (p && p[k]) root.style.setProperty('--ad-' + k, p[k]);
      else root.style.removeProperty('--ad-' + k);
    });
    root.classList.toggle('ad-light', !!(p && !p.dark));
  };

  const settings = PA.loadSettings();
  PA.applySettings(settings);

  const poster = localStorage.getItem(PA.LS.poster);
  if (poster) {
    root.style.setProperty('--poster', 'url("' + poster + '")');
    root.classList.add('has-media');
  }
  PA.applyPalette(settings);
})();
