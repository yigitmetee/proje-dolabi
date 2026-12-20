// PAKETAT - trafik kuralları, ihlaller, polis ve EDS kameraları
// Süreler sıkı: kural çiğnemek zaman kazandırır ama polis ya da kamera yakalarsa ceza yazılır.
'use strict';

const Rules = (() => {
  const L = LAYOUT, N = CFG.N;
  const st = {
    wrongT: 0, sideT: 0, inNode: null, cool: 0, camFlash: 0,
    sessionFines: 0, violations: 0, heat: 0,   // heat: polisin dikkati (0..1), hızlı tekrar eden ihlalde artar
  };
  const FINES = { red: 180, wrong: 120, side: 90, ped: 250 };
  const NAMES = { red: 'Kırmızı ışık', wrong: 'Ters yön', side: 'Kaldırımdan gitmek', ped: 'Yayaya çarpmak' };
  const cams = [];   // EDS: kırmızı ışık kameraları
  let cb = {};

  function init(scene) {
    // EDS kameraları: rastgele kavşaklarda, direğin üstünde kutu
    const rng = makeRng(4242);
    const used = new Set();
    while (cams.length < 9) {
      const i = 1 + Math.floor(rng() * (N - 1)), j = 1 + Math.floor(rng() * (N - 1));
      const key = i + ',' + j;
      if (used.has(key)) continue;
      used.add(key);
      cams.push({ i, j, x: L.X(i), z: L.Z(j) });
    }
    const gb = new GeoBuilder();
    const pole = hexRgb('#6c7774'), body = hexRgb('#e9e4d6'), lens = hexRgb('#2f3d40'), stripe = hexRgb('#d98a3a');
    for (const c of cams) {
      const px = c.x + L.hwX(c.i) + 1.4, pz = c.z + L.hwZ(c.j) + 1.4;
      gb.box(px - 0.12, 0.18, pz - 0.12, px + 0.12, 5.6, pz + 0.12, pole);
      gb.box(px - 2.4, 5.4, pz - 0.1, px + 0.1, 5.6, pz + 0.1, pole);
      gb.box(px - 2.9, 4.9, pz - 0.35, px - 1.9, 5.45, pz + 0.35, body);
      gb.box(px - 2.95, 4.98, pz - 0.18, px - 2.88, 5.3, pz + 0.18, lens);
      gb.box(px - 2.9, 4.85, pz - 0.36, px - 1.9, 4.92, pz + 0.36, stripe);
      // uyarı tabelası
      gb.box(px - 0.5, 2.4, pz + 0.13, px + 0.5, 3.3, pz + 0.18, stripe);
      gb.box(px - 0.42, 2.48, pz + 0.18, px + 0.42, 3.22, pz + 0.2, body);
      gb.box(px - 0.18, 2.7, pz + 0.2, px + 0.18, 3.0, pz + 0.22, lens);
      c.px = px; c.pz = pz;
    }
    scene.add(new THREE.Mesh(gb.build(), City.staticMat));
  }
  function setCallbacks(c) { cb = c; }

  function nodeAt(x, z) {
    const i = L.nearestI(x), j = L.nearestJ(z);
    if (Math.abs(x - L.X(i)) < L.hwX(i) && Math.abs(z - L.Z(j)) < L.hwZ(j)) return [i, j];
    return null;
  }

  function nearestPolice(x, z) {
    let best = null, bd = 1e9;
    for (const c of Traffic.police) {
      const d = Math.hypot(c.x - x, c.z - z);
      if (d < bd) { bd = d; best = c; }
    }
    return best ? { car: best, d: bd } : null;
  }

  // yakalanırsa ceza; yakalanmazsa sadece kayda geçer
  function violate(kind, p) {
    st.violations++;
    st.heat = Math.min(1, st.heat + 0.25);
    let by = null;
    if (kind === 'red') {
      const n = st.inNode;
      if (n && cams.some(c => c.i === n[0] && c.j === n[1])) { by = 'eds'; st.camFlash = 1; }
    }
    if (!by) {
      const pol = nearestPolice(p.x, p.z);
      const range = 38 + st.heat * 22;
      if (pol && pol.d < range) { by = 'police'; pol.car.siren = 6; }
    }
    if (by && st.cool <= 0) {
      const amt = Math.round(FINES[kind] * (1 + st.heat * 0.5));
      st.sessionFines += amt;
      Profile.data.money = Math.max(0, Profile.data.money - amt);
      Profile.save();
      st.cool = 4;
      cb.onFine && cb.onFine(kind, NAMES[kind], amt, by);
    } else if (!by) {
      cb.onRisk && cb.onRisk(kind, NAMES[kind]);
    }
  }

  function update(dt, p) {
    st.cool -= dt;
    st.heat = Math.max(0, st.heat - dt * 0.02);
    st.camFlash = Math.max(0, st.camFlash - dt * 3);
    const sp = Math.abs(p.speed);
    if (p.crashT > 0 || !p.onGround) return;
    const fx = Math.sin(p.heading) * Math.sign(p.speed || 1), fz = Math.cos(p.heading) * Math.sign(p.speed || 1);
    const alongX = Math.abs(fx) > Math.abs(fz);

    // kırmızı ışık: kavşağa girerken kendi yönünün ışığı kırmızıysa
    const n = p.y < 0.3 ? nodeAt(p.x, p.z) : null;
    if (n && (!st.inNode || st.inNode[0] !== n[0] || st.inNode[1] !== n[1])) {
      st.inNode = n;
      if (sp > 4 && Traffic.lightState(n[0], n[1], alongX ? 0 : 1) === 'r') violate('red', p);
    } else if (!n) st.inNode = null;

    // ters yön: yolun yanlış tarafında, akışın tersine (kavşak dışında)
    let wrong = false;
    if (!n && p.y < 0.12 && sp > 5) {
      const i = L.nearestI(p.x), j = L.nearestJ(p.z);
      const offX = p.x - L.X(i), offZ = p.z - L.Z(j);
      if (!alongX && Math.abs(offX) < L.hwX(i)) {
        // +z giden araç x < merkez tarafında olmalı
        wrong = (fz > 0 && offX > 0.8) || (fz < 0 && offX < -0.8);
      } else if (alongX && Math.abs(offZ) < L.hwZ(j)) {
        // +x giden araç z > merkez tarafında olmalı
        wrong = (fx > 0 && offZ < -0.8) || (fx < 0 && offZ > 0.8);
      }
    }
    st.wrongT = wrong ? st.wrongT + dt : 0;
    if (st.wrongT > 1.5) { st.wrongT = -6; violate('wrong', p); }

    // kaldırımdan gitmek
    st.sideT = p.onSidewalk && sp > 4 ? st.sideT + dt : Math.max(0, st.sideT - dt * 2);
    if (st.sideT > 2) { st.sideT = -6; violate('side', p); }
  }

  return {
    init, update, setCallbacks, violate, cams,
    get state() { return st; }, FINES, NAMES,
  };
})();
