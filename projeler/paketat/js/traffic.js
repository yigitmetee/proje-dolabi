// PAKETAT - trafik, ışıklar ve yayalar
'use strict';

const Traffic = (() => {
  const { N, curb } = CFG;
  const L = LAYOUT, X = L.X, Z = L.Z;
  const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const RIGHT = d => [-DIRS[d][1], DIRS[d][0]];
  // d yönünde giden araç için: kavşak koordinatı, karşı yolun / kendi yolunun yarı genişliği, şeritler
  const nodeC = (d, n) => d % 2 === 0 ? X(n) : Z(n);
  const hwCross = (d, n) => d % 2 === 0 ? L.hwX(n) : L.hwZ(n);
  const hwOwn = (d, r) => d % 2 === 0 ? L.hwZ(r) : L.hwX(r);
  const lanesOf = (d, r) => d % 2 === 0 ? L.lanesH(r) : L.lanesV(r);
  const sideOf = d => d % 2 === 0 ? RIGHT(d)[1] : RIGHT(d)[0];
  const axOf = d => d % 2 === 0 ? 'h' : 'v';

  const cars = [];
  const parkedCars = [];
  const peds = [];
  let activeCars = 0, activePeds = 0;
  let meshes = {}, bulbMesh, bulbList = [];
  let time = 0;
  let onHonk = null;

  // ---------- trafik ışıkları ----------
  const CYCLE = 24;
  const phaseT = (i, j) => (time + ((i * 7 + j * 13) % CYCLE)) % CYCLE;
  function lightState(i, j, axis) {
    const t = phaseT(i, j);
    if (axis === 0) return t < 10 ? 'g' : t < 12 ? 'y' : 'r';
    return t >= 12 && t < 22 ? 'g' : t >= 22 ? 'y' : 'r';
  }
  function pedCanCross(i, j, axis) {
    const t = phaseT(i, j);
    return axis === 1 ? t < 3.5 : (t >= 12 && t < 15.5);
  }

  // ---------- araç geometrileri ----------
  // Arabalar hazır modellerden (assets/models), otobüs ve dolmuş burada detaylı olarak üretilir.
  const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _V = new THREE.Vector3(), _S = new THREE.Vector3();
  function rbox(gb, w, h, d, x, y, z, col, r = 0.08, tint = 0, rx = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 1,Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
    _Q.setFromEuler(_E.set(rx, 0, 0));
    _M.compose(_V.set(x, y, z), _Q, _S.set(1, 1, 1));
    gb.tint = tint; gb.geom(g, _M, col); gb.tint = 0;
    g.dispose();
  }
  function wheel(gb, x, y, z, r, w) {
    const tire = new THREE.CylinderGeometry(r, r, w, 16); tire.rotateZ(Math.PI / 2);
    const hub = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10); hub.rotateZ(Math.PI / 2);
    const cap = new THREE.CylinderGeometry(r * 0.18, r * 0.18, w + 0.04, 8); cap.rotateZ(Math.PI / 2);
    _M.makeTranslation(x, y, z);
    gb.geom(tire, _M, hexRgb('#454b4d')); gb.geom(hub, _M, hexRgb('#b9bdc2')); gb.geom(cap, _M, hexRgb('#55595e'));
  }
  function busGeo() {
    const gb = new GeoBuilder();
    const W = [1, 1, 1], glass = hexRgb('#7d9aa2'), dark = hexRgb('#4c5355'), white = hexRgb('#f2f2ee');
    const L = 11.2, H = 3.1, w = 2.55;
    rbox(gb, w, 1.05, L, 0, 0.9, 0, W, 0.14, 1);                   // alt gövde (boya)
    rbox(gb, w - 0.04, 1.3, L - 0.3, 0, 2.05, -0.05, glass, 0.1);  // cam bandı
    rbox(gb, w, 0.5, L, 0, 2.9, 0, white, 0.2);                    // tavan
    rbox(gb, 1.6, 0.35, 3.2, 0, 3.3, -1.5, hexRgb('#d8d8d4'), 0.12); // klima
    gb.tint = 1;
    for (let z = -4.6; z <= 4.4; z += 1.5) {                       // pencere dikmeleri
      gb.box(-w / 2 - 0.01, 1.4, z - 0.06, w / 2 + 0.01, 2.7, z + 0.06, W);
    }
    gb.tint = 0;
    rbox(gb, w - 0.15, 2.0, 0.1, 0, 1.75, L / 2 - 0.02, glass, 0.08); // ön cam
    rbox(gb, 1.7, 0.28, 0.06, 0, 2.95, L / 2 + 0.02, hexRgb('#ff9a1f'), 0.03); // hat tabelası
    rbox(gb, w - 0.1, 0.32, 0.22, 0, 0.42, L / 2 - 0.05, dark, 0.08);   // tamponlar
    rbox(gb, w - 0.1, 0.32, 0.22, 0, 0.42, -L / 2 + 0.05, dark, 0.08);
    for (const s of [-1, 1]) {
      rbox(gb, 0.42, 0.18, 0.06, s * 0.85, 0.75, L / 2 + 0.01, hexRgb('#fff4cf'), 0.04);
      rbox(gb, 0.3, 0.42, 0.06, s * 1.0, 0.95, -L / 2 - 0.01, hexRgb('#c3110f'), 0.04);
      rbox(gb, 0.06, 0.2, 0.25, s * 1.33, 2.2, L / 2 - 0.25, dark, 0.02); // aynalar
    }
    // kapılar (sağ taraf, -x)
    for (const z of [3.6, -0.6]) rbox(gb, 0.06, 2.3, 1.2, -w / 2 - 0.01, 1.55, z, hexRgb('#7d9aa2'), 0.03);
    for (const [z, r] of [[3.75, 0.5], [-3.35, 0.5]]) {
      rbox(gb, w + 0.04, 0.75, 1.3, 0, 0.62, z, dark, 0.3);       // çamurluk boşluğu
      wheel(gb, -1.1, r, z, r, 0.32); wheel(gb, 1.1, r, z, r, 0.32);
    }
    return gb.build();
  }
  function dolmusGeo() {
    const gb = new GeoBuilder();
    const W = [1, 1, 1], glass = hexRgb('#7d9aa2'), dark = hexRgb('#4c5355');
    rbox(gb, 2.0, 1.0, 5.6, 0, 0.85, 0, W, 0.16, 1);                 // gövde alt
    rbox(gb, 1.96, 1.1, 4.3, 0, 1.85, -0.6, W, 0.22, 1);             // kabin
    rbox(gb, 1.98, 0.62, 3.9, 0, 1.92, -0.75, glass, 0.12);          // yan camlar
    rbox(gb, 1.86, 0.75, 0.12, 0, 1.78, 1.62, glass, 0.06, 0, -0.5); // eğik ön cam
    rbox(gb, 1.9, 0.5, 1.2, 0, 1.18, 2.2, W, 0.2, 1);                // kaput
    rbox(gb, 1.2, 0.3, 0.08, 0, 0.95, 2.81, dark, 0.04);             // ızgara
    rbox(gb, 1.96, 0.25, 0.2, 0, 0.45, 2.78, dark, 0.08);
    rbox(gb, 1.96, 0.25, 0.2, 0, 0.45, -2.78, dark, 0.08);
    rbox(gb, 0.9, 0.14, 0.35, 0, 2.45, 0.6, hexRgb('#2b2b2b'), 0.05); // tepe lambası
    for (const s of [-1, 1]) {
      rbox(gb, 0.34, 0.16, 0.06, s * 0.72, 1.02, 2.8, hexRgb('#fff4cf'), 0.04);
      rbox(gb, 0.16, 0.4, 0.06, s * 0.9, 1.05, -2.81, hexRgb('#c3110f'), 0.03);
      rbox(gb, 0.06, 0.18, 0.2, s * 1.07, 1.75, 1.75, dark, 0.02);
    }
    rbox(gb, 0.05, 1.6, 1.0, -1.0, 1.45, -0.1, hexRgb('#c9c9c9'), 0.02); // sürgülü kapı çizgisi
    for (const z of [1.85, -1.85]) { rbox(gb, 2.04, 0.6, 0.95, 0, 0.55, z, dark, 0.25); wheel(gb, -0.88, 0.36, z, 0.36, 0.24); wheel(gb, 0.88, 0.36, z, 0.36, 0.24); }
    return gb.build();
  }

  const TYPES = {};
  function setupTypes() {
    const A = window.ASSETS && window.ASSETS.cars || {};
    const add = (k, geo, len, wid, max, colors) => { TYPES[k] = { geo, len, wid, max, colors }; };
    if (A.sedan1) add('sedan1', A.sedan1.geo, A.sedan1.len, A.sedan1.wid, [9, 13], 'car');
    if (A.sedan2) add('sedan2', A.sedan2.geo, A.sedan2.len, A.sedan2.wid, [9, 12.5], 'car');
    if (A.suv) add('suv', A.suv.geo, A.suv.len, A.suv.wid, [9, 13], 'car');
    if (A.taxi) add('taxi', A.taxi.geo, A.taxi.len, A.taxi.wid, [11, 14.5], 'taxi');
    add('bus', busGeo(), 11.2, 2.55, [8, 10.5], 'bus');
    add('dolmus', dolmusGeo(), 5.7, 2.0, [10, 14], 'dolmus');
  }
  // uzak mesafe için çok hafif vekil model (~50 üçgen)
  function proxyGeo(t) {
    const T = TYPES[t];
    T.geo.computeBoundingBox();
    const b = T.geo.boundingBox, h = b.max.y, hw = (b.max.x - b.min.x) / 2, hl = (b.max.z - b.min.z) / 2;
    const gb = new GeoBuilder();
    const body = t === 'taxi' ? hexRgb('#d9a800') : [1, 1, 1], tint = t === 'taxi' ? 0 : 1;
    const big = t === 'bus';
    gb.box(-hw * 0.9, 0, -hl * 0.8, hw * 0.9, h * 0.28, hl * 0.8, hexRgb('#4c5355'));
    gb.tint = tint; gb.box(-hw, h * 0.2, -hl, hw, big ? h * 0.45 : h * 0.6, hl, body); gb.tint = 0;
    gb.box(-hw * 0.95, big ? h * 0.45 : h * 0.6, big ? -hl * 0.98 : -hl * 0.55, hw * 0.95, h * 0.92, big ? hl * 0.98 : hl * 0.35, hexRgb('#7d9aa2'));
    gb.tint = tint; gb.box(-hw * 0.95, h * 0.92, big ? -hl : -hl * 0.5, hw * 0.95, h, big ? hl : hl * 0.3, body); gb.tint = 0;
    return gb.build();
  }
  const LOD_DIST = 65;

  function typeForSlot(k) {
    const r = (k * 2654435761 >>> 0) % 100;
    const want = r < 7 ? 'bus' : r < 17 ? 'dolmus' : r < 42 ? 'taxi' : r < 63 ? 'sedan1' : r < 82 ? 'suv' : 'sedan2';
    return TYPES[want] ? want : TYPES.sedan1 ? 'sedan1' : 'dolmus';
  }
  const CAR_COLORS = ['#f1efe8', '#e4e2da', '#c9ccc6', '#9fa8a6', '#6c7779', '#6f8aa6', '#c0705f', '#86a08a', '#ded3bb', '#8aa3b0', '#f6f3ea', '#d8b56c'];
  const BUS_COLORS = ['#5fa47f', '#6b8fbf', '#ece9e0', '#d67a62'];

  // ---------- araç yönetimi ----------
  const lineFor = (d, roadIdx, laneOff) => {
    const rv = RIGHT(d);
    return d % 2 === 0 ? Z(roadIdx) + rv[1] * laneOff : X(roadIdx) + rv[0] * laneOff;
  };
  function setDirLine(c, d, roadIdx, laneOff) {
    c.dir = d; c.road = roadIdx; c.laneOff = laneOff;
    c.line = c.lineT = lineFor(d, roadIdx, laneOff);
  }
  function nodeAhead(c) { // ilerideki kavşak (i,j) ve merkeze uzaklık
    const d = c.dir, sg = d < 2 ? 1 : -1;
    const dn = (nodeC(d, c.ni) - c.p) * sg;
    const node = d % 2 === 0 ? [c.ni, c.road] : [c.road, c.ni];
    return { node, dn };
  }
  function validDir(i, j, nd) {
    if (nd === 0) return i < N && L.segOpen('h', j, i);
    if (nd === 2) return i > 0 && L.segOpen('h', j, i - 1);
    if (nd === 1) return j < N && L.segOpen('v', i, j);
    return j > 0 && L.segOpen('v', i, j - 1);
  }
  function chooseNext(c) {
    const { node } = nodeAhead(c);
    const [i, j] = node;
    const opts = [];
    const st = c.dir, rt = (c.dir + 1) % 4, lt = (c.dir + 3) % 4;
    if (validDir(i, j, st)) opts.push([st, 5]);
    if (validDir(i, j, rt)) opts.push([rt, 2.5]);
    if (validDir(i, j, lt)) opts.push([lt, c.type === 'bus' ? 1 : 2]);
    if (!opts.length) return (c.dir + 2) % 4;
    let tot = opts.reduce((s, o) => s + o[1], 0), r = Math.random() * tot;
    for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
    return opts[0][0];
  }
  function syncPos(c) {
    if (c.dir % 2 === 0) { c.x = c.p; c.z = c.line; } else { c.x = c.line; c.z = c.p; }
    const f = DIRS[c.dir];
    let hx = f[0], hz = f[1];
    if (c.latV && c.speed > 1) { const k = c.latV / c.speed; if (c.dir % 2 === 0) hz += k; else hx += k; }
    c.heading = Math.atan2(hx, hz);
  }

  // kapalı şeritler (yol çalışması / çift sıra park) ve kasisler: yol+yön+tarafa göre gruplanır
  const closureMap = new Map(), bumpMap = new Map();
  function indexObstacles() {
    for (const cl of City.closures) {
      const k = cl.ax + ':' + cl.r + ':' + cl.side;
      if (!closureMap.has(k)) closureMap.set(k, []);
      closureMap.get(k).push(cl);
    }
    for (const b of City.bumps) {
      const k = b.ax + ':' + b.r;
      if (!bumpMap.has(k)) bumpMap.set(k, []);
      bumpMap.get(k).push(b);
    }
  }
  // c'nin önündeki (laneOff şeridindeki) en yakın kapanmaya mesafe; yoksa Infinity
  function closureAhead(c, laneOff) {
    const arr = closureMap.get(axOf(c.dir) + ':' + c.road + ':' + sideOf(c.dir));
    if (!arr) return Infinity;
    const sg = c.dir < 2 ? 1 : -1;
    let best = Infinity;
    for (const cl of arr) {
      if (cl.lane !== laneOff) continue;
      const entry = sg > 0 ? cl.a0 - c.p : c.p - cl.a1;
      const exit = sg > 0 ? cl.a1 - c.p : c.p - cl.a0;
      if (exit < -c.len / 2) continue;           // geçildi
      best = Math.min(best, entry);
    }
    return best;
  }
  function bumpAhead(c) {
    const arr = bumpMap.get(axOf(c.dir) + ':' + c.road);
    if (!arr) return Infinity;
    const sg = c.dir < 2 ? 1 : -1;
    let best = Infinity;
    for (const b of arr) {
      const d = sg > 0 ? b.a0 - c.p : c.p - b.a1;
      if (d > -c.len / 2 - 0.7) best = Math.min(best, d);
    }
    return best;
  }
  // hedef şerit boş mu? (aynı yol ve yöndeki araçlar)
  function laneFree(c, laneOff, nC) {
    if (closureAhead(c, laneOff) < 12) return false;
    for (let o = 0; o < nC; o++) {
      const b = cars[o];
      if (b === c || b.mode !== 'road' || b.dir !== c.dir || b.road !== c.road) continue;
      if (b.laneOff !== laneOff && b.lineT !== lineFor(c.dir, c.road, laneOff)) continue;
      if (Math.abs(b.p - c.p) < (b.len + c.len) / 2 + 4) return false;
    }
    return true;
  }
  function changeLane(c, laneOff) {
    c.laneOff = laneOff;
    c.lineT = lineFor(c.dir, c.road, laneOff);
    c.lcCool = 3;
  }

  function spawnCar(c) {
    for (let a = 0; a < 60; a++) {
      const d = Math.floor(Math.random() * 4);
      const roadIdx = Math.floor(Math.random() * (N + 1));
      const seg = Math.floor(Math.random() * N);
      if (!L.segOpen(axOf(d), roadIdx, seg)) continue;
      const lanes = lanesOf(d, roadIdx);
      const laneOff = c.type === 'bus' ? lanes[lanes.length - 1] : lanes[Math.floor(Math.random() * lanes.length)];
      setDirLine(c, d, roadIdx, laneOff);
      const a0 = nodeC(d, seg) + hwCross(d, seg) + 8, a1 = nodeC(d, seg + 1) - hwCross(d, seg + 1) - 8;
      if (a1 <= a0) continue;
      c.p = a0 + Math.random() * (a1 - a0);
      c.ni = d < 2 ? seg + 1 : seg;
      syncPos(c);
      if (closureAhead(c, laneOff) < 6) continue;
      let ok = true;
      for (const o of cars) {
        if (o === c || !o.placed) continue;
        if (Math.abs(o.x - c.x) < 3 && Math.abs(o.z - c.z) < 3) { ok = false; break; }
        if (Math.hypot(o.x - c.x, o.z - c.z) < (o.len + c.len) / 2 + 3) { ok = false; break; }
      }
      if (ok) break;
    }
    c.mode = 'road'; c.speed = 0; c.next = chooseNext(c);
    c.stuck = 0; c.ghost = 0; c.honkT = 0; c.placed = true;
    c.latV = 0; c.lcCool = 2; c.lcT = 4 + Math.random() * 14; c.blockT = 0; c.stopT = 0; c.stopCool = 10 + Math.random() * 20;
  }

  function startTurn(c) {
    const { node } = nodeAhead(c);
    const [i, j] = node;
    const nd = c.next;
    const turnR = nd === (c.dir + 1) % 4, turnL = nd === (c.dir + 3) % 4;
    const nroad = nd % 2 === 0 ? j : i;
    const lanes = lanesOf(nd, nroad), oldLanes = lanesOf(c.dir, c.road);
    const outer = lanes[lanes.length - 1], inner = lanes[0];
    const laneOff = c.type === 'bus' ? outer : turnR ? outer : turnL ? inner : lanes[Math.min(oldLanes.indexOf(c.laneOff), lanes.length - 1)] ?? outer;
    const nx = X(i), nz = Z(j);
    const p0 = [c.x, c.z];
    const oldDir = c.dir, oldLine = c.line;
    setDirLine(c, nd, nroad, laneOff);
    const sg = nd < 2 ? 1 : -1;
    const exitP = (nd % 2 === 0 ? nx : nz) + sg * (hwCross(nd, nd % 2 === 0 ? i : j) + 0.6);
    const p2 = nd % 2 === 0 ? [exitP, c.line] : [c.line, exitP];
    let p1;
    if (nd === oldDir || nd === (oldDir + 2) % 4) p1 = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2];
    else p1 = oldDir % 2 === 0 ? [c.line, oldLine] : [oldLine, c.line];
    if (nd === (oldDir + 2) % 4) { const f = DIRS[oldDir]; p1 = [p1[0] + f[0] * 6, p1[1] + f[1] * 6]; } // U dönüşü
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    c.bez = { p0, p1, p2, t: 0, len: Math.max(1, len * 0.92) };
    c.p = exitP;
    c.ni = nd % 2 === 0 ? i + sg : j + sg;
    c.mode = 'turn';
    c.latV = 0;
  }

  function init(scene, honkCb) {
    onHonk = honkCb;
    setupTypes();
    indexObstacles();
    const counts = {};
    for (let k = 0; k < MAX_CARS; k++) { const t = typeForSlot(k); counts[t] = (counts[t] || 0) + 1; }
    // park etmiş araçlar (sabit; uzaklığa göre detaylı/sade çizilir)
    const parkTypes = ['sedan1', 'sedan2', 'suv', 'taxi', 'sedan1', 'sedan2', 'dolmus'].filter(t => TYPES[t]);
    const _pq = new THREE.Quaternion(), _pe = new THREE.Euler();
    for (const p of City.parked) {
      const type = p.dbl && Math.random() < 0.3 && TYPES.dolmus ? 'dolmus' : pick(parkTypes);
      _pq.setFromEuler(_pe.set(0, p.h, p.roll, 'YXZ'));
      const hex = type === 'taxi' ? '#ffffff' : type === 'dolmus' ? '#ecc85a' : pick(CAR_COLORS);
      parkedCars.push({ type, x: p.x, z: p.z, len: TYPES[type].len, color: new THREE.Color(hex), m: new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), _pq.clone(), new THREE.Vector3(1, 1, 1)) });
      counts[type] = (counts[type] || 0) + 1;
    }
    const mat = makeTintMaterial(THREE.MeshLambertMaterial);
    for (const t of Object.keys(counts)) {
      const m = new THREE.InstancedMesh(TYPES[t].geo, mat, counts[t]);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.castShadow = true;
      m.count = 0;
      m.setColorAt(0, new THREE.Color(1, 1, 1));
      meshes[t] = m; scene.add(m);
      const f = new THREE.InstancedMesh(proxyGeo(t), mat, counts[t]);
      f.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      f.frustumCulled = false; f.count = 0;
      f.setColorAt(0, new THREE.Color(1, 1, 1));
      meshes[t + '_far'] = f; scene.add(f);
    }
    for (let k = 0; k < MAX_CARS; k++) {
      const type = typeForSlot(k);
      const T = TYPES[type];
      const hex = T.colors === 'taxi' ? '#ffffff' : T.colors === 'dolmus' ? (Math.random() < 0.75 ? '#ecc85a' : '#ece9e0') : T.colors === 'bus' ? pick(BUS_COLORS) : pick(CAR_COLORS);
      const c = { type, len: T.len, wid: T.wid, maxSpeed: rand(T.max[0], T.max[1]), color: new THREE.Color(hex), x: 0, z: 0, heading: 0, placed: false };
      // polis: ilk slotlardaki bazı binek araçlar (her kalitede aktif olsunlar)
      if (k < 120 && k % 13 === 5 && T.colors === 'car') { c.police = true; c.color.set('#3f6fae'); c.siren = 0; c.maxSpeed += 1.5; }
      cars.push(c);
    }
    initPoliceBars(scene);
    cars.forEach(spawnCar);

    initLights(scene);
    initPeds(scene);
  }

  // tepe lambası: iki yarım (kırmızı/mavi), dönüşümlü yanıp söner
  let barR, barB;
  const COL_ON_R = new THREE.Color('#ff5a4e'), COL_ON_B = new THREE.Color('#4f9dff'), COL_OFF = new THREE.Color('#7d8a8f');
  function initPoliceBars(scene) {
    const n = cars.filter(c => c.police).length || 1;
    for (const t in TYPES) { TYPES[t].geo.computeBoundingBox(); TYPES[t].h = TYPES[t].geo.boundingBox.max.y; }
    const g = new THREE.BoxGeometry(0.55, 0.16, 0.36);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    barR = new THREE.InstancedMesh(g, mat, n); barB = new THREE.InstancedMesh(g, mat, n);
    for (const m of [barR, barB]) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.setColorAt(0, COL_OFF); scene.add(m); }
  }
  const _bo = new THREE.Vector3();
  function drawBar(c) {
    const h = TYPES[c.type].h || 1.5;
    const fast = c.siren > 0;
    const ph = (time * (fast ? 7 : 2.2) + c.len) % 2;
    const on = ph < 1;
    for (const [m, side, col, lit] of [[barR, -0.3, COL_ON_R, on], [barB, 0.3, COL_ON_B, !on]]) {
      _bo.set(side, h + 0.06, -0.1).applyQuaternion(_q);
      _p.set(c.x + _bo.x, _bo.y, c.z + _bo.z);
      _m.compose(_p, _q, _s);
      const i = m.count++;
      m.setMatrixAt(i, _m); m.setColorAt(i, lit ? col : COL_OFF);
    }
  }

  function setDensity(nCars, nPeds) {
    activeCars = Math.min(MAX_CARS, nCars);
    activePeds = Math.min(MAX_PEDS, nPeds);
  }
  // görüş: kameradan uzak ve arkadaki nesneler çizilmez
  const view = { x: 0, z: 0, fx: 0, fz: 1, far: 400 };
  function setView(x, z, fx, fz, far) { view.x = x; view.z = z; view.fx = fx; view.fz = fz; view.far = far; }
  function visible(x, z, r) {
    const dx = x - view.x, dz = z - view.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > (view.far + r) * (view.far + r)) return false;
    return dx * view.fx + dz * view.fz > -r - 12;
  }
  // ---------- ışık görselleri ----------
  function initLights(scene) {
    const approaches = [];
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      for (let d = 0; d < 4; d++) {
        // d yönünde gelen araç için ışık; gelinen kol mevcut olmalı
        const back = (d + 2) % 4;
        if (!validDir(i, j, back)) continue;
        const f = DIRS[d], rv = RIGHT(d);
        const hc = hwCross(d, d % 2 === 0 ? i : j), ho = hwOwn(d, d % 2 === 0 ? j : i);
        const x = X(i) - f[0] * (hc + 1.2) + rv[0] * (ho + 1.0);
        const z = Z(j) - f[1] * (hc + 1.2) + rv[1] * (ho + 1.0);
        approaches.push({ i, j, axis: d % 2, x, z, heading: Math.atan2(f[0], f[1]) });
      }
    }
    const poleG = new THREE.CylinderGeometry(0.09, 0.09, 3.4, 5); poleG.translate(0, 1.7, 0);
    const boxG = new THREE.BoxGeometry(0.42, 1.1, 0.35); boxG.translate(0, 3.6, 0);
    poleG.deleteAttribute('uv'); boxG.deleteAttribute('uv');
    const merged = new GeoBuilder();
    merged.geom(poleG, null, hexRgb('#68746f'));
    merged.geom(boxG, null, hexRgb('#4f5856'));
    const poles = new THREE.InstancedMesh(merged.build(), new THREE.MeshLambertMaterial({ vertexColors: true }), approaches.length);
    const bulbG = new THREE.BoxGeometry(0.3, 0.3, 0.1); bulbG.translate(0, 3.6, -0.2);
    bulbMesh = new THREE.InstancedMesh(bulbG, new THREE.MeshBasicMaterial({ color: 0xffffff }), approaches.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    approaches.forEach((a, k) => {
      q.setFromAxisAngle(up, a.heading);
      p.set(a.x, curb, a.z);
      m.compose(p, q, one);
      poles.setMatrixAt(k, m); bulbMesh.setMatrixAt(k, m);
      bulbMesh.setColorAt(k, new THREE.Color(0xff0000));
      City.colliders && addPoleCollider(a.x, a.z);
    });
    bulbList = approaches;
    scene.add(poles, bulbMesh);
  }
  const poleColliders = [];
  function addPoleCollider(x, z) { poleColliders.push([x, z]); }

  const COL_G = new THREE.Color(0x22ff55), COL_Y = new THREE.Color(0xffc400), COL_R = new THREE.Color(0xff2020);
  function updateLights() {
    for (let k = 0; k < bulbList.length; k++) {
      const a = bulbList[k];
      const s = lightState(a.i, a.j, a.axis);
      bulbMesh.setColorAt(k, s === 'g' ? COL_G : s === 'y' ? COL_Y : COL_R);
    }
    bulbMesh.instanceColor.needsUpdate = true;
  }

  // ---------- yayalar ----------
  const SKIN = ['#f1c9a5', '#e0ac85', '#c68863', '#8d5a3b', '#f5d6bd'];
  const CLOTH = ['#5f7f99', '#c0705f', '#6f9a78', '#e3b75c', '#8f7aa8', '#5c6466', '#d48a5a', '#6f96bd', '#b5b8b2', '#efebe1', '#a07858', '#c77d8f'];
  function blockRect(bi, bj) {
    return { x0: X(bi) + L.hwX(bi), x1: X(bi + 1) - L.hwX(bi + 1), z0: Z(bj) + L.hwZ(bj), z1: Z(bj + 1) - L.hwZ(bj + 1) };
  }
  function cornerPos(bi, bj, c) {
    const b = blockRect(bi, bj);
    return [[b.x0 + 2, b.z0 + 2], [b.x1 - 2, b.z0 + 2], [b.x1 - 2, b.z1 - 2], [b.x0 + 2, b.z1 - 2]][c];
  }
  // yayalar: yürüme animasyonu yüklemede karelere "pişirildi"; her kare için tek bir toplu (instanced) çizim
  let pedSets = [], pedMeshes = [];
  function initPeds(scene) {
    pedSets = (window.ASSETS && window.ASSETS.peds) || [];
    if (!pedSets.length) {
      const b = new GeoBuilder();
      b.tint = 1; b.box(-0.22, 0.85, -0.13, 0.22, 1.5, 0.13, [1, 1, 1]); b.tint = 0;
      b.box(-0.2, 0, -0.1, -0.03, 0.88, 0.1, [0.2, 0.2, 0.25]); b.box(0.03, 0, -0.1, 0.2, 0.88, 0.1, [0.2, 0.2, 0.25]);
      b.box(-0.12, 1.5, -0.12, 0.12, 1.78, 0.12, hexRgb('#e0ac85'));
      const g = b.build();
      pedSets = [{ walk: [g], idle: g }];
    }
    const mat = makeTintMaterial(THREE.MeshLambertMaterial);
    pedMeshes = pedSets.map(set => {
      const frames = [...set.walk, set.idle];
      return frames.map(g => {
        const m = new THREE.InstancedMesh(g, mat, MAX_PEDS);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = false; m.castShadow = true; m.count = 0;
        m.setColorAt(0, new THREE.Color(1, 1, 1));
        scene.add(m);
        return m;
      });
    });
    for (let k = 0; k < MAX_PEDS; k++) {
      const bi = randInt(0, N - 1), bj = randInt(0, N - 1);
      const c = randInt(0, 3);
      const p = cornerPos(bi, bj, c);
      const ped = { bi, bj, c, cw: Math.random() < 0.5, x: p[0], z: p[1], speed: rand(1.1, 1.6), mode: 'walk', heading: 0, bob: Math.random() * 6, down: 0, wait: 0,
        model: k % pedSets.length, color: new THREE.Color(pick(CLOTH)), phase: Math.random() };
      const nc = ped.cw ? (c + 1) % 4 : (c + 3) % 4;
      const p2 = cornerPos(bi, bj, nc);
      const t = Math.random();
      ped.x = lerp(p[0], p2[0], t); ped.z = lerp(p[1], p2[1], t);
      ped.target = p2; ped.c = nc;
      peds.push(ped);
    }
  }

  function pedArrive(p) {
    if (p.mode === 'cross') { p.mode = 'walk'; p.bi = p.crossTo[0]; p.bj = p.crossTo[1]; p.c = p.crossTo[2]; }
    // köşeye vardı
    if (Math.random() < 0.3) {
      const c = p.c, bi = p.bi, bj = p.bj;
      const opts = [];
      const E = [ // [dbi, dbj, newCorner, nodeI, nodeJ, axis]
        [[-1, 0, 1, bi, bj, 1], [0, -1, 3, bi, bj, 0]],
        [[1, 0, 0, bi + 1, bj, 1], [0, -1, 2, bi + 1, bj, 0]],
        [[1, 0, 3, bi + 1, bj + 1, 1], [0, 1, 1, bi + 1, bj + 1, 0]],
        [[-1, 0, 2, bi, bj + 1, 1], [0, 1, 0, bi, bj + 1, 0]],
      ][c];
      for (const e of E) {
        const nb = bi + e[0], nbj = bj + e[1];
        if (nb >= 0 && nb < N && nbj >= 0 && nbj < N) opts.push(e);
      }
      if (opts.length) {
        const e = pick(opts);
        p.mode = 'wait';
        p.jay = Math.random() < 0.3;   // ışığı beklemeden karşıya geçen
        p.crossTo = [bi + e[0], bj + e[1], e[2]];
        p.crossNode = [e[3], e[4], e[5]];
        p.target = cornerPos(bi + e[0], bj + e[1], e[2]);
        return;
      }
    }
    p.c = p.cw ? (p.c + 1) % 4 : (p.c + 3) % 4;
    p.target = cornerPos(p.bi, p.bj, p.c);
  }

  function knockPed(p, dx, dz) {
    if (p.down > 0) return false;
    p.down = 4.5; p.kx = dx; p.kz = dz;
    p.heading = Math.atan2(dx, dz);
    return true;
  }

  // ---------- güncelleme ----------
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);

  const carGrid = new Map(), GC = 24, gkey = (a, b) => (a + 200) * 1000 + (b + 200);
  function update(dt, player) {
    time += dt;
    updateLights();
    const nC = activeCars, nP = activePeds;
    for (const t in meshes) meshes[t].count = 0;
    if (barR) { barR.count = 0; barB.count = 0; }

    // komşu araç araması için kaba ızgara
    carGrid.clear();
    for (let k = 0; k < nC; k++) {
      const c = cars[k], key = gkey(Math.floor(c.x / GC), Math.floor(c.z / GC));
      let a = carGrid.get(key); if (!a) carGrid.set(key, a = []);
      a.push(k);
    }

    for (let k = 0; k < nC; k++) {
      const c = cars[k];
      let target = c.maxSpeed;
      const fx = Math.sin(c.heading), fz = Math.cos(c.heading);
      c.lcCool -= dt; c.lcT -= dt; c.stopCool -= dt;

      if (c.mode === 'road') {
        const { node, dn } = nodeAhead(c);
        const hc = hwCross(c.dir, c.ni);
        const dStop = dn - (hc + 4.5);
        const axis = c.dir % 2;
        const ls = lightState(node[0], node[1], axis);
        if (c.runner === undefined) c.runner = !c.police && Math.random() < 0.18;   // sarıda/kırmızının başında basıp geçenler
        if (ls !== 'g' && dStop > -0.8 && !(c.runner && dStop < 14 && c.speed > 6 && (phaseT(node[0], node[1]) - (axis ? 22 : 10) + CYCLE) % CYCLE < 3.2)) {
          if (ls === 'r' || dStop > 5) {
            target = Math.min(target, Math.sqrt(Math.max(0, 2 * 4.5 * (dStop - 0.2))));
            if (dStop < 0.3) target = 0;
          }
        }
        if (c.next !== c.dir && dn < 22) target = Math.min(target, 6);
        const lanes = lanesOf(c.dir, c.road);
        const other = lanes.length > 1 ? lanes[lanes[0] === c.laneOff ? 1 : 0] : null;
        // kapanan şerit: yan şeride geç, geçemiyorsan önünde dur
        const ca = closureAhead(c, c.laneOff);
        if (ca < 45) {
          if (other !== null && c.lcCool <= 0 && laneFree(c, other, nC)) changeLane(c, other);
          else if (c.lineT === c.line) target = Math.min(target, Math.max(0, (ca - c.len / 2 - 1.2) * 1.1));
        }
        // kasis: yavaşla
        const ba = bumpAhead(c);
        if (ba < 14) target = Math.min(target, 3.2 + Math.max(0, ba - c.len / 2) * 0.5);
        // dolmuş / otobüs aniden sağa yanaşıp durur
        if (c.stopT > 0) { c.stopT -= dt; target = 0; }
        else if ((c.type === 'dolmus' || c.type === 'bus' || c.type === 'taxi') && c.stopCool <= 0 && dn > 30 && (c.type === 'taxi' || c.laneOff === lanes[lanes.length - 1]) && Math.random() < dt * (c.type === 'taxi' ? 0.12 : 0.3)) {
          c.stopT = 2.5 + Math.random() * 4; c.stopCool = 18 + Math.random() * 25;
        }
        // önünde duran varsa sollamaya çalış; ara sıra durduk yere şerit değiştir (taksiler daha sık)
        if (other !== null && c.lcCool <= 0 && dn > 18 && c.stopT <= 0) {
          if ((c.blockT > 1.4 && c.speed < 3) || c.lcT <= 0) {
            if (laneFree(c, other, nC) && closureAhead(c, other) > 40) changeLane(c, other);
            c.lcT = (c.type === 'taxi' ? 3 : 8) + Math.random() * 12;
          }
        }
      } else {
        target = Math.min(target, 6.5);
      }

      // önündeki engeller
      let blockedCar = false, blockedPlayer = false;
      const halfW = c.wid / 2;
      const look = 6 + c.speed * 1.6;
      if (c.ghost <= 0) {
        const gx = Math.floor(c.x / GC), gz = Math.floor(c.z / GC);
        for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
          const arr = carGrid.get(gkey(gx + ox, gz + oz));
          if (!arr) continue;
          for (const o of arr) {
            if (o === k) continue;
            const b = cars[o];
            const dx = b.x - c.x, dz = b.z - c.z;
            const fwd = dx * fx + dz * fz;
            if (fwd <= 0 || fwd > look + b.len) continue;
            const lat = -dx * fz + dz * fx;
            if (Math.abs(lat) > halfW + b.wid / 2 + 0.3) continue;
            const gap = fwd - c.len / 2 - b.len / 2;
            const v = Math.max(0, (gap - 1.6) * 1.2);
            if (v < target) { target = v; blockedCar = true; }
          }
        }
      }
      for (let o = 0; o < nP; o++) {
        const b = peds[o];
        const dx = b.x - c.x, dz = b.z - c.z;
        if (dx > 15 || dx < -15 || dz > 15 || dz < -15) continue;
        const fwd = dx * fx + dz * fz;
        if (fwd <= 0 || fwd > look) continue;
        const lat = -dx * fz + dz * fx;
        if (Math.abs(lat) > halfW + 0.6) continue;
        const v = Math.max(0, (fwd - c.len / 2 - 1.5) * 1.2);
        if (v < target) { target = v; blockedCar = false; }
      }
      if (player) {
        const dx = player.x - c.x, dz = player.z - c.z;
        const fwd = dx * fx + dz * fz;
        if (fwd > 0 && fwd < look + 1 && player.y < 2) {
          const lat = -dx * fz + dz * fx;
          if (Math.abs(lat) < halfW + 0.6) {
            const v = Math.max(0, (fwd - c.len / 2 - 1.8) * 1.2);
            if (v < target) { target = v; blockedPlayer = true; blockedCar = false; }
          }
        }
      }

      if (c.speed < target) c.speed = Math.min(target, c.speed + 3.2 * dt);
      else c.speed = Math.max(target, c.speed - 10 * dt);

      // sıkışma çözümü
      if (blockedCar && c.speed < 1) c.blockT += dt; else c.blockT = 0;
      if (c.speed < 0.3 && blockedCar) { c.stuck += dt; if (c.stuck > 6) { c.ghost = 2.5; c.stuck = 0; } }
      else c.stuck = Math.max(0, c.stuck - dt);
      if (c.ghost > 0) c.ghost -= dt;
      if ((blockedPlayer || (blockedCar && c.blockT > 2.5)) && c.speed < 1.5) {
        c.honkT += dt;
        if (c.honkT > 1.6) { c.honkT = -5 - Math.random() * 6; onHonk && onHonk(c.x, c.z); }
      } else if (c.honkT > 0) c.honkT = 0;
      else c.honkT = Math.min(0, c.honkT + dt);

      // hareket
      const ds = c.speed * dt;
      if (c.mode === 'road') {
        c.p += ds * (c.dir < 2 ? 1 : -1);
        if (c.line !== c.lineT) {
          const dl = c.lineT - c.line, step = Math.min(Math.abs(dl), (1.2 + c.speed * 0.12) * dt);
          c.latV = Math.sign(dl) * step / Math.max(dt, 1e-4);
          c.line += Math.sign(dl) * step;
          if (Math.abs(c.lineT - c.line) < 1e-3) { c.line = c.lineT; c.latV = 0; }
        } else c.latV = 0;
        syncPos(c);
        const { dn } = nodeAhead(c);
        if (dn <= hwCross(c.dir, c.ni) + 0.6) { c.line = c.lineT; startTurn(c); }
      } else {
        const B = c.bez;
        B.t += ds / B.len;
        if (B.t >= 1) {
          c.mode = 'road'; syncPos(c); c.next = chooseNext(c);
        } else {
          const t = B.t, it = 1 - t;
          c.x = it * it * B.p0[0] + 2 * it * t * B.p1[0] + t * t * B.p2[0];
          c.z = it * it * B.p0[1] + 2 * it * t * B.p1[1] + t * t * B.p2[1];
          const tx = 2 * it * (B.p1[0] - B.p0[0]) + 2 * t * (B.p2[0] - B.p1[0]);
          const tz = 2 * it * (B.p1[1] - B.p0[1]) + 2 * t * (B.p2[1] - B.p1[1]);
          if (tx * tx + tz * tz > 1e-6) c.heading = Math.atan2(tx, tz);
        }
      }
      if (visible(c.x, c.z, c.len)) {
        _q.setFromAxisAngle(_up, c.heading);
        _p.set(c.x, 0, c.z);
        _m.compose(_p, _q, _s);
        const ddx = c.x - view.x, ddz = c.z - view.z;
        const ms = ddx * ddx + ddz * ddz < LOD_DIST * LOD_DIST ? meshes[c.type] : meshes[c.type + '_far'], i = ms.count++;
        ms.setMatrixAt(i, _m); ms.setColorAt(i, c.color);
        if (c.police) drawBar(c);
      }
      if (c.police && c.siren > 0) c.siren -= dt;
    }
    // park etmiş araçlar
    for (const c of parkedCars) {
      if (!visible(c.x, c.z, c.len)) continue;
      const ddx = c.x - view.x, ddz = c.z - view.z;
      const ms = ddx * ddx + ddz * ddz < LOD_DIST * LOD_DIST ? meshes[c.type] : meshes[c.type + '_far'], i = ms.count++;
      ms.setMatrixAt(i, c.m); ms.setColorAt(i, c.color);
    }
    for (const t in meshes) { const ms = meshes[t]; ms.instanceMatrix.needsUpdate = true; ms.instanceColor.needsUpdate = true; ms.visible = ms.count > 0; }
    if (barR) for (const m of [barR, barB]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }

    // yayalar
    for (const set of pedMeshes) for (const m of set) m.count = 0;
    for (let k = 0; k < nP; k++) {
      const p = peds[k];
      if (p.down > 0) {
        p.down -= dt;
        if (p.down > 3.8) { p.x += p.kx * dt * 3; p.z += p.kz * dt * 3; }
        _e.set(-Math.PI / 2 * Math.min(1, (4.5 - p.down) * 4) * (p.down > 0.6 ? 1 : p.down / 0.6), p.heading, 0, 'YXZ');
        _q.setFromEuler(_e);
      } else {
        if (p.mode === 'wait') {
          const [ni, nj, ax] = p.crossNode;
          if (pedCanCross(ni, nj, ax) || p.jay) p.mode = 'cross';
        }
        if (p.mode !== 'wait') {
          const dx = p.target[0] - p.x, dz = p.target[1] - p.z;
          const d = Math.hypot(dx, dz);
          const sp = p.mode === 'cross' ? (p.jay ? 2.7 : 1.9) : p.speed;
          if (d < 0.3) pedArrive(p);
          else {
            const st = Math.min(d, sp * dt);
            p.x += dx / d * st; p.z += dz / d * st;
            p.heading = Math.atan2(dx, dz);
            p.bob += dt * sp * 6;
            p.phase = (p.phase + dt * sp / 1.4) % 1;
          }
        }
        _q.setFromAxisAngle(_up, p.heading);
      }
      if (!visible(p.x, p.z, 2) || (p.x - view.x) ** 2 + (p.z - view.z) ** 2 > 110 * 110) continue;
      const y = City.isRoad(p.x, p.z) ? 0 : curb;
      _p.set(p.x, y + (p.down > 0 ? 0.15 : 0), p.z);
      _m.compose(_p, _q, _s);
      const set = pedMeshes[p.model];
      const F = set.length - 1;
      const fr = p.down > 0 || p.mode === 'wait' || F === 0 ? F : Math.floor(p.phase * F) % F;
      const ms = set[fr], i = ms.count++;
      ms.setMatrixAt(i, _m); ms.setColorAt(i, p.color);
    }
    for (const set of pedMeshes) for (const m of set) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
  }
  const _up = new THREE.Vector3(0, 1, 0);

  return {
    init, update, setDensity, setView, knockPed, lightState,
    get cars() { return cars; }, get peds() { return peds; }, parkedCars,
    get police() { return cars.filter((c, k) => c.police && k < activeCars); },
    get activeCars() { return activeCars; }, get activePeds() { return activePeds; },
    poleColliders,
  };
})();
