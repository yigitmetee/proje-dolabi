// PAKETAT - arayüz: menü, HUD, telefon, mini harita
'use strict';

const Settings = (() => {
  const KEY = 'paketat_settings_v1';
  const def = { quality: 'medium', autoRes: true, volume: 0.6, sound: true, fps: false, cam: 1 };
  let s = Object.assign({}, def);
  try { Object.assign(s, JSON.parse(localStorage.getItem(KEY)) || {}); } catch (e) { }
  if (!QUALITY[s.quality]) s.quality = 'medium';
  return { get: k => s[k], set(k, v) { s[k] = v; try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }, all: s };
})();

const UI = (() => {
  const $ = id => document.getElementById(id);
  let phoneOpen = false, tab = 'orders';
  let hudT = 0, phoneT = 0;
  let mmBase = null, mmCtx, mmScale = 0.62, mmOX = 470, mmOZ = 470;
  let handlers = {};

  function setTheme(coId) {
    const co = COMPANIES[coId];
    const r = document.documentElement.style;
    r.setProperty('--co', co.primary); r.setProperty('--co2', co.secondary); r.setProperty('--coD', co.dark);
  }

  // ---------- ana menü ----------
  function showMenu(h) {
    handlers = h;
    const m = $('menu');
    m.classList.remove('hidden');
    const prof = Profile.load();
    let selected = prof ? prof.company : 'azik';
    setTheme(selected);
    const coCards = Object.values(COMPANIES).map(co => `
      <div class="co-card ${co.id === selected ? 'sel' : ''}" data-co="${co.id}">
        <div class="co-head" style="background:${co.primary};color:${co.secondary}">${co.short}</div>
        <div class="co-name">${co.name}</div>
        <div class="co-slogan">“${co.slogan}”</div>
        <div class="co-desc">${co.desc}</div>
      </div>`).join('');
    const qOpts = Object.entries(QUALITY).map(([k, q]) => `<option value="${k}" ${Settings.get('quality') === k ? 'selected' : ''}>${q.label}</option>`).join('');
    const controls = `
      <div class="menu-section-title">Kontroller</div>
      <div class="controls-grid">
        <kbd>W / ↑</kbd><span>Gaz</span><kbd>S / ↓</kbd><span>Fren / Geri</span>
        <kbd>A D / ← →</kbd><span>Direksiyon</span><kbd>Boşluk</kbd><span>El freni</span>
        <kbd>T</kbd><span>Telefonu aç/kapat</span><kbd>E / Q</kbd><span>Siparişi kabul / reddet</span>
        <kbd>H</kbd><span>Korna</span><kbd>C</kbd><span>Kamera mesafesi</span>
        <kbd>R</kbd><span>Sıkıştıysan yola dön</span><kbd>Esc</kbd><span>Duraklat / ayarlar</span>
      </div>`;
    const cont = prof ? `
      <div class="menu-section-title">Kayıtlı profil</div>
      <div class="continue-card">
        <div class="av">${escapeHtml(prof.name[0] || 'K').toUpperCase()}</div>
        <div style="flex:1"><div style="font-weight:800;font-size:18px">${escapeHtml(prof.name)}</div>
          <div style="color:var(--ink2);font-size:13px">${COMPANIES[prof.company].name} · ${prof.deliveries} teslimat · ${fmtMoney(prof.money)} · ★ ${(Profile.rating() || 0).toFixed(2)}</div></div>
        <button class="btn" id="mContinue">Devam Et ▶</button>
      </div>
      <div style="margin-top:12px"><button class="btn ghost small" id="mNewToggle">+ Yeni profil oluştur</button></div>` : '';
    m.innerHTML = `
      <div class="menu-box paper">
        <div style="display:flex;justify-content:center">${window.paketatLogo ? window.paketatLogo(true) : 'PAKETAT'}</div>
        <div class="tagline">İstanbul trafiğinde yemek yetiştir. Sıcak, sağlam, zamanında. Kornaya alış, kaldırıma çık, üst geçidi kullan!</div>
        ${cont}
        <div id="mNew" class="${prof ? 'hidden' : ''}">
          <div class="menu-section-title">Kurye adın</div>
          <input class="name-input" id="mName" maxlength="16" placeholder="ör. Hızlı Ahmet" value="">
          <div class="menu-section-title">Firmanı seç — kask, yelek ve çanta bu firmanın renginde olacak</div>
          <div class="companies">${coCards}</div>
          <div class="row" style="margin-top:20px;justify-content:space-between">
            <div class="row"><span style="color:var(--ink2)">Grafik:</span><select class="sel-in" id="mQuality">${qOpts}</select></div>
            <button class="btn" id="mStart">Mesaiye Başla 🛵</button>
          </div>
        </div>
        ${controls}
      </div>`;
    m.querySelectorAll('.co-card').forEach(c => c.onclick = () => {
      selected = c.dataset.co;
      m.querySelectorAll('.co-card').forEach(x => x.classList.toggle('sel', x === c));
      setTheme(selected); Sound.init(); Sound.click();
    });
    const q = $('mQuality');
    if (q) q.onchange = () => { Settings.set('quality', q.value); };
    const start = $('mStart');
    if (start) start.onclick = () => {
      Sound.init();
      const name = ($('mName').value || '').trim() || 'Kurye ' + randInt(10, 99);
      if (prof && !confirm('Mevcut profil silinip yenisi oluşturulacak. Emin misin?')) return;
      const p = Profile.create(name, selected);
      m.classList.add('hidden');
      handlers.onStart(p, !!prof);
    };
    const c = $('mContinue');
    if (c) c.onclick = () => { Sound.init(); m.classList.add('hidden'); handlers.onStart(prof, false); };
    const t = $('mNewToggle');
    if (t) t.onclick = () => { $('mNew').classList.toggle('hidden'); };
  }
  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  // ---------- HUD ----------
  function startHud(profile) {
    setTheme(profile.company);
    const co = COMPANIES[profile.company];
    $('hud').classList.remove('hidden');
    $('phoneBtn').classList.remove('hidden');
    $('pcAv').textContent = (profile.name[0] || 'K').toUpperCase();
    $('pcName').textContent = profile.name;
    $('pcCo').textContent = co.name + ' Kurye';
    $('phTitle').textContent = co.name + ' Kurye';
    $('fps').classList.toggle('hidden', !Settings.get('fps'));
    $('compassN').classList.add('hidden');
    bakeMinimap();
    renderPhone();
    document.querySelectorAll('.ph-tabs button').forEach(b => b.onclick = () => { tab = b.dataset.tab; Sound.click(); renderPhone(); });
    $('phoneBtn').onclick = () => togglePhone();
    $('phBody').addEventListener('click', onPhoneClick);
  }

  function toast(msg, type = 'info', dur = 2200) {
    const box = $('toasts');
    while (box.children.length > 3) box.firstChild.remove();
    const d = document.createElement('div');
    d.className = 'toast ' + type; d.textContent = msg;
    box.appendChild(d);
    setTimeout(() => { d.style.transition = 'opacity .3s'; d.style.opacity = '0'; setTimeout(() => d.remove(), 300); }, dur);
  }

  function camFlash() {
    let el = $('camFlash');
    if (!el) { el = document.createElement('div'); el.id = 'camFlash'; el.style.cssText = 'position:fixed;inset:0;background:#fff;pointer-events:none;opacity:0;z-index:30;transition:opacity .5s'; document.body.appendChild(el); }
    el.style.transition = 'none'; el.style.opacity = 0.85;
    requestAnimationFrame(() => requestAnimationFrame(() => { el.style.transition = 'opacity .6s'; el.style.opacity = 0; }));
  }
  function flash(strength) {
    const el = $('shakeFx');
    el.style.boxShadow = `inset 0 0 ${80 + strength * 3}px rgba(255,0,0,${Math.min(0.7, strength / 50)})`;
    clearTimeout(flash.t);
    flash.t = setTimeout(() => { el.style.boxShadow = 'inset 0 0 120px rgba(255,0,0,0)'; }, 160);
  }

  const fmtTime = s => { const neg = s < 0; s = Math.abs(Math.ceil(s)); return (neg ? '-' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtDist = d => d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m';
  function tempDeg(a) {
    return a.food.kind === 'hot' ? Math.round(20 + a.temp * 0.55) + '°C' : Math.round(24 - a.temp * 0.26) + '°C';
  }

  function updateHud(dt, fps) {
    hudT -= dt;
    if (hudT > 0) return;
    hudT = 0.1;
    const p = Profile.data, ps = Player.state;
    $('spdVal').textContent = Math.round(Math.abs(ps.speed) * 3.6);
    $('surf').textContent = ps.crashT > 0 ? '💥 KAZA!' : ps.y > 1 ? '🌉 Üst geçit' : ps.onSidewalk ? '⚠ Kaldırım' : ps.speed < -0.2 ? '↩ Geri vites' : '';
    $('pcMoney').textContent = fmtMoney(p.money);
    const r = Profile.rating();
    $('pcRt').textContent = r ? '★ ' + r.toFixed(2) + '  ·  ' + p.deliveries + ' teslimat' : '★ Yeni kurye';
    if (Settings.get('fps')) $('fps').textContent = fps + ' FPS';

    const a = Orders.state.active;
    const ob = $('orderBar');
    if (!a) { ob.classList.add('hidden'); }
    else {
      ob.classList.remove('hidden');
      $('obIcon').textContent = a.food.icon;
      if (a.phase === 'pickup') {
        $('obStep').textContent = (a.urgent ? '⚡ ACİL · ' : '') + '① Restorana git';
        $('obTarget').textContent = a.restaurant.name;
        $('obMeters').style.opacity = 0.35;
      } else {
        $('obStep').textContent = (a.urgent ? '⚡ ACİL · ' : '') + '② Müşteriye teslim et';
        $('obTarget').textContent = a.name + ' — ' + a.food.name;
        $('obMeters').style.opacity = 1;
      }
      const sk = Orders.state.streak || 0;
      $('obDist').textContent = fmtDist(a.dist || 0) + ' uzaklıkta' + (a.incidents ? ` · ⚠ ${Math.ceil(a.incidents)} olay` : '') + (sk > 0 ? ` · 🔥 ${sk} seri` : '');
      const tm = $('obTimer');
      tm.textContent = fmtTime(a.timeLeft);
      tm.className = 'timer' + (a.timeLeft < 0 ? ' late' : a.timeLeft < 12 ? ' late' : a.timeLeft < 25 ? ' warn' : '');
      $('obTempL').textContent = (a.food.kind === 'hot' ? 'Sıcaklık ' : 'Soğukluk ') + tempDeg(a);
      const tEl = $('obTemp');
      tEl.style.width = a.temp + '%';
      tEl.style.background = a.food.kind === 'hot' ? (a.temp > 60 ? '#ee8a5a' : a.temp > 30 ? '#f0bd6a' : '#8fb7d8') : (a.temp > 60 ? '#7cc5d8' : a.temp > 30 ? '#a9cbd3' : '#ee9a6a');
      const iEl = $('obInt');
      iEl.style.width = a.integrity + '%';
      iEl.style.background = a.integrity > 65 ? '#7cbf84' : a.integrity > 35 ? '#ecc35a' : '#d96a58';
    }
    // teslim alma halkası
    const ring = $('ring'), rt = $('ringTxt');
    if (a && a.inZone) {
      ring.classList.remove('hidden'); rt.classList.remove('hidden');
      const prog = Orders.state.progress / 1.4;
      $('ringArc').setAttribute('stroke-dashoffset', 264 * (1 - prog));
      if (a.waiting) rt.textContent = `👨‍🍳 Sipariş hazırlanıyor... ${Math.ceil(a.prep)} sn`;
      else if (Math.abs(ps.speed) >= 1.6) rt.textContent = '✋ Dur ve bekle';
      else rt.textContent = a.phase === 'pickup' ? '📦 Paket alınıyor...' : '🛎 Teslim ediliyor...';
    } else { ring.classList.add('hidden'); rt.classList.add('hidden'); }

    if (phoneOpen) tickPhone();
    updatePhoneBadge();
  }

  // ---------- telefon ----------
  function togglePhone(force) {
    phoneOpen = force !== undefined ? force : !phoneOpen;
    $('phone').classList.toggle('hidden', !phoneOpen);
    document.body.classList.toggle('phone-open', phoneOpen);
    Sound.click();
    if (phoneOpen) {
      renderPhone();
      if (Math.abs(Player.state.speed) > 8) toast('📵 Sürerken telefona bakmak tehlikeli!', 'bad', 1600);
    }
  }
  function updatePhoneBadge() {
    const btn = $('phoneBtn');
    const has = !!Orders.state.offer && !phoneOpen;
    let b = btn.querySelector('.badge');
    if (has && !b) { b = document.createElement('div'); b.className = 'badge'; b.textContent = '1'; btn.appendChild(b); }
    if (!has && b) b.remove();
  }

  function onPhoneClick(e) {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    Sound.click();
    if (act === 'online') Orders.setOnline(true);
    if (act === 'offline') Orders.setOnline(false);
    if (act === 'accept') Orders.accept();
    if (act === 'reject') Orders.reject();
    if (act === 'cancel') { if (confirm('Siparişi iptal etmek puanını düşürür. Emin misin?')) Orders.cancel(); }
    if (act === 'pause') handlers.onPause && handlers.onPause();
  }
  function bindSettings(root) {
    root.querySelectorAll('[data-set]').forEach(inp => {
      const k = inp.dataset.set;
      inp.onchange = inp.oninput = () => {
        const v = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? parseFloat(inp.value) : inp.value;
        Settings.set(k, v);
        handlers.onSettings && handlers.onSettings(k, v);
      };
    });
  }

  function settingsHTML(dark) {
    const q = Object.entries(QUALITY).map(([k, v]) => `<option value="${k}" ${Settings.get('quality') === k ? 'selected' : ''}>${v.label}</option>`).join('');
    const cls = dark ? 'set-row' : '';
    return `
      <label class="${cls}">Grafik kalitesi <select class="sel-in" data-set="quality" >${q}</select></label>
      <label class="${cls}">Otomatik çözünürlük (takılma önleyici) <input type="checkbox" data-set="autoRes" ${Settings.get('autoRes') ? 'checked' : ''}></label>
      <label class="${cls}">Ses <input type="checkbox" data-set="sound" ${Settings.get('sound') ? 'checked' : ''}></label>
      <label class="${cls}">Ses seviyesi <input type="range" min="0" max="1" step="0.05" value="${Settings.get('volume')}" data-set="volume"></label>
      <label class="${cls}">FPS göster <input type="checkbox" data-set="fps" ${Settings.get('fps') ? 'checked' : ''}></label>`;
  }

  function renderPhone() {
    const body = $('phBody');
    const st = Orders.state, p = Profile.data;
    document.querySelectorAll('.ph-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    $('phSub').textContent = st.active ? 'Siparişte 🛵' : st.online ? 'Çevrimiçi — sipariş bekleniyor' : 'Çevrimdışı';
    let h = '';
    if (tab === 'orders') {
      if (st.active) {
        const a = st.active;
        const pick = a.phase === 'pickup';
        h = `
          <div class="card">
            <div class="offer-food"><div class="fi">${a.food.icon}</div><div><div style="font-weight:900;font-size:17px">${a.food.name}</div><div style="font-size:12px;color:var(--ink2)">Sipariş ücreti: <b style="color:var(--good)">${fmtMoney(a.pay)}</b></div></div></div>
            <div class="stat-row" style="margin-top:8px"><span>Kalan süre</span><b id="actTime">${fmtTime(a.timeLeft)}</b></div>
            <div class="stat-row"><span>Hedefe uzaklık</span><b id="actDist">${fmtDist(a.dist || 0)}</b></div>
            ${pick ? '' : `<div class="stat-row"><span>Yemek sıcaklığı</span><b id="actTemp">${tempDeg(a)}</b></div><div class="stat-row"><span>Paket durumu</span><b id="actInt">%${Math.round(a.integrity)}</b></div>`}
          </div>
          <div class="card steps">
            <div class="st ${pick ? 'on' : 'done'}"><div class="dot">${pick ? '1' : '✓'}</div><div><div class="tt">${a.restaurant.name}</div><div class="dd">Restorana git, önünde dur ve paketi al</div></div></div>
            <div class="st ${pick ? '' : 'on'}"><div class="dot">2</div><div><div class="tt">${a.name}</div><div class="dd">${a.address}</div>${a.note ? `<div class="note">📝 ${a.note}</div>` : ''}</div></div>
          </div>
          <button class="bigbtn gray" data-act="cancel" style="font-size:14px;padding:11px">Siparişi iptal et</button>`;
      } else if (st.offer) {
        const o = st.offer;
        h = `
          <div class="card" style="border:3px solid var(--co)">
            <div style="font-size:12px;font-weight:800;color:${o.urgent ? 'var(--bad)' : 'var(--co)'};letter-spacing:1px">${o.urgent ? '⚡ ACİL SİPARİŞ · ×1.6 ücret' : '🔔 YENİ SİPARİŞ'}</div>
            <div class="offer-food" style="margin-top:8px"><div class="fi">${o.food.icon}</div><div><div style="font-weight:900;font-size:17px">${o.food.name}</div><div style="font-size:13px;color:var(--ink2)">${o.restaurant.name}</div></div></div>
            <div class="offer-pay" style="margin-top:8px">${fmtMoney(o.pay)}</div>
            <div><span class="pill">📍 Restoran ${fmtDist(o.d1)}</span><span class="pill">🏠 Teslimat ${fmtDist(o.d2)}</span><span class="pill">⏱ ${fmtTime(o.timeLimit)}</span><span class="pill">${o.food.kind === 'hot' ? '🔥 Sıcak' : '❄️ Soğuk'}</span>${o.food.sens > 1.2 ? '<span class="pill">⚠️ Hassas</span>' : ''}</div>
            <div class="cd"><div id="offCd" style="width:${o.offerT / 18 * 100}%"></div></div>
            <div style="display:flex;gap:8px">
              <button class="bigbtn gray" data-act="reject" style="flex:1">Reddet <small>(Q)</small></button>
              <button class="bigbtn green" data-act="accept" style="flex:2">Kabul Et <small>(E)</small></button>
            </div>
          </div>`;
      } else if (st.online) {
        h = `<div class="card waiting"><div class="spinner"></div><b>Sipariş bekleniyor...</b><div style="font-size:12px;margin-top:6px">Yakındaki restoranlar taranıyor</div></div>
             <div class="card"><div class="stat-row"><span>Bu mesai teslimat</span><b>${st.session.count}</b></div><div class="stat-row"><span>Bu mesai kazanç</span><b>${fmtMoney(st.session.money)}</b></div></div>
             <button class="bigbtn gray" data-act="offline">Mesaiyi Bitir</button>`;
      } else {
        h = `<div class="card" style="text-align:center"><div style="font-size:48px">🛵</div><div style="font-weight:900;font-size:18px;margin:6px 0">Merhaba ${escapeHtml(p.name)}!</div><div style="font-size:13px;color:#777;margin-bottom:14px">Mesaiye başla, siparişler telefonuna düşsün.</div>
             <button class="bigbtn" data-act="online">Sipariş Al — Mesaiye Başla</button></div>
             <div class="card" style="font-size:12px;color:var(--ink2);line-height:1.5">💡 <b>İpucu:</b> Süreler sıkı! Kurallara uyarak yetişmek zor: kırmızıda geçmek, ters yön ya da kaldırım zaman kazandırır. Ama 🚓 polis yakındaysa ya da 📸 EDS kamerası olan kavşaktaysan ceza yersin. Üst üste zamanında teslim et, 🔥 seri kazancını artırır.</div>`;
      }
    } else if (tab === 'earn') {
      const r = Profile.rating();
      const hist = (p.history || []).slice(0, 10).map(x => `<div class="hist"><span>${x.icon} ${x.food}</span><span><span class="stars">${'★'.repeat(x.stars)}${'☆'.repeat(5 - x.stars)}</span> <b>${x.cancelled ? 'İptal' : fmtMoney(x.pay)}</b></span></div>`).join('') || '<div style="color:var(--ink2);font-size:13px">Henüz teslimat yok.</div>';
      h = `<div class="card" style="text-align:center"><div style="font-size:12px;color:var(--ink2)">Toplam kazanç</div><div style="font-size:32px;font-weight:900;color:var(--good)">${fmtMoney(p.money)}</div>
           <div class="stars" style="font-size:20px">${r ? '★'.repeat(Math.round(r)) + '☆'.repeat(5 - Math.round(r)) : '☆☆☆☆☆'}</div><div style="font-size:12px;color:var(--ink2)">${r ? r.toFixed(2) + ' ortalama puan' : 'Henüz puan yok'}</div></div>
           <div class="card"><div class="stat-row"><span>Teslimat</span><b>${p.deliveries}</b></div><div class="stat-row"><span>Gidilen yol</span><b>${fmtDist(p.distance || 0)}</b></div><div class="stat-row"><span>En yüksek kazanç</span><b>${fmtMoney(p.best || 0)}</b></div></div>
           <div class="card"><div style="font-weight:800;margin-bottom:4px">Son teslimatlar</div>${hist}</div>`;
    } else {
      h = `<div class="card ph-set">${settingsHTML(false)}</div><button class="bigbtn gray" data-act="pause">Oyun menüsü</button>`;
    }
    body.innerHTML = h;
    if (tab === 'settings') bindSettings(body);
  }
  function tickPhone() {
    const st = Orders.state;
    if (st.offer) { const e = $('offCd'); if (e) e.style.width = (st.offer.offerT / 18 * 100) + '%'; }
    const a = st.active;
    if (a) {
      const t = $('actTime'); if (t) t.textContent = fmtTime(a.timeLeft);
      const d = $('actDist'); if (d) d.textContent = fmtDist(a.dist || 0);
      const tp = $('actTemp'); if (tp) tp.textContent = tempDeg(a);
      const it = $('actInt'); if (it) it.textContent = '%' + Math.round(a.integrity);
    }
    const clk = $('phClock');
    const m = Math.floor(performance.now() / 1000) % (24 * 60);
    clk.textContent = String(12 + Math.floor(m / 60) % 12).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  // ---------- sonuç ----------
  function showResult(r) {
    const el = $('result');
    const stars = '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
    el.innerHTML = `<div class="dlg paper">
      <div style="font-size:13px;color:var(--ink2);letter-spacing:2px">TESLİM EDİLDİ ${r.food.icon}</div>
      <div class="big-stars">${stars}</div>
      <div class="rev">“${r.review}” — ${r.name}</div>
      <div class="earn">+${fmtMoney(r.total)}</div>
      <div class="brk">
        <div><span>Teslimat ücreti</span><b>${fmtMoney(r.base)}</b></div>
        <div><span>Bahşiş</span><b>${fmtMoney(r.tip)}</b></div>
        <div><span>Süre</span><b>${r.late ? '⏰ ' + Math.ceil(-r.timeLeft) + ' sn geç' : '✅ ' + Math.floor(r.timeLeft) + ' sn erken'}</b></div>
        <div><span>Sıcaklık</span><b>%${Math.round(r.temp)}</b></div>
        <div><span>Paket durumu</span><b>%${Math.round(r.integrity)}</b></div>
        ${r.incidents ? `<div><span>Olaylar (kaza/yaya)</span><b style="color:var(--bad)">${Math.ceil(r.incidents)}</b></div>` : ''}
        ${r.close ? `<div><span>⏱ Kıl payı yetiştirdin!</span><b style="color:var(--good)">+${fmtMoney(r.close)}</b></div>` : ''}
        ${r.streakMul > 1 ? `<div><span>🔥 ${r.streak} seri teslimat</span><b style="color:var(--good)">×${r.streakMul.toFixed(1)}</b></div>` : ''}
        ${Rules.state.sessionFines ? `<div><span>🚓 Bu mesaideki cezalar</span><b style="color:var(--bad)">−${fmtMoney(Rules.state.sessionFines)}</b></div>` : ''}
      </div>
      <button class="btn" id="resOk" style="width:100%">Devam (Enter)</button></div>`;
    el.classList.remove('hidden');
    const close = () => el.classList.add('hidden');
    $('resOk').onclick = close;
    clearTimeout(showResult.t);
    showResult.t = setTimeout(close, 7000);
  }
  function resultOpen() { return !$('result').classList.contains('hidden'); }
  function closeResult() { $('result').classList.add('hidden'); }

  // ---------- duraklatma ----------
  function showPause(open) {
    const el = $('pause');
    if (!open) { el.classList.add('hidden'); return; }
    el.innerHTML = `<div class="dlg paper"><h2>⏸ Duraklatıldı</h2>${settingsHTML(true)}
      <div class="btns"><button class="btn" id="pResume">Devam Et</button><button class="btn ghost" id="pRespawn">Yola geri dön (R)</button><button class="btn ghost" id="pMenu">Ana menü / Profil</button></div></div>`;
    el.classList.remove('hidden');
    bindSettings(el);
    $('pResume').onclick = () => handlers.onPause && handlers.onPause();
    $('pRespawn').onclick = () => { handlers.onRespawn && handlers.onRespawn(); handlers.onPause && handlers.onPause(); };
    $('pMenu').onclick = () => { Profile.save(); location.reload(); };
  }

  // ---------- mini harita ----------
  function bakeMinimap() {
    const W = Math.ceil((CFG.seaX + 260 + mmOX) * mmScale), H = Math.ceil(mmOZ * 2 * mmScale);
    mmBase = document.createElement('canvas'); mmBase.width = W; mmBase.height = H;
    const g = mmBase.getContext('2d');
    const s = mmScale;
    const X = x => (x + mmOX) * s, Z = z => (z + mmOZ) * s;
    g.fillStyle = '#93a9a6'; g.fillRect(0, 0, W, H);
    for (const b of City.blocks) {
      g.fillStyle = b.type === 'park' || b.type === 'mosque' ? '#a9c993' : b.type === 'tower' ? '#d6c9a8' : b.playable ? '#efe8d6' : '#e2dbc7';
      g.fillRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * s, (b.z1 - b.z0) * s);
      if (b.type === 'mosque') { g.fillStyle = '#f7f1e2'; g.beginPath(); g.arc(X((b.x0 + b.x1) / 2), Z((b.z0 + b.z1) / 2), 8, 0, 7); g.fill(); }
      if (b.type === 'tower') { g.fillStyle = '#e9b06a'; g.beginPath(); g.arc(X((b.x0 + b.x1) / 2), Z((b.z0 + b.z1) / 2), 5, 0, 7); g.fill(); }
    }
    // binalar (aradaki boşluklar = ara sokaklar)
    g.fillStyle = '#cdbfa1';
    for (const c of City.colliders) if (c.type === 'building' && c.x1 - c.x0 > 2.5) g.fillRect(X(c.x0), Z(c.z0), (c.x1 - c.x0) * s, (c.z1 - c.z0) * s);
    g.fillStyle = '#e3cf9f';
    for (const p of City.plazas) g.fillRect(X(p.x0), Z(p.z0), (p.x1 - p.x0) * s, (p.z1 - p.z0) * s);
    const shore = LAYOUT.X(CFG.N) + LAYOUT.hwX(CFG.N);
    g.fillStyle = '#dccfae'; g.fillRect(X(shore), 0, (CFG.seaX - shore) * s, H);
    g.fillStyle = '#8fcfc6'; g.fillRect(X(CFG.seaX), 0, W, H);
    g.fillStyle = '#c5e3ee';
    for (const z of City.zones) g.fillRect(X(z.x0), Z(z.z0), (z.x1 - z.x0) * s, (z.z1 - z.z0) * s);
    mmCtx = $('minimap').getContext('2d');
  }

  function routePoints(from, to) {
    const L = LAYOUT;
    const ai = L.nearestI(from.x), aj = L.nearestJ(from.z), bi = L.nearestI(to.x), bj = L.nearestJ(to.z);
    // oyuncu hangi yolda? yataysa önce x boyunca
    const onH = Math.abs(from.z - L.Z(aj)) < Math.abs(from.x - L.X(ai));
    const pts = [[from.x, from.z]];
    if (onH) { pts.push([L.X(bi), L.Z(aj)]); pts.push([L.X(bi), L.Z(bj)]); }
    else { pts.push([L.X(ai), L.Z(bj)]); pts.push([L.X(bi), L.Z(bj)]); }
    pts.push([to.x, to.z]);
    // hedefe en yakın yol noktası
    return pts;
  }

  function drawMinimap(player, target) {
    if (!mmCtx) return;
    const g = mmCtx, S = 210, c = S / 2, s = mmScale;
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(c, c, c, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#e8e2d2'; g.fillRect(0, 0, S, S);
    const hx = Math.sin(player.heading), hz = Math.cos(player.heading);
    const ang = -Math.PI / 2 - Math.atan2(hz, hx);
    g.translate(c, c); g.rotate(ang);
    g.drawImage(mmBase, -(player.x + mmOX) * s, -(player.z + mmOZ) * s);
    const M = (x, z) => [(x - player.x) * s, (z - player.z) * s];
    // restoranlar
    const a = Orders.state.active;
    for (const r of City.restaurants) {
      const [x, y] = M(r.x, r.z);
      if (x * x + y * y > 140 * 140) continue;
      g.fillStyle = a && a.restaurant === r ? '#2f4547' : '#e98c4c';
      g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill();
    }
    if (target) {
      const rp = routePoints(player, target);
      g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--co') || '#fa0050';
      g.lineWidth = 5; g.lineJoin = 'round'; g.globalAlpha = 0.9;
      g.beginPath();
      rp.forEach((p, i) => { const [x, y] = M(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.stroke(); g.globalAlpha = 1;
      let [tx, ty] = M(target.x, target.z);
      const d = Math.hypot(tx, ty);
      if (d > c - 12) { tx = tx / d * (c - 12); ty = ty / d * (c - 12); }
      g.fillStyle = '#2f4547'; g.beginPath(); g.arc(tx, ty, 8, 0, 7); g.fill();
      g.fillStyle = a && a.phase === 'deliver' ? '#7cbf84' : '#e98c4c'; g.beginPath(); g.arc(tx, ty, 6, 0, 7); g.fill();
    }
    // kuzey işareti
    g.fillStyle = '#c95a48'; g.font = 'bold 13px Trebuchet MS, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(0, -(c - 10)); g.rotate(-ang); g.fillText('K', 0, 0); g.restore();
    g.restore();
    // oyuncu oku
    g.fillStyle = '#fffaf0'; g.strokeStyle = '#2f4547'; g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(c, c - 9); g.lineTo(c + 7, c + 7); g.lineTo(c, c + 3); g.lineTo(c - 7, c + 7); g.closePath(); g.fill(); g.stroke();
  }

  return {
    showMenu, startHud, updateHud, toast, flash, camFlash, togglePhone, renderPhone, showResult, resultOpen, closeResult,
    showPause, drawMinimap, routePoints, setTheme,
    get phoneOpen() { return phoneOpen; },
  };
})();
