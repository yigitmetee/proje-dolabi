// PAKETAT - İstanbul benzeri şehir üretimi
'use strict';

function hexRgb(hex) {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

// Birleştirilmiş statik geometri oluşturucu (az draw call = akıcı oyun)
function srgb(t) { t.colorSpace = THREE.SRGBColorSpace; return t; }

class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.t = []; this.tint = 0; }
  _v(x, y, z, nx, ny, nz, u, v, col) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(col[0], col[1], col[2]); this.t.push(this.tint);
  }
  // c: merkez, U: sağ vektörü, V: yukarı vektörü (U x V = normal)
  face(c, U, V, hu, hv, col, uv) {
    const nx = U[1] * V[2] - U[2] * V[1], ny = U[2] * V[0] - U[0] * V[2], nz = U[0] * V[1] - U[1] * V[0];
    const P = (su, sv) => [c[0] + U[0] * hu * su + V[0] * hv * sv, c[1] + U[1] * hu * su + V[1] * hv * sv, c[2] + U[2] * hu * su + V[2] * hv * sv];
    const [u0, v0, u1, v1] = uv || [0, 0, 0, 0];
    // dünya eğriliği köşe noktalarında uygulanır: uzun yüzeyler yatayda en fazla ~12 m'lik parçalara bölünür
    // hata = eğrilik * (parça/2)^2: yatay yüzeylerde 12 m (yol çizgileri zeminin altına girmesin), dikeyde 30 m yeterli
    const SEG = this.seg || (Math.abs(ny) > 0.5 ? 12 : 30);
    const nu = Math.max(1, Math.ceil(2 * hu * Math.hypot(U[0], U[2]) / SEG));
    const nv = Math.max(1, Math.ceil(2 * hv * Math.hypot(V[0], V[2]) / SEG));
    for (let i = 0; i < nu; i++) {
      const sa = -1 + 2 * i / nu, sb = -1 + 2 * (i + 1) / nu;
      const ua = u0 + (u1 - u0) * i / nu, ub = u0 + (u1 - u0) * (i + 1) / nu;
      for (let j = 0; j < nv; j++) {
        const ta = -1 + 2 * j / nv, tb = -1 + 2 * (j + 1) / nv;
        const va = v0 + (v1 - v0) * j / nv, vb = v0 + (v1 - v0) * (j + 1) / nv;
        const a = P(sa, ta), b = P(sb, ta), d = P(sb, tb), e = P(sa, tb);
        this._v(...a, nx, ny, nz, ua, va, col); this._v(...b, nx, ny, nz, ub, va, col); this._v(...d, nx, ny, nz, ub, vb, col);
        this._v(...a, nx, ny, nz, ua, va, col); this._v(...d, nx, ny, nz, ub, vb, col); this._v(...e, nx, ny, nz, ua, vb, col);
      }
    }
  }
  // eksen hizalı kutu. opt.win: pencere dokusu, opt.bottom: alt yüz, opt.top: üst yüz rengi
  box(x0, y0, z0, x1, y1, z1, col, opt = {}) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    const hx = (x1 - x0) / 2, hy = (y1 - y0) / 2, hz = (z1 - z0) / 2;
    const win = opt.win;
    const uvS = (w, h) => win ? [0.02, 0.0, w / 4 + 0.02, h / 3.2] : null;
    this.face([x1, cy, cz], [0, 0, -1], [0, 1, 0], hz, hy, col, uvS(hz * 2, hy * 2));
    this.face([x0, cy, cz], [0, 0, 1], [0, 1, 0], hz, hy, col, uvS(hz * 2, hy * 2));
    this.face([cx, cy, z1], [1, 0, 0], [0, 1, 0], hx, hy, col, uvS(hx * 2, hy * 2));
    this.face([cx, cy, z0], [-1, 0, 0], [0, 1, 0], hx, hy, col, uvS(hx * 2, hy * 2));
    if (opt.top !== false) this.face([cx, y1, cz], [1, 0, 0], [0, 0, -1], hx, hz, opt.topCol || col, null);
    if (opt.bottom) this.face([cx, y0, cz], [1, 0, 0], [0, 0, 1], hx, hz, col, null);
  }
  poly(pts, col) { // dış taraftan saat yönü tersine
    const [a, b, c] = pts;
    let nx = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]);
    let ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    let nz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let i = 1; i < pts.length - 1; i++) {
      for (const q of [pts[0], pts[i], pts[i + 1]]) this._v(q[0], q[1], q[2], nx, ny, nz, 0, 0, col);
    }
  }
  geom(g, matrix, col) {
    const ng = g.index ? g.toNonIndexed() : g.clone();
    if (matrix) ng.applyMatrix4(matrix);
    const p = ng.attributes.position.array, n = ng.attributes.normal.array;
    for (let i = 0; i < p.length / 3; i++) {
      this._v(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], n[i * 3], n[i * 3 + 1], n[i * 3 + 2], 0, 0, col);
    }
    ng.dispose();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.t, 1));
    g.computeBoundingSphere();
    return g;
  }
  get empty() { return this.p.length === 0; }
}

// Geniş alana yayılan statik geometriyi bölgelere ayırır: kamera dışındaki bölgeler hiç çizilmez
class ChunkedGB {
  constructor(size) { this.size = size; this.map = new Map(); }
  at(x, z) {
    const k = Math.floor(x / this.size) + ',' + Math.floor(z / this.size);
    let g = this.map.get(k);
    if (!g) this.map.set(k, g = new GeoBuilder());
    return g;
  }
  box(x0, y0, z0, x1, y1, z1, col, opt) { this.at((x0 + x1) / 2, (z0 + z1) / 2).box(x0, y0, z0, x1, y1, z1, col, opt); }
  poly(pts, col) { this.at(pts[0][0], pts[0][2]).poly(pts, col); }
  face(c, U, V, hu, hv, col, uv) { this.at(c[0], c[2]).face(c, U, V, hu, hv, col, uv); }
  geom(g, m, col) { const e = m && m.elements; this.at(e ? e[12] : 0, e ? e[14] : 0).geom(g, m, col); }
  addTo(scene, mat) {
    for (const gb of this.map.values()) {
      if (gb.empty) continue;
      const mesh = new THREE.Mesh(gb.build(), mat);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
  }
}

const City = (() => {
  const { N, cell, curb } = CFG;
  const L = LAYOUT, X = L.X, Z = L.Z, hwX = L.hwX, hwZ = L.hwZ;
  const rng = makeRng(1453);
  const rr = (a, b) => a + rng() * (b - a);

  const colliders = [];
  const colGrid = new Map();
  const GS = 20;
  const zones = [];          // üst geçit yüzeyleri
  const blocks = [];
  const pois = [];
  const restaurants = [];
  const treeSpots = [];
  const lampSpots = [];
  const bridges = [];
  let staticMat;

  const key = (ix, iz) => (ix + 500) * 10000 + (iz + 500);
  function addCollider(x0, z0, x1, z1, yMax = 999, type = 'building') {
    const c = { x0, z0, x1, z1, yMax, type };
    colliders.push(c);
    for (let ix = Math.floor(x0 / GS); ix <= Math.floor(x1 / GS); ix++)
      for (let iz = Math.floor(z0 / GS); iz <= Math.floor(z1 / GS); iz++) {
        const k = key(ix, iz);
        if (!colGrid.has(k)) colGrid.set(k, []);
        colGrid.get(k).push(c);
      }
    return c;
  }
  const _q = [];
  const _qset = new Set();
  function queryColliders(x, z, r) {
    _q.length = 0; _qset.clear();
    for (let ix = Math.floor((x - r) / GS); ix <= Math.floor((x + r) / GS); ix++)
      for (let iz = Math.floor((z - r) / GS); iz <= Math.floor((z + r) / GS); iz++) {
        const arr = colGrid.get(key(ix, iz));
        if (arr) for (const c of arr) if (!_qset.has(c)) { _qset.add(c); _q.push(c); }
      }
    return _q;
  }

  function isRoad(x, z) {
    if (x < L.xs[0] - hwX(0) || x > L.xs[N] + hwX(N) || z < L.zs[0] - hwZ(0) || z > L.zs[N] + hwZ(N)) return false;
    const i = L.nearestI(x), j = L.nearestJ(z);
    const inV = Math.abs(x - L.xs[i]) <= hwX(i), inH = Math.abs(z - L.zs[j]) <= hwZ(j);
    if (inV && inH) return true;
    if (inV) return L.segOpen('v', i, L.segJ(z));
    if (inH) return L.segOpen('h', j, L.segI(x));
    return false;
  }

  // ---------- çukur / kasis ----------
  const hazards = [];
  const hzGrid = new Map();
  function addHazard(x0, z0, x1, z1, kind) {
    const h = { x0, z0, x1, z1, kind };
    hazards.push(h);
    for (let ix = Math.floor(x0 / GS); ix <= Math.floor(x1 / GS); ix++)
      for (let iz = Math.floor(z0 / GS); iz <= Math.floor(z1 / GS); iz++) {
        const k = key(ix, iz);
        if (!hzGrid.has(k)) hzGrid.set(k, []);
        hzGrid.get(k).push(h);
      }
  }
  function hazardAt(x, z) {
    const arr = hzGrid.get(key(Math.floor(x / GS), Math.floor(z / GS)));
    if (arr) for (const h of arr) if (x >= h.x0 && x <= h.x1 && z >= h.z0 && z <= h.z1) return h;
    return null;
  }

  function zoneH(zn, x, z) {
    if (zn.h0 === zn.h1) return zn.h0;
    const t = zn.axis === 'x' ? (x - zn.x0) / (zn.x1 - zn.x0) : (z - zn.z0) / (zn.z1 - zn.z0);
    return zn.h0 + (zn.h1 - zn.h0) * t;
  }
  // bulunduğun yerdeki zemin yüksekliği (kaldırım, üst geçit rampaları)
  function getHeight(x, z, y) {
    let best = isRoad(x, z) ? 0 : curb;
    for (let k = 0; k < zones.length; k++) {
      const zn = zones[k];
      if (x < zn.x0 || x > zn.x1 || z < zn.z0 || z > zn.z1) continue;
      const h = zoneH(zn, x, z);
      if (h <= y + 0.65 && h > best) best = h;
    }
    return best;
  }
  // rampa altı / korkuluk kontrolü
  function surfaceBlocked(x, z, y) {
    const base = isRoad(x, z) ? 0 : curb;
    let onSimilar = false;
    for (let k = 0; k < zones.length; k++) {
      const zn = zones[k];
      if (x < zn.x0 || x > zn.x1 || z < zn.z0 || z > zn.z1) continue;
      const h = zoneH(zn, x, z);
      if (h > y + 0.65 && h < y + 2.4) return true;
      if (Math.abs(h - y) < 0.9) onSimilar = true;
    }
    if (y > base + 0.6 && !onSimilar) return true; // üst geçitten aşağı düşme yok (korkuluk)
    return false;
  }

  // ---------- doku ----------
  function makeWindowTexture() {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#e6e2da'; g.fillRect(0, 58, 64, 6);           // kat silmesi
    g.fillStyle = '#ece8df'; g.fillRect(14, 14, 36, 38);         // pencere çerçevesi
    g.fillStyle = '#7f9ea4'; g.fillRect(17, 17, 30, 32);         // cam
    g.fillStyle = '#a9c6c4'; g.fillRect(17, 17, 30, 9);
    g.fillStyle = '#ece8df'; g.fillRect(31, 17, 2, 32);
    const t = srgb(new THREE.CanvasTexture(cv));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.anisotropy = 4;
    return t;
  }

  const PALETTE = ['#ebe5d6', '#ddd5c2', '#cdd5c6', '#bccbbf', '#e6d8c1', '#dcc8b2', '#c9d5d4', '#efe9dc', '#d2c9b8', '#bac6b5', '#e0d5be', '#c6d0cb', '#e3cdbd', '#d5dcc9', '#f2ecdf'];
  const C = {
    asphalt: hexRgb('#647b7d'), side: hexRgb('#d9d0bb'), curbC: hexRgb('#e8e2d3'), park: hexRgb('#86ad72'),
    white: hexRgb('#f4f1e8'), yellow: hexRgb('#e8cc72'), roof: hexRgb('#aaa79e'), tile: hexRgb('#c27c62'),
    stone: hexRgb('#e4ddcf'), lead: hexRgb('#97a6ac'), concrete: hexRgb('#adb0aa'), rail: hexRgb('#6d9cb0'),
    dark: hexRgb('#5d6566'), plaza: hexRgb('#cfc5ae'), sand: hexRgb('#dcc89e'),
  };

  // ---------- bina üretimi ----------
  const SHOP_COLS = ['#9a8670', '#7f957f', '#ad7c70', '#7590a0', '#959894', '#ece7da'].map(hexRgb);
  const SIGN_COLS = ['#cf6153', '#e8b752', '#5a9a7d', '#5b81ad', '#dd8a58', '#937aa8', '#f4f1e8', '#55606a'].map(hexRgb);
  const AWN_COLS = ['#cf7462', '#83a685', '#dcab60', '#729bb4', '#ad8aa0', '#ddd6c5'].map(hexRgb);
  const GLASS = hexRgb('#86a5aa'), GLASS_LIT = hexRgb('#ecd8ac'), IRON = hexRgb('#6f7b78');

  // sokağa bakan cephe: vitrinler, tabelalar, tenteler, balkonlar, cumbalar
  function facade(gb, x0, z0, x1, z1, h, face, col, shop) {
    const alongX = face === 'n' || face === 's';
    const a = alongX ? x0 : z0, b = alongX ? x1 : z1, W = b - a;
    const p = face === 'n' ? z0 : face === 's' ? z1 : face === 'w' ? x0 : x1;
    const sg = face === 'n' || face === 'w' ? -1 : 1;
    const B = (u0, u1, y0, y1, d0, d1, c, o) => {
      const q0 = p + sg * d0, q1 = p + sg * d1, lo = Math.min(q0, q1), hi = Math.max(q0, q1);
      if (alongX) gb.box(u0, y0, lo, u1, y1, hi, c, o); else gb.box(lo, y0, u0, hi, y1, u1, c, o);
    };
    const P = (u, y, d) => alongX ? [u, y, p + sg * d] : [p + sg * d, y, u];
    const quad = (pts, c) => { gb.poly(pts, c); gb.poly(pts.slice().reverse(), c); };

    if (shop) {
      const n = Math.max(1, Math.round(W / 4.2)), w = W / n;
      for (let i = 0; i < n; i++) {
        const u0 = a + i * w + 0.32, u1 = a + (i + 1) * w - 0.32;
        const lit = rng() < 0.35;
        B(u0, u1, 0.45, 2.85, 0.07, 0.1, lit ? GLASS_LIT : GLASS, { top: false });
        if (rng() < 0.5) B((u0 + u1) / 2 - 0.45, (u0 + u1) / 2 + 0.45, 0.2, 2.6, 0.1, 0.12, IRON, { top: false }); // kapı
      }
      B(a + 0.1, b - 0.1, 2.95, 3.55, 0.07, 0.22, SIGN_COLS[Math.floor(rng() * SIGN_COLS.length)]); // tabela
      if (rng() < 0.55) {
        const ac = AWN_COLS[Math.floor(rng() * AWN_COLS.length)];
        const u0 = a + 0.3, u1 = b - 0.3;
        quad([P(u0, 2.92, 0.12), P(u1, 2.92, 0.12), P(u1, 2.45, 1.5), P(u0, 2.45, 1.5)], ac);
        B(u0, u1, 2.3, 2.45, 1.45, 1.52, ac, { top: false });
      }
    }
    // üst katlar
    const topBand = Math.floor(h / 3.2) - 1;
    if (topBand < 2) return;
    const cols = Math.floor(W / 4);
    const r = rng();
    if (r < 0.28 && cols >= 3) {
      // cumba (çıkma): bir veya iki pencere sütunu genişliğinde
      const span = cols >= 5 ? 2 : 1;
      const k0 = Math.floor((cols - span) / 2);
      const u0 = a + k0 * 4, u1 = u0 + span * 4;
      const ccol = [Math.min(1, col[0] * 1.06), Math.min(1, col[1] * 1.06), Math.min(1, col[2] * 1.06)];
      B(u0, u1, 6.3, topBand * 3.2 + 3.0, 0, 1.0, ccol, { win: true });
      B(u0 - 0.1, u1 + 0.1, 6.1, 6.35, 0, 1.12, C.curbC);
      B(u0 - 0.1, u1 + 0.1, topBand * 3.2 + 3.0, topBand * 3.2 + 3.2, 0, 1.12, C.curbC);
    } else if (r < 0.75) {
      // balkonlar: pencere hizasında
      const pat = rng() < 0.5 ? 1 : 2, railCol = rng() < 0.6 ? IRON : C.white;
      for (let k = 2; k <= topBand; k++) {
        const y = k * 3.2 + 0.45;
        for (let c = 0; c < cols; c++) {
          if (pat === 2 && c % 2) continue;
          const u0 = a + c * 4 + 0.35, u1 = a + c * 4 + 3.65;
          B(u0, u1, y - 0.16, y, 0, 1.05, C.stone, { bottom: true });
          B(u0, u1, y, y + 0.95, 1.0, 1.05, railCol);
          B(u0, u0 + 0.05, y, y + 0.95, 0, 1.0, railCol, { top: false });
          B(u1 - 0.05, u1, y, y + 0.95, 0, 1.0, railCol, { top: false });
        }
      }
    }
    // çatı silmesi
    B(a - 0.05, b + 0.05, h - 0.25, h + 0.05, 0, 0.3, C.curbC);
  }

  function building(gb, x0, z0, x1, z1, floors, decor, face) {
    const h = 4 + floors * 3.2;
    const col = hexRgb(PALETTE[Math.floor(rng() * PALETTE.length)]);
    const roofCol = [col[0] * 0.62, col[1] * 0.62, col[2] * 0.62];
    gb.box(x0, 0, z0, x1, h, z1, col, { win: true, topCol: roofCol });
    // zemin kat dükkan bandı
    const shop = !decor && rng() < 0.8;
    if (shop) {
      const sc = SHOP_COLS[Math.floor(rng() * SHOP_COLS.length)];
      const e = 0.06;
      gb.box(x0 - e, 0.18, z0 - e, x1 + e, 3.6, z1 + e, sc, { top: false });
      gb.box(x0 - e * 2, 3.6, z0 - e * 2, x1 + e * 2, 3.9, z1 + e * 2, C.curbC);
    }
    if (face) facade(gb, x0, z0, x1, z1, h, face, col, shop);
    const r = rng();
    if (r < (decor ? 0.3 : 0.5) && (x1 - x0) < 22) {
      const rh = 2.6;
      gb.poly([[x1, h, z0], [x0, h, z0], [x0, h + rh, (z0 + z1) / 2], [x1, h + rh, (z0 + z1) / 2]], C.tile);
      gb.poly([[x0, h, z1], [x1, h, z1], [x1, h + rh, (z0 + z1) / 2], [x0, h + rh, (z0 + z1) / 2]], C.tile);
      gb.poly([[x0, h, z0], [x0, h, z1], [x0, h + rh, (z0 + z1) / 2]], col);
      gb.poly([[x1, h, z1], [x1, h, z0], [x1, h + rh, (z0 + z1) / 2]], col);
    } else if (r < 0.75) {
      const cx = rr(x0 + 2, x1 - 4), cz = rr(z0 + 2, z1 - 4);
      gb.box(cx, h, cz, cx + 2.5, h + 2.4, cz + 2.5, C.roof);
      if (rng() < 0.5) gb.box(cx + 3, h, cz, cx + 4.2, h + 1.2, cz + 1.2, hexRgb('#b0b4b8'));
    }
    addCollider(x0, z0, x1, z1);
    return h;
  }

  // bir kenar boyunca parseller (eski İstanbul: dar ve düzensiz), isteğe bağlı ara sokak boşluğu
  function sideLots(start, end, cornerFixed, alley) {
    const lots = [];
    let p = start, gap = null;
    let alleyAt = alley ? rr(start + (end - start) * 0.3, start + (end - start) * 0.62) : Infinity;
    let first = true;
    while (end - p > 5) {
      let w = first && cornerFixed ? rr(10, 15) : rr(6.5, 13);
      first = false;
      if (end - p - w < 6) w = end - p;
      if (p < alleyAt && p + w > alleyAt) {
        const gs = Math.max(p + 0.01, alleyAt);
        if (gs - p > 5) lots.push([p, gs]);
        gap = gs + 2.5; p = gs + 5; alleyAt = Infinity; continue;
      }
      lots.push([p, p + w]);
      p += w;
    }
    return { lots, gap };
  }

  const COBBLE = hexRgb('#8d877c');
  function genBlock(bi, bj, gbB, playable, type) {
    const x0 = X(bi) + hwX(bi), x1 = X(bi + 1) - hwX(bi + 1);
    const z0 = Z(bj) + hwZ(bj), z1 = Z(bj + 1) - hwZ(bj + 1);
    const sw = CFG.sidewalk;
    const ix0 = x0 + sw, ix1 = x1 - sw, iz0 = z0 + sw, iz1 = z1 - sw;
    const blk = { bi, bj, x0, x1, z0, z1, type, playable };
    blocks.push(blk);
    const decor = !playable;
    const fl = () => decor ? Math.floor(rr(5, 12)) : Math.floor(rr(2, 7));
    const addPoi = (x, z, face, lot, side) => {
      if (playable) pois.push({ x, z, face, lot, side, bi, bj, id: pois.length });
    };

    if (type === 'park' || type === 'mosque' || type === 'tower') {
      gbB.box(ix0, curb, iz0, ix1, curb + 0.04, iz1, type === 'tower' ? C.plaza : C.park, { top: true });
      const n = type === 'park' ? 26 : 12;
      for (let k = 0; k < n; k++) {
        const tx = rr(ix0 + 3, ix1 - 3), tz = rr(iz0 + 3, iz1 - 3);
        if ((type === 'mosque' || type === 'tower') && Math.abs(tx - (ix0 + ix1) / 2) < 24 && Math.abs(tz - (iz0 + iz1) / 2) < 24) continue;
        treeSpots.push([tx, tz, 0.9 + rng() * 0.6]);
      }
      return blk;
    }

    const Dx = ix1 - ix0, Dz = iz1 - iz0;
    const plan = [], gaps = [];
    const cd = clamp(rr(12, 16), 6, Dz / 2 - 3);     // köşe binalarının derinliği
    for (const s of ['n', 's']) {
      const { lots, gap } = sideLots(ix0, ix1, true, playable && Dx > 34);
      if (gap !== null) gaps.push({ s, c: gap });
      lots.forEach(([a, b], idx) => {
        const corner = idx === 0 || idx === lots.length - 1;
        const d = corner ? cd : clamp(rr(13, 24), 6, Dz / 2 - 3);
        plan.push({ x0: a, x1: b, z0: s === 'n' ? iz0 : iz1 - d, z1: s === 'n' ? iz0 + d : iz1, face: s, a, b });
      });
    }
    if (Dz - 2 * cd > 8) for (const s of ['w', 'e']) {
      const { lots, gap } = sideLots(iz0 + cd, iz1 - cd, false, playable && Dz - 2 * cd > 22 && rng() < 0.5);
      if (gap !== null) gaps.push({ s, c: gap });
      lots.forEach(([a, b]) => {
        const d = clamp(rr(12, 22), 6, Dx / 2 - 3);
        plan.push({ x0: s === 'w' ? ix0 : ix1 - d, x1: s === 'w' ? ix0 + d : ix1, z0: a, z1: b, face: s, a, b });
      });
    }

    // ara sokaklar: her boşluktan blok ortasına açık koridor; yolu kesen binalar kısaltılır
    const cx = (ix0 + ix1) / 2, cz = (iz0 + iz1) / 2, hc = 2.3;
    const cor = [];
    for (const g of gaps) {
      if (g.s === 'n' || g.s === 's') {
        cor.push(g.s === 'n' ? [g.c - hc, iz0 - 1, g.c + hc, cz + hc] : [g.c - hc, cz - hc, g.c + hc, iz1 + 1]);
        cor.push([Math.min(g.c, cx) - hc, cz - hc, Math.max(g.c, cx) + hc, cz + hc]);
      } else {
        cor.push(g.s === 'w' ? [ix0 - 1, g.c - hc, cx + hc, g.c + hc] : [cx - hc, g.c - hc, ix1 + 1, g.c + hc]);
        cor.push([cx - hc, Math.min(g.c, cz) - hc, cx + hc, Math.max(g.c, cz) + hc]);
      }
    }
    const hit = (r, c, m = 0) => r.x0 < c[2] + m && r.x1 > c[0] - m && r.z0 < c[3] + m && r.z1 > c[1] - m;
    for (const lot of plan) for (const c of cor) {
      if (!hit(lot, c)) continue;
      if (lot.face === 'n') lot.z1 = Math.min(lot.z1, c[1] - 0.4);
      else if (lot.face === 's') lot.z0 = Math.max(lot.z0, c[3] + 0.4);
      else if (lot.face === 'w') lot.x1 = Math.min(lot.x1, c[0] - 0.4);
      else lot.x0 = Math.max(lot.x0, c[2] + 0.4);
      if (lot.x1 - lot.x0 < 4.5 || lot.z1 - lot.z0 < 4.5) lot.dead = true;
    }
    for (const lot of plan) {
      if (lot.dead) continue;
      const h = building(gbB, lot.x0, lot.z0, lot.x1, lot.z1, fl(), decor, lot.face);
      const s = lot.face, a = lot.a, b = lot.b;
      if (s === 'n') addPoi((a + b) / 2, z0 + 2, Math.PI, { a, b, h }, s);
      else if (s === 's') addPoi((a + b) / 2, z1 - 2, 0, { a, b, h }, s);
      else if (s === 'w') addPoi(x0 + 2, (a + b) / 2, -Math.PI / 2, { a, b, h }, s);
      else addPoi(x1 - 2, (a + b) / 2, Math.PI / 2, { a, b, h }, s);
    }

    // avlu: arnavut kaldırımı zemin, küçük eski evler, çöp konteynerleri (koridorlar açık kalır)
    if (playable && gaps.length) {
      gbB.face([cx, curb + 0.012, cz], [1, 0, 0], [0, 0, -1], Dx / 2, Dz / 2, COBBLE, null);
      for (let k = 0; k < 30; k++) {
        const w = rr(4, 9), d = rr(4, 8);
        const r = { x0: rr(ix0 + 1, ix1 - 1 - w), z0: rr(iz0 + 1, iz1 - 1 - d) };
        r.x1 = r.x0 + w; r.z1 = r.z0 + d;
        if (plan.some(p => !p.dead && hit(r, [p.x0, p.z0, p.x1, p.z1], 1.2)) || cor.some(c => hit(r, c, 0.4))) continue;
        building(gbB, r.x0, r.z0, r.x1, r.z1, Math.floor(rr(0, 3)), true, null);
        plan.push({ ...r, face: 'x' });
      }
      for (let k = 0; k < 4; k++) {
        const r = { x0: rr(ix0 + 1, ix1 - 3), z0: rr(iz0 + 1, iz1 - 2) };
        r.x1 = r.x0 + 1.8; r.z1 = r.z0 + 1.1;
        if (plan.some(p => !p.dead && hit(r, [p.x0, p.z0, p.x1, p.z1], 0.3)) || cor.some(c => hit(r, c, -1.2))) continue;
        gbB.box(r.x0, curb, r.z0, r.x1, curb + 1.25, r.z1, rng() < 0.5 ? hexRgb('#3d6b45') : hexRgb('#6d7175'));
        addCollider(r.x0, r.z0, r.x1, r.z1, 1.4, 'bin');
        plan.push({ ...r, face: 'x' });
      }
      for (let k = 0; k < 14; k++) {
        const r = { x0: rr(ix0 + 2, ix1 - 7), z0: rr(iz0 + 2, iz1 - 7) };
        const vert = rng() < 0.5;
        r.x1 = r.x0 + (vert ? 2.2 : 4.8); r.z1 = r.z0 + (vert ? 4.8 : 2.2);
        if (plan.some(p => !p.dead && hit(r, [p.x0, p.z0, p.x1, p.z1], 0.6)) || cor.some(c => hit(r, c, -0.8))) continue;
        const px = (r.x0 + r.x1) / 2, pz = (r.z0 + r.z1) / 2;
        if (rng() < 0.55) {
          parked.push({ x: px, z: pz, h: vert ? (rng() < 0.5 ? 0 : Math.PI) : (rng() < 0.5 ? Math.PI / 2 : -Math.PI / 2), roll: 0, y: curb, dbl: false });
          addCollider(r.x0 + 0.15, r.z0 + 0.15, r.x1 - 0.15, r.z1 - 0.15, 1.5, 'car');
        } else treeSpots.push([px, pz, 0.8 + rng() * 0.5]);
        plan.push({ ...r, face: 'x' });
      }
    }
    return blk;
  }

  function buildMosque(gb, cx, cz) {
    const s = C.stone, l = C.lead;
    gb.box(cx - 13, curb, cz - 13, cx + 13, 12, cz + 13, s, { win: false });
    const m = new THREE.Matrix4();
    const dome = new THREE.SphereGeometry(10, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    gb.geom(dome, m.makeTranslation(cx, 12, cz), l);
    gb.geom(new THREE.CylinderGeometry(10.2, 10.2, 1.6, 18), m.makeTranslation(cx, 12.6, cz), s);
    const hd = new THREE.SphereGeometry(5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      gb.geom(hd, m.makeTranslation(cx + dx * 10, 11.5, cz + dz * 10), l);
    }
    gb.geom(new THREE.CylinderGeometry(0.15, 0.15, 3, 6), m.makeTranslation(cx, 23.5, cz), hexRgb('#d4af37'));
    const mi = new THREE.CylinderGeometry(1.1, 1.3, 36, 10);
    const bal = new THREE.CylinderGeometry(1.9, 1.9, 0.7, 10);
    const cone = new THREE.ConeGeometry(1.25, 7, 10);
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = cx + dx * 18, z = cz + dz * 18;
      gb.geom(mi, m.makeTranslation(x, curb + 18, z), s);
      gb.geom(bal, m.makeTranslation(x, 24, z), s);
      gb.geom(bal, m.makeTranslation(x, 31, z), s);
      gb.geom(cone, m.makeTranslation(x, curb + 36 + 3.5, z), l);
      addCollider(x - 1.4, z - 1.4, x + 1.4, z + 1.4);
    }
    // avlu duvarı
    gb.box(cx - 26, curb, cz - 26, cx + 26, curb + 1.2, cz - 25.4, s);
    gb.box(cx - 26, curb, cz + 25.4, cx + 26, curb + 1.2, cz + 26, s);
    addCollider(cx - 13, cz - 13, cx + 13, cz + 13);
  }

  function buildTower(gb, cx, cz) {
    const m = new THREE.Matrix4();
    gb.geom(new THREE.CylinderGeometry(6, 6.6, 36, 16), m.makeTranslation(cx, curb + 18, cz), hexRgb('#b8a68a'));
    gb.geom(new THREE.CylinderGeometry(6.8, 6.8, 1.2, 16), m.makeTranslation(cx, 34, cz), hexRgb('#cfc2a8'));
    gb.geom(new THREE.CylinderGeometry(6.1, 6.1, 4, 16), m.makeTranslation(cx, 37, cz), hexRgb('#3a3a40'));
    gb.geom(new THREE.ConeGeometry(6.6, 12, 16), m.makeTranslation(cx, 45, cz), hexRgb('#4a5560'));
    addCollider(cx - 6.2, cz - 6.2, cx + 6.2, cz + 6.2);
  }

  // üst geçit (motorla rampadan çıkılabilir)
  function buildFootbridge(gb, swap, roadC, along, RH) {
    const H = 5.6, hw = 2.2, L = 16, e = RH + 3.6;
    const W = (a, b) => swap ? [roadC + b, a] : [a, roadC + b];
    const rect = (a0, a1, b0, b1) => {
      const [xa, za] = W(a0, b0), [xb, zb] = W(a1, b1);
      return [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)];
    };
    const addZone = (a0, a1, b0, b1, hA0, hA1) => {
      const [x0, z0, x1, z1] = rect(a0, a1, b0, b1);
      // yükseklik a ekseni boyunca değişir
      zones.push({ x0, z0, x1, z1, axis: swap ? 'z' : 'x', h0: hA0, h1: hA1 });
    };
    // güverte (a sabit, b boyunca uzanır)
    addZone(along - hw, along + hw, -e, e, H, H);
    // rampalar
    addZone(along + hw, along + hw + L, -e, -RH - 0.4, H, curb);
    addZone(along - hw - L, along - hw, RH + 0.4, e, curb, H);
    bridges.push({ swap, roadC, along });

    const conc = C.concrete, rail = C.rail;
    const bx = (a0, a1, b0, b1, y0, y1, col) => { const [x0, z0, x1, z1] = rect(a0, a1, b0, b1); gb.box(x0, y0, z0, x1, y1, z1, col, { bottom: true }); };
    bx(along - hw, along + hw, -e, e, H - 0.5, H, conc);
    // korkuluklar
    bx(along - hw, along - hw + 0.12, -e, RH + 0.4, H, H + 1.1, rail);
    bx(along + hw - 0.12, along + hw, -RH - 0.4, e, H, H + 1.1, rail);
    bx(along - hw, along + hw, -e, -e + 0.12, H, H + 1.1, rail);
    bx(along - hw, along + hw, e - 0.12, e, H, H + 1.1, rail);
    // kolonlar
    for (const sb of [-1, 1]) for (const sa of [-1, 1]) {
      const a = along + sa * (hw - 0.4), b = sb * (RH + 0.8);
      bx(a - 0.35, a + 0.35, b - 0.35, b + 0.35, 0, H - 0.5, conc);
      const [x0, z0, x1, z1] = rect(a - 0.4, a + 0.4, b - 0.4, b + 0.4);
      addCollider(x0, z0, x1, z1, 3, 'pillar');
    }
    // eğik rampa yüzeyleri
    const ramp = (aLow, aHigh, b0, b1) => {
      const P = (a, b, y) => { const [x, z] = W(a, b); return [x, y, z]; };
      const pts = [P(aLow, b0, curb), P(aLow, b1, curb), P(aHigh, b1, H), P(aHigh, b0, H)];
      // yönü doğru olsun diye normali kontrol et
      const tryPts = pts;
      const n = (() => {
        const [a, b, c] = tryPts;
        return (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      })();
      gb.poly(n > 0 ? tryPts : tryPts.slice().reverse(), conc);
      const n2 = n > 0 ? tryPts.slice().reverse() : tryPts;
      // alt yüz
      gb.poly(n2.map(q => [q[0], q[1] - 0.35, q[2]]), conc);
      // yan korkuluklar
      for (const b of [b0, b1]) {
        const steps = 12;
        for (let s = 0; s < steps; s++) {
          const t0 = s / steps, t1 = (s + 1) / steps;
          const a0 = lerp(aLow, aHigh, t0), a1 = lerp(aLow, aHigh, t1);
          const y0 = lerp(curb, H, t0), y1 = lerp(curb, H, t1);
          const bb = b + (b === b0 ? 0.06 : -0.06);
          const [x0, z0, x1, z1] = rect(Math.min(a0, a1), Math.max(a0, a1), bb - 0.06, bb + 0.06);
          gb.box(x0, Math.min(y0, y1) + 0.9, z0, x1, Math.max(y0, y1) + 1.0, z1, rail);
        }
      }
      // destek ayakları
      for (const t of [0.45, 0.8]) {
        const a = lerp(aLow, aHigh, t), y = lerp(curb, H, t) - 0.35;
        const bm = (b0 + b1) / 2;
        const [x0, z0, x1, z1] = rect(a - 0.25, a + 0.25, bm - 0.25, bm + 0.25);
        gb.box(x0, 0, z0, x1, y, z1, conc);
      }
    };
    ramp(along + hw + L, along + hw, -e, -RH - 0.4);
    ramp(along - hw - L, along - hw, RH + 0.4, e);
  }

  // ---------- yol parçaları ----------
  // her parça: ax ('h' yatay yol / 'v' dikey yol), r (yol no), s (parça no), c (yol merkezi), a0-a1 (iki kavşak kenarı arası), cls
  function segments(open) {
    const out = [];
    for (let j = 0; j <= N; j++) for (let s = 0; s < N; s++) if (L.segOpen('h', j, s) === open) {
      const cls = L.clsH(j);
      out.push({ ax: 'h', r: j, s, c: Z(j), a0: X(s) + hwX(s), a1: X(s + 1) - hwX(s + 1), cls, hw: cls.hw });
    }
    for (let i = 0; i <= N; i++) for (let s = 0; s < N; s++) if (L.segOpen('v', i, s) === open) {
      const cls = L.clsV(i);
      out.push({ ax: 'v', r: i, s, c: X(i), a0: Z(s) + hwZ(s), a1: Z(s + 1) - hwZ(s + 1), cls, hw: cls.hw });
    }
    return out;
  }
  // parça koordinatı (a: yol boyunca, b: merkezden yanal) -> dünya
  const W2 = (sg, a, b) => sg.ax === 'h' ? [a, sg.c + b] : [sg.c + b, a];
  const rectW = (sg, a0, a1, b0, b1) => {
    const [xa, za] = W2(sg, a0, b0), [xb, zb] = W2(sg, a1, b1);
    return [Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb)];
  };
  const boxW = (gb, sg, a0, a1, b0, b1, y0, y1, col, o) => {
    const r = rectW(sg, Math.min(a0, a1), Math.max(a0, a1), Math.min(b0, b1), Math.max(b0, b1));
    gb.box(r[0], y0, r[1], r[2], y1, r[3], col, o);
    return r;
  };
  const _bm = new THREE.Matrix4(), _be = new THREE.Euler();
  function boxRot(gb, sg, a, b, y, la, h, lb, ang, col) {
    const g = sg.ax === 'h' ? new THREE.BoxGeometry(la, h, lb) : new THREE.BoxGeometry(lb, h, la);
    const [x, z] = W2(sg, a, b);
    _bm.makeRotationFromEuler(_be.set(sg.ax === 'h' ? 0 : -ang, 0, sg.ax === 'h' ? ang : 0));
    _bm.setPosition(x, y, z);
    gb.geom(g, _bm, col); g.dispose();
  }
  // trafik yönü: bu taraftaki araçlar a'yı artırarak mı ilerliyor?
  const movesUp = (sg, side) => sg.ax === 'h' ? side > 0 : side < 0;

  const closures = [];   // trafiğin geçemediği şerit parçaları (yol çalışması, çift sıra park)
  const bumps = [];      // kasisler (araçlar yavaşlar)
  const parked = [];     // park etmiş araçlar (çizimi Traffic yapar)
  const plazas = [];
  const clutterSpots = [];

  const HC = {
    red: hexRgb('#da6450'), white: hexRgb('#f4f1e8'), orange: hexRgb('#f0904f'), dirt: hexRgb('#a08060'), pit: hexRgb('#6f6257'),
    yellow: hexRgb('#eec660'), dark: hexRgb('#59625f'), jersey: hexRgb('#d6d1c6'), glass: hexRgb('#7896a0'), wood: hexRgb('#a88866'),
    pothole: hexRgb('#5d6c6d'), iron: hexRgb('#657270'), green: hexRgb('#74a07a'), grey: hexRgb('#9da3a3'),
  };
  const GOODS = ['#d23b2c', '#f2a516', '#6aa83a', '#e0d34a', '#8e3f9c', '#e2762a', '#c9b38a', '#3f7fbf'].map(hexRgb);

  function bollard(gb, x, z) {
    gb.box(x - 0.1, curb, z - 0.1, x + 0.1, curb + 0.9, z + 0.1, HC.iron);
    addCollider(x - 0.12, z - 0.12, x + 0.12, z + 0.12, 1.0, 'bollard');
  }

  // trafiğe kapalı yol parçası -> pazar / çarşı
  function buildBazaar(gb, sg) {
    const hw = sg.hw;
    const r = rectW(sg, sg.a0, sg.a1, -hw, hw);
    gb.box(r[0], 0, r[1], r[2], curb, r[3], C.side, { topCol: COBBLE });
    plazas.push({ x0: r[0], z0: r[1], x1: r[2], z1: r[3] });
    for (const side of [-1, 1]) {
      for (let a = sg.a0 + 3; a < sg.a1 - 5.5; a += rr(3.1, 4.2)) {
        if (rng() < 0.18) continue;
        const bo = side * (hw - 0.25), bi = side * (hw - 1.45);
        const rr0 = boxW(gb, sg, a, a + 2.6, bo, bi, curb, curb + 0.85, HC.wood);
        for (let k = 0; k < 3; k++) boxW(gb, sg, a + 0.12 + k * 0.82, a + 0.82 + k * 0.82, bo - side * 0.1, bi + side * 0.1, curb + 0.85, curb + 0.85 + rr(0.1, 0.32), GOODS[Math.floor(rng() * GOODS.length)]);
        for (const pa of [a + 0.05, a + 2.5]) boxW(gb, sg, pa, pa + 0.06, bo, bo - side * 0.06, curb, curb + 2.4, HC.iron);
        const ac = AWN_COLS[Math.floor(rng() * AWN_COLS.length)];
        const P = (aa, b, y) => { const [x, z] = W2(sg, aa, b); return [x, y, z]; };
        const pts = [P(a - 0.1, side * (hw - 0.15), curb + 2.45), P(a + 2.7, side * (hw - 0.15), curb + 2.45), P(a + 2.7, side * (hw - 2.1), curb + 2.1), P(a - 0.1, side * (hw - 2.1), curb + 2.1)];
        gb.poly(pts, ac); gb.poly(pts.slice().reverse(), ac);
        addCollider(rr0[0], rr0[1], rr0[2], rr0[3], 2.4, 'stall');
      }
    }
    for (let k = 0; k < 3; k++) {
      const a = rr(sg.a0 + 7, sg.a1 - 8), b = rr(-hw + 2.4, hw - 3.4);
      const cr = boxW(gb, sg, a, a + 1.0, b, b + 0.8, curb, curb + 0.75, HC.wood);
      boxW(gb, sg, a + 0.05, a + 0.95, b + 0.05, b + 0.75, curb + 0.75, curb + 0.9, GOODS[Math.floor(rng() * GOODS.length)]);
      addCollider(cr[0], cr[1], cr[2], cr[3], 1.0, 'crate');
    }
    for (const a of [sg.a0 + 0.5, sg.a1 - 0.5]) for (let b = -hw + 0.7; b <= hw - 0.6; b += 1.75) { const [x, z] = W2(sg, a, b); bollard(gb, x, z); }
  }

  function roadWorks(gb, sg, side) {
    const cl = sg.cls, lane = cl.lanes[1];
    const len = rr(14, 24);
    const a = rr(sg.a0 + 16, sg.a1 - 16 - len);
    const bIn = side * ((cl.lanes[0] + cl.lanes[1]) / 2 + 0.2), bOut = side * (cl.hw - 0.15);
    const up = movesUp(sg, side);
    const tA0 = up ? a - 8 : a + len, tA1 = up ? a : a + len + 8;   // koni dizisi (yaklaşma tarafı)
    closures.push({ ax: sg.ax, r: sg.r, side, lane, a0: Math.min(a, tA0), a1: Math.max(a + len, tA1), kind: 'works' });
    // su bariyerleri (kırmızı-beyaz)
    let k = 0;
    for (let t = a; t < a + len - 0.2; t += 1.25, k++) boxW(gb, sg, t, t + 1.15, bIn - side * 0.25, bIn + side * 0.25, 0, 0.82, k % 2 ? HC.white : HC.red);
    for (const t of [a, a + len - 0.5]) for (let b = 0; b < 3; b++) {
      const b0 = bIn + side * (0.3 + b * 1.15);
      if (Math.abs(b0) > Math.abs(bOut)) break;
      boxW(gb, sg, t, t + 0.5, b0, b0 + side * 1.05, 0, 0.82, b % 2 ? HC.red : HC.white);
    }
    // koniler
    for (let c = 0; c < 6; c++) {
      const t = c / 5, ca = up ? tA0 + t * 8 : tA1 - t * 8;
      const cb = lerp(bOut - side * 0.4, bIn, t);
      const [x, z] = W2(sg, ca, cb);
      const g = new THREE.ConeGeometry(0.2, 0.72, 8); g.translate(0, 0.36, 0);
      gb.geom(g, _bm.makeTranslation(x, 0, z), HC.orange); g.dispose();
      gb.box(x - 0.22, 0, z - 0.22, x + 0.22, 0.04, z + 0.22, HC.dark);
      addCollider(x - 0.15, z - 0.15, x + 0.15, z + 0.15, 0.7, 'cone');
    }
    // çukur, toprak yığını, iş makinesi
    const bm = (bIn + bOut) / 2;
    boxW(gb, sg, a + 2, a + len * 0.55, bm - 1.1, bm + 1.1, 0, 0.03, HC.pit);
    const [px, pz] = W2(sg, a + len * 0.72, bm);
    gb.poly([[px - 1.6, 0, pz - 1.4], [px + 1.6, 0, pz - 1.4], [px, 1.3, pz]], HC.dirt);
    gb.poly([[px + 1.6, 0, pz - 1.4], [px + 1.6, 0, pz + 1.4], [px, 1.3, pz]], HC.dirt);
    gb.poly([[px + 1.6, 0, pz + 1.4], [px - 1.6, 0, pz + 1.4], [px, 1.3, pz]], HC.dirt);
    gb.poly([[px - 1.6, 0, pz + 1.4], [px - 1.6, 0, pz - 1.4], [px, 1.3, pz]], HC.dirt);
    if (len > 17) {
      const ea = a + len * 0.35;
      boxW(gb, sg, ea - 1.5, ea + 1.5, bm - 1.05, bm - 0.65, 0, 0.6, HC.dark);
      boxW(gb, sg, ea - 1.5, ea + 1.5, bm + 0.65, bm + 1.05, 0, 0.6, HC.dark);
      boxW(gb, sg, ea - 1.3, ea + 1.3, bm - 1.0, bm + 1.0, 0.6, 1.5, HC.yellow);
      boxW(gb, sg, ea - 0.2, ea + 1.1, bm - 0.9, bm + 0.2, 1.5, 2.7, HC.yellow);
      boxW(gb, sg, ea + 0.05, ea + 1.12, bm - 0.85, bm + 0.15, 1.75, 2.5, HC.glass);
      const dir = up ? -1 : 1;
      boxRot(gb, sg, ea + dir * 1.9, bm + 0.4, 2.4, 2.6, 0.3, 0.3, dir * 0.55, HC.yellow);
      boxRot(gb, sg, ea + dir * 3.4, bm + 0.4, 1.4, 0.3, 2.0, 0.3, 0, HC.yellow);
      boxW(gb, sg, ea + dir * 3.2, ea + dir * 3.9, bm + 0.05, bm + 0.75, 0.15, 0.55, HC.dark);
    }
    // uyarı levhası
    const sa = up ? tA0 - 2 : tA1 + 2, sb = side * (cl.hw - 0.5);
    const [sx, sz] = W2(sg, sa, sb);
    gb.box(sx - 0.04, 0, sz - 0.04, sx + 0.04, 1.6, sz + 0.04, HC.grey);
    const P = (b, y) => { const [x, z] = W2(sg, sa, sb + b); return [x, y, z]; };
    const tri = [P(-0.45, 1.5), P(0.45, 1.5), P(0, 2.25)];
    gb.poly(tri, HC.red); gb.poly(tri.slice().reverse(), HC.red);
    const tri2 = [P(-0.3, 1.6), P(0.3, 1.6), P(0, 2.08)].map(p => { const q = p.slice(); if (sg.ax === 'h') q[0] += up ? -0.01 : 0.01; else q[2] += up ? -0.01 : 0.01; return q; });
    gb.poly(tri2, HC.white); gb.poly(tri2.slice().reverse(), HC.white);
    addCollider(sx - 0.1, sz - 0.1, sx + 0.1, sz + 0.1, 2.3, 'sign');
    // çalışma alanının tamamı engel
    const wr = rectW(sg, a, a + len, Math.min(bIn, bOut), Math.max(bIn, bOut));
    addCollider(wr[0], wr[1], wr[2], wr[3], 1.2, 'works');
  }

  function nearRestaurant(x, z, d) { return restaurants.some(r => Math.abs(r.x - x) < d && Math.abs(r.z - z) < d); }

  function buildHazards(scene) {
    const gb = new ChunkedGB(170);
    const segs = segments(true);
    for (const sg of segments(false)) buildBazaar(gb, sg);

    const sh = segs.slice();
    for (let k = sh.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [sh[k], sh[j]] = [sh[j], sh[k]]; }
    // yol çalışmaları
    let works = 0;
    for (const sg of sh) {
      if (works >= 14 || sg.cls.lanes.length < 2 || sg.a1 - sg.a0 < 60 || rng() < 0.45) continue;
      roadWorks(gb, sg, rng() < 0.5 ? 1 : -1); works++;
    }
    const blockedAt = (sg, side, a, pad) => closures.some(c => c.ax === sg.ax && c.r === sg.r && c.side === side && a > c.a0 - pad && a < c.a1 + pad);
    // çift sıra park (dörtlüleri yanan araçlar dış şeridi kapatır)
    let dbl = 0;
    for (const sg of sh) {
      if (dbl >= 18 || sg.cls.lanes.length < 2 || sg.a1 - sg.a0 < 40 || rng() < 0.4) continue;
      const side = rng() < 0.5 ? 1 : -1, lane = sg.cls.lanes[1];
      const a = rr(sg.a0 + 14, sg.a1 - 14);
      if (blockedAt(sg, side, a, 10)) continue;
      const up = movesUp(sg, side);
      const [x, z] = W2(sg, a, side * lane);
      const h = sg.ax === 'h' ? (up ? Math.PI / 2 : -Math.PI / 2) : (up ? 0 : Math.PI);
      parked.push({ x, z, h, roll: 0, y: 0, dbl: true });
      closures.push({ ax: sg.ax, r: sg.r, side, lane, a0: a - (up ? 9 : 3), a1: a + (up ? 3 : 9), kind: 'dbl' });
      const cr = rectW(sg, a - 2.2, a + 2.2, side * lane - 0.95, side * lane + 0.95);
      addCollider(cr[0], cr[1], cr[2], cr[3], 1.5, 'car');
      dbl++;
    }
    // kaldırıma yarı çıkmış park etmiş araçlar
    for (const sg of segs) {
      for (const side of [-1, 1]) {
        for (let a = sg.a0 + 11; a < sg.a1 - 11; a += rr(5.6, 13)) {
          if (rng() < 0.72) continue;
          const b = side * (sg.hw + 0.3);
          const [x, z] = W2(sg, a, b);
          if (blockedAt(sg, side, a, 4) || inZoneArea(x, z, 3) || nearRestaurant(x, z, 9)) continue;
          const up = rng() < 0.75 ? movesUp(sg, side) : !movesUp(sg, side);
          const h = sg.ax === 'h' ? (up ? Math.PI / 2 : -Math.PI / 2) : (up ? 0 : Math.PI);
          // kaldırım tarafı yukarıda kalacak şekilde hafif yatık
          const lx = Math.cos(h), lz = -Math.sin(h);
          const swx = sg.ax === 'h' ? 0 : side, swz = sg.ax === 'h' ? side : 0;
          parked.push({ x, z, h, roll: 0.085 * Math.sign(lx * swx + lz * swz), y: 0.09, dbl: false });
          const cr = rectW(sg, a - 2.25, a + 2.25, b - 0.95, b + 0.95);
          addCollider(cr[0], cr[1], cr[2], cr[3], 1.5, 'car');
          a += 4.5;
        }
      }
    }
    // bulvar ortası beton bariyer, caddelerde şerit dubaları
    for (const sg of segs) {
      const a0 = sg.a0 + 5, a1 = sg.a1 - 5;
      if (a1 <= a0) continue;
      if (sg.cls.median) {
        const r = boxW(gb, sg, a0, a1, -0.42, 0.42, 0, 0.35, HC.jersey);
        boxW(gb, sg, a0, a1, -0.2, 0.2, 0.35, 0.85, HC.jersey);
        boxW(gb, sg, a0 - 0.3, a0, -0.45, 0.45, 0, 0.9, HC.yellow);
        boxW(gb, sg, a1, a1 + 0.3, -0.45, 0.45, 0, 0.9, HC.yellow);
        addCollider(r[0], r[1], r[2], r[3], 1.1, 'barrier');
      } else if (sg.cls.lanes.length === 2 && rng() < 0.45) {
        let k = 0;
        for (let a = a0 + 1; a < a1; a += 2.6, k++) {
          const [x, z] = W2(sg, a, 0);
          gb.box(x - 0.06, 0, z - 0.06, x + 0.06, 0.85, z + 0.06, k % 2 ? HC.white : HC.yellow);
          addCollider(x - 0.08, z - 0.08, x + 0.08, z + 0.08, 0.9, 'post');
        }
      }
      // kasis (sokaklarda ve bazı caddelerde)
      if ((sg.cls.lanes.length === 1 ? rng() < 0.7 : rng() < 0.2) && sg.a1 - sg.a0 > 30) {
        const a = rr(sg.a0 + 12, sg.a1 - 12);
        let k = 0;
        for (let b = -sg.hw; b < sg.hw - 0.01; b += 0.75, k++) boxW(gb, sg, a, a + 0.7, b, Math.min(sg.hw, b + 0.75), 0, 0.06, k % 2 ? HC.dark : HC.yellow);
        const r = rectW(sg, a, a + 0.7, -sg.hw, sg.hw);
        addHazard(r[0], r[1], r[2], r[3], 'kasis');
        bumps.push({ ax: sg.ax, r: sg.r, a0: a, a1: a + 0.7 });
      }
      // çukurlar
      const np = Math.floor((sg.a1 - sg.a0) / 45 + rng() * 1.6);
      for (let k = 0; k < np; k++) {
        const a = rr(sg.a0 + 6, sg.a1 - 6), b = rr(-sg.hw + 0.8, sg.hw - 0.8);
        const [x, z] = W2(sg, a, b);
        if (closures.some(c => c.ax === sg.ax && c.r === sg.r && a > c.a0 && a < c.a1)) continue;
        const rx = rr(0.45, 0.85), rz = rr(0.4, 0.75), pts = [];
        for (let t = 0; t < 9; t++) { const ang = -t / 9 * Math.PI * 2, j = rr(0.75, 1.1); pts.push([x + Math.cos(ang) * rx * j, 0.025, z + Math.sin(ang) * rz * j]); }
        gb.poly(pts, HC.pothole);
        addHazard(x - rx * 0.8, z - rz * 0.8, x + rx * 0.8, z + rz * 0.8, 'pothole');
      }
    }
    // kaldırım: köşe babaları ve ıvır zıvır (çöp kutusu, elektrik panosu, simit arabası, büfe)
    for (const blk of blocks) {
      if (!blk.playable || blk.type !== 'city') continue;
      const corners = [[blk.x0, blk.z0, 1, 1], [blk.x1, blk.z0, -1, 1], [blk.x1, blk.z1, -1, -1], [blk.x0, blk.z1, 1, -1]];
      for (const [cx, cz, sx, sz] of corners) {
        for (let k = 0; k < 3; k++) {
          const d = 4.6 + k * 1.6;
          bollard(gb, cx + sx * d, cz + sz * 0.35);
          bollard(gb, cx + sx * 0.35, cz + sz * d);
        }
      }
    }
    for (const [x, z, alongX] of clutterSpots) {
      if (inZoneArea(x, z, 1.5) || nearRestaurant(x, z, 5) || parked.some(p => Math.abs(p.x - x) < 3.4 && Math.abs(p.z - z) < 3.4)) continue;
      const t = rng();
      const B = (w, d, h, col, kind) => {
        const hx = alongX ? w / 2 : d / 2, hz = alongX ? d / 2 : w / 2;
        gb.box(x - hx, curb, z - hz, x + hx, curb + h, z + hz, col);
        addCollider(x - hx, z - hz, x + hx, z + hz, h + 0.2, kind);
        return [hx, hz];
      };
      if (t < 0.3) B(0.55, 0.55, 1.0, rng() < 0.5 ? HC.green : HC.grey, 'bin');
      else if (t < 0.5) B(0.9, 0.45, 1.35, hexRgb('#9aa0a6'), 'box');
      else if (t < 0.7) {
        const [hx, hz] = B(1.4, 0.8, 0.9, hexRgb('#b3261e'), 'cart');
        gb.box(x - hx + 0.1, curb + 0.9, z - hz + 0.1, x + hx - 0.1, curb + 1.5, z + hz - 0.1, hexRgb('#d9c08a'));
      } else if (t < 0.82) {
        const [hx, hz] = B(2.0, 1.8, 2.5, hexRgb('#2f5f8a'), 'kiosk');
        gb.box(x - hx - 0.25, curb + 2.5, z - hz - 0.25, x + hx + 0.25, curb + 2.65, z + hz + 0.25, HC.red);
      } else {
        const [hx, hz] = B(1.6, 0.5, 0.45, HC.wood, 'bench');
      }
    }

    gb.addTo(scene, staticMat);
  }

  function build(scene) {
    staticMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: makeWindowTexture() });
    const ground = new GeoBuilder();
    const ext = CFG.half + cell;
    // asfalt zemin
    ground.face([(-ext - 20 + CFG.seaX) / 2, 0, 0], [1, 0, 0], [0, 0, -1], (CFG.seaX + ext + 20) / 2, ext + 20, C.asphalt, null);

    // bloklar
    const specials = { '2,5': 'mosque', '5,2': 'tower', '6,6': 'park', '1,2': 'park', '4,4': 'park' };
    for (let bi = -1; bi < N; bi++) {
      for (let bj = -1; bj <= N; bj++) {
        const playable = bi >= 0 && bi < N && bj >= 0 && bj < N;
        const type = specials[bi + ',' + bj] || 'city';
        const gbB = new GeoBuilder();
        const blk = genBlock(bi, bj, gbB, playable, type);
        // kaldırım levhası
        ground.box(blk.x0, 0, blk.z0, blk.x1, curb, blk.z1, C.side, { topCol: C.side });
        if (type === 'mosque') buildMosque(gbB, (blk.x0 + blk.x1) / 2, (blk.z0 + blk.z1) / 2);
        if (type === 'tower') buildTower(gbB, (blk.x0 + blk.x1) / 2, (blk.z0 + blk.z1) / 2);
        if (!gbB.empty) {
          const mesh = new THREE.Mesh(gbB.build(), staticMat);
          mesh.matrixAutoUpdate = false;
          mesh.castShadow = true; mesh.receiveShadow = true;
          scene.add(mesh);
        }
        // sokak ağaçları, lambalar ve kaldırım eşyaları
        if (playable && type === 'city') {
          const spots = [];
          for (let x = blk.x0 + 14; x < blk.x1 - 12; x += 11) { spots.push([x, blk.z0 + 0.9, true]); spots.push([x, blk.z1 - 0.9, true]); }
          for (let z = blk.z0 + 14; z < blk.z1 - 12; z += 11) { spots.push([blk.x0 + 0.9, z, false]); spots.push([blk.x1 - 0.9, z, false]); }
          spots.forEach(s => {
            const r = rng();
            if (r < 0.32) treeSpots.push([s[0], s[1], 0.75 + rng() * 0.4]);
            else if (r < 0.5) lampSpots.push(s);
            else if (r < 0.88) clutterSpots.push(s);
          });
        }
      }
    }
    // sahil şeridi (doğu)
    const px0 = X(N) + hwX(N);
    ground.box(px0, 0, -ext, CFG.seaX, curb, ext, C.side, { topCol: hexRgb('#b3a58e') });
    ground.box(CFG.seaX - 0.4, curb, -ext, CFG.seaX, curb + 1.0, ext, C.rail);
    for (let z = -CFG.half; z < CFG.half; z += 16) treeSpots.push([px0 + 10, z + 4, 1.0]);
    ground.box(CFG.seaX, -3, -ext, CFG.seaX + 0.8, curb, ext, hexRgb('#777b7f'));

    // yol çizgileri, yaya geçitleri, dur çizgileri
    const mk = (x0, z0, x1, z1, col = C.white) => ground.face([(x0 + x1) / 2, 0.02, (z0 + z1) / 2], [1, 0, 0], [0, 0, -1], (x1 - x0) / 2, (z1 - z0) / 2, col, null);
    const mkS = (sg, a0, a1, b0, b1, col) => { const r = rectW(sg, a0, a1, b0, b1); mk(r[0], r[1], r[2], r[3], col); };
    for (const sg of segments(true)) {
      const a0 = sg.a0 + 4.5, a1 = sg.a1 - 4.5, cl = sg.cls;
      if (a1 <= a0) continue;
      if (cl.median) { mkS(sg, a0, a1, -0.75, -0.6, C.yellow); mkS(sg, a0, a1, 0.6, 0.75, C.yellow); }
      else if (cl.lanes.length === 2) { mkS(sg, a0, a1, -0.22, -0.08); mkS(sg, a0, a1, 0.08, 0.22); }
      else for (let a = a0; a < a1 - 2; a += 4.5) mkS(sg, a, a + 2.2, -0.08, 0.08);
      if (cl.lanes.length === 2) {
        const m = (cl.lanes[0] + cl.lanes[1]) / 2;
        for (let a = a0; a < a1 - 3; a += 6) { mkS(sg, a, a + 3, m - 0.1, m + 0.1); mkS(sg, a, a + 3, -m - 0.1, -m + 0.1); }
      }
      mkS(sg, a0, a1, cl.hw - 0.4, cl.hw - 0.28); mkS(sg, a0, a1, -cl.hw + 0.28, -cl.hw + 0.4);
    }
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const nx = X(i), nz = Z(j), hx = hwX(i), hz = hwZ(j);
      if (i < N && L.segOpen('h', j, i)) { for (let b = -hz + 0.6; b < hz - 0.5; b += 1.3) mk(nx + hx + 0.6, nz + b, nx + hx + 3.4, nz + b + 0.65); mk(nx + hx + 4.0, nz - hz, nx + hx + 4.4, nz); }
      if (i > 0 && L.segOpen('h', j, i - 1)) { for (let b = -hz + 0.6; b < hz - 0.5; b += 1.3) mk(nx - hx - 3.4, nz + b, nx - hx - 0.6, nz + b + 0.65); mk(nx - hx - 4.4, nz, nx - hx - 4.0, nz + hz); }
      if (j < N && L.segOpen('v', i, j)) { for (let b = -hx + 0.6; b < hx - 0.5; b += 1.3) mk(nx + b, nz + hz + 0.6, nx + b + 0.65, nz + hz + 3.4); mk(nx, nz + hz + 4.0, nx + hx, nz + hz + 4.4); }
      if (j > 0 && L.segOpen('v', i, j - 1)) { for (let b = -hx + 0.6; b < hx - 0.5; b += 1.3) mk(nx + b, nz - hz - 3.4, nx + b + 0.65, nz - hz - 0.6); mk(nx - hx, nz - hz - 4.4, nx, nz - hz - 4.0); }
    }

    // üst geçitler (geniş yollarda)
    const fb = new GeoBuilder();
    const midS = (arr, s) => (arr[s] + arr[s + 1]) / 2;
    const fbList = [[false, 3, 1], [false, 3, 5], [true, 4, 2], [true, 4, 6], [false, 6, 3], [true, 1, 4], [true, 7, 1], [false, 1, 6]];
    for (const [swap, r, s] of fbList) {
      const cls = swap ? L.clsV(r) : L.clsH(r);
      const open = swap ? L.segOpen('v', r, s) : L.segOpen('h', r, s);
      const segLen = swap ? (Z(s + 1) - hwZ(s + 1)) - (Z(s) + hwZ(s)) : (X(s + 1) - hwX(s + 1)) - (X(s) + hwX(s));
      if (!open || cls.lanes.length < 2 || segLen < 50) continue;
      buildFootbridge(fb, swap, swap ? X(r) : Z(r), swap ? midS(L.zs, s) : midS(L.xs, s), cls.hw);
    }
    const fbMesh = new THREE.Mesh(fb.build(), staticMat);
    fbMesh.castShadow = true; fbMesh.receiveShadow = true;
    scene.add(fbMesh);

    pickRestaurants(scene);
    buildHazards(scene);

    const gMesh = new THREE.Mesh(ground.build(), staticMat);
    gMesh.receiveShadow = true;
    gMesh.matrixAutoUpdate = false;
    scene.add(gMesh);

    buildTrees(scene);
    buildSea(scene);
  }

  function inZoneArea(x, z, pad) {
    return zones.some(zn => x > zn.x0 - pad && x < zn.x1 + pad && z > zn.z0 - pad && z < zn.z1 + pad);
  }
  const nearParked = (x, z) => parked.some(p => Math.abs(p.x - x) < 3.2 && Math.abs(p.z - z) < 3.2);

  function mergeSimple(gs) {
    const pos = [], nor = [];
    for (const g of gs) { const n = g.index ? g.toNonIndexed() : g; pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    return out;
  }

  function buildTrees(scene) {
    const spots = treeSpots.filter(s => !inZoneArea(s[0], s[1], 1.5) && !nearParked(s[0], s[1]));
    const trunkG = new THREE.CylinderGeometry(0.16, 0.22, 2.6, 6); trunkG.translate(0, 1.3, 0);
    // yumuşak, bulut gibi kabarık taç: üç küre birleşir, kademeli ışıkla anime ağacı gibi görünür
    const lobes = [[0, 3.9, 0, 1.75], [0.95, 3.35, 0.35, 1.25], [-0.8, 3.45, -0.45, 1.3], [0.2, 4.9, -0.2, 1.15]].map(([x, y, z, r]) => {
      // az üçgenli küre, ama normaller küresel: kademeli ışıkta yumuşak ve yuvarlak görünür
      const g = new THREE.IcosahedronGeometry(r, 0);
      const p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)) || 1; n.setXYZ(i, p.getX(i) / l, p.getY(i) / l, p.getZ(i) / l); }
      g.translate(x, y, z); return g;
    });
    const crownG = THREE.BufferGeometryUtils ? THREE.BufferGeometryUtils.mergeGeometries(lobes) : mergeSimple(lobes);
    const trunk = new THREE.InstancedMesh(trunkG, new THREE.MeshLambertMaterial({ color: 0x8a6f58 }), spots.length);
    const crown = new THREE.InstancedMesh(crownG, new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    spots.forEach((t, k) => {
      const sc = t[2];
      p.set(t[0], curb, t[1]); s.set(sc, sc, sc);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6.28);
      m.compose(p, q, s);
      trunk.setMatrixAt(k, m); crown.setMatrixAt(k, m);
      col.setHSL(0.25 + rng() * 0.07, 0.42 + rng() * 0.18, 0.34 + rng() * 0.1);
      crown.setColorAt(k, col);
      addCollider(t[0] - 0.3, t[1] - 0.3, t[0] + 0.3, t[1] + 0.3, 999, 'tree');
    });
    trunk.castShadow = crown.castShadow = true;
    scene.add(trunk, crown);

    const lamps = lampSpots.filter(s => !inZoneArea(s[0], s[1], 1.5) && !nearParked(s[0], s[1]));
    const poleG = new THREE.CylinderGeometry(0.08, 0.1, 6, 5); poleG.translate(0, 3, 0);
    const pole = new THREE.InstancedMesh(poleG, new THREE.MeshLambertMaterial({ color: 0x6a7674 }), lamps.length);
    const headG = new THREE.BoxGeometry(0.4, 0.2, 1.2); headG.translate(0, 6, 0);
    const head = new THREE.InstancedMesh(headG, new THREE.MeshBasicMaterial({ color: 0xf6ecd2 }), lamps.length);
    lamps.forEach((l, k) => {
      p.set(l[0], curb, l[1]); s.set(1, 1, 1); q.identity();
      m.compose(p, q, s); pole.setMatrixAt(k, m); head.setMatrixAt(k, m);
      addCollider(l[0] - 0.15, l[1] - 0.15, l[0] + 0.15, l[1] + 0.15, 999, 'lamp');
    });
    scene.add(pole, head);
  }

  let ferries = [];
  function buildSea(scene) {
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(2400, 3000, 60, 75), new THREE.MeshLambertMaterial({ color: 0x5fb3ad }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(CFG.seaX + 1200, -0.6, 0);
    scene.add(sea);
    // karşı yaka
    const gb = new GeoBuilder();
    gb.seg = 60;   // uzak kıyı: kaba bölme yeter
    const r2 = makeRng(1923);
    gb.box(780, -0.6, -1400, 1400, 8, 1400, hexRgb('#6b7d4f'));
    for (let z = -900; z < 900; z += 18) {
      const h = 6 + r2() * 22, w = 10 + r2() * 8;
      gb.box(790 + r2() * 30, 8, z, 790 + r2() * 30 + w, 8 + h, z + w, hexRgb(PALETTE[Math.floor(r2() * PALETTE.length)]), { win: true });
    }
    // köprü (dekor)
    const bz = -560;
    for (const tx of [470, 720]) {
      gb.box(tx - 2, -0.6, bz - 14, tx + 2, 110, bz - 10, hexRgb('#c9ccd0'));
      gb.box(tx - 2, -0.6, bz + 10, tx + 2, 110, bz + 14, hexRgb('#c9ccd0'));
      gb.box(tx - 2, 100, bz - 14, tx + 2, 104, bz + 14, hexRgb('#c9ccd0'));
    }
    gb.box(CFG.seaX, 38, bz - 12, 790, 42, bz + 12, hexRgb('#b7babd'), { bottom: true });
    const bm = new THREE.Mesh(gb.build(), staticMat);
    scene.add(bm);
    const cableMat = new THREE.LineBasicMaterial({ color: 0xd0d0d0 });
    for (const side of [-12, 12]) {
      const pts = [];
      for (let k = 0; k <= 40; k++) {
        const x = CFG.seaX + (790 - CFG.seaX) * k / 40;
        const t = (x - 595) / 125;
        const y = Math.min(108, 44 + 64 * Math.min(1, t * t));
        pts.push(new THREE.Vector3(x, y, bz + side));
      }
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    }
    // vapurlar
    const fg = new GeoBuilder();
    fg.box(-14, 0, -4, 14, 3, 4, hexRgb('#f4f4f0'), { bottom: true });
    fg.box(-10, 3, -3.5, 10, 6, 3.5, hexRgb('#e8e8e0'));
    fg.box(-1.2, 6, -1.2, 1.2, 9, 1.2, hexRgb('#e8d050'));
    fg.box(-1.25, 8, -1.25, 1.25, 9, 1.25, hexRgb('#222'));
    const fgeo = fg.build();
    for (let k = 0; k < 3; k++) {
      const f = new THREE.Mesh(fgeo, staticMat);
      f.position.set(565 + k * 85, -0.4, -800 + k * 600);
      f.rotation.y = Math.PI / 2;
      f.userData.speed = (k % 2 ? -1 : 1) * (6 + k);
      scene.add(f); ferries.push(f);
    }
    buildPromenade(scene);
    buildMaidenTower(scene);
    buildGulls(scene);
  }

  // ---------- sahil yolu: banklar, fenerler, simitçi, balıkçılar ----------
  function buildPromenade(scene) {
    const gb = new GeoBuilder();
    const r = makeRng(777);
    const sx = CFG.seaX, ext = CFG.half + 40;
    const wood = hexRgb('#b9875a'), iron = hexRgb('#4f6266'), lampC = hexRgb('#f6ecd2'), red = hexRgb('#c95a48'), cream = hexRgb('#f3ead6');
    // korkuluk dikmeleri
    for (let z = -ext; z < ext; z += 3) gb.box(sx - 0.35, curb, z - 0.06, sx - 0.2, curb + 1.0, z + 0.06, C.rail);
    for (let z = -CFG.half + 6; z < CFG.half; z += 22) {
      // denize bakan bank
      const bx = sx - 3.2;
      gb.box(bx - 0.25, curb + 0.42, z - 1.2, bx + 0.25, curb + 0.5, z + 1.2, wood);
      gb.box(bx - 0.32, curb + 0.5, z - 1.2, bx - 0.24, curb + 0.95, z + 1.2, wood);
      gb.box(bx - 0.2, curb, z - 1.1, bx + 0.2, curb + 0.42, z - 0.95, iron);
      gb.box(bx - 0.2, curb, z + 0.95, bx + 0.2, curb + 0.42, z + 1.1, iron);
      addCollider(bx - 0.4, z - 1.25, bx + 0.4, z + 1.25, 999, 'bench');
      // klasik sahil feneri
      const lz = z + 11, lx = sx - 1.1;
      gb.box(lx - 0.09, curb, lz - 0.09, lx + 0.09, curb + 4.2, lz + 0.09, iron);
      gb.box(lx - 0.2, curb, lz - 0.2, lx + 0.2, curb + 0.5, lz + 0.2, iron);
      gb.box(lx - 0.22, curb + 4.2, lz - 0.22, lx + 0.22, curb + 4.8, lz + 0.22, lampC);
      gb.box(lx - 0.28, curb + 4.8, lz - 0.28, lx + 0.28, curb + 4.92, lz + 0.28, iron);
      addCollider(lx - 0.15, lz - 0.15, lx + 0.15, lz + 0.15, 999, 'lamp');
      // ara ara balıkçı (oltasıyla korkuluğa yaslanmış)
      if (r() < 0.45) {
        const fz = z + 5 + r() * 4, fx = sx - 0.8;
        const coat = hexRgb(['#6f8a6a', '#7a6a58', '#5f7690', '#8a5f55'][Math.floor(r() * 4)]);
        gb.box(fx - 0.18, curb, fz - 0.14, fx + 0.18, curb + 0.85, fz + 0.14, hexRgb('#4b5560'));
        gb.box(fx - 0.22, curb + 0.85, fz - 0.2, fx + 0.22, curb + 1.5, fz + 0.2, coat);
        gb.box(fx - 0.13, curb + 1.5, fz - 0.13, fx + 0.13, curb + 1.78, fz + 0.13, hexRgb('#e0ac85'));
        gb.box(fx - 0.16, curb + 1.76, fz - 0.16, fx + 0.16, curb + 1.86, fz + 0.16, hexRgb('#3e4a52'));
        // olta
        const rod = new THREE.CylinderGeometry(0.015, 0.025, 4.2, 4);
        rod.rotateZ(-1.0); rod.translate(fx + 1.75, curb + 2.4, fz);
        gb.geom(rod, null, hexRgb('#3a3a36'));
        gb.box(fx - 0.15, curb, fz + 0.3, fx + 0.15, curb + 0.3, fz + 0.6, hexRgb('#d8cfa8'));   // kova
        addCollider(fx - 0.3, fz - 0.3, fx + 0.3, fz + 0.6, 999, 'ped');
      }
      // simitçi arabası
      if (r() < 0.25) {
        const cx = sx - 7, cz = z + 15;
        gb.box(cx - 0.6, curb + 0.7, cz - 0.9, cx + 0.6, curb + 1.25, cz + 0.9, red);
        gb.box(cx - 0.55, curb + 1.25, cz - 0.85, cx + 0.55, curb + 1.75, cz + 0.85, hexRgb('#e9e4d6'));
        gb.box(cx - 0.5, curb + 1.3, cz - 0.8, cx + 0.5, curb + 1.45, cz + 0.8, hexRgb('#c98f4c'));
        gb.box(cx - 0.7, curb + 1.75, cz - 1.0, cx + 0.7, curb + 1.85, cz + 1.0, red);
        for (const ww of [-0.7, 0.7]) gb.box(cx - 0.65, curb, cz + ww - 0.2, cx + 0.65, curb + 0.55, cz + ww + 0.2, iron);
        gb.box(cx + 0.9, curb, cz - 0.18, cx + 1.25, curb + 0.9, cz + 0.18, hexRgb('#4b5560'));
        gb.box(cx + 0.85, curb + 0.9, cz - 0.22, cx + 1.3, curb + 1.55, cz + 0.22, cream);
        gb.box(cx + 0.95, curb + 1.55, cz - 0.13, cx + 1.2, curb + 1.82, cz + 0.13, hexRgb('#e0ac85'));
        addCollider(cx - 0.8, cz - 1.1, cx + 1.4, cz + 1.1, 999, 'cart');
      }
    }
    const m = new THREE.Mesh(gb.build(), staticMat);
    m.castShadow = true;
    scene.add(m);
  }

  // ---------- Kız Kulesi: denizin ortasında, kayalık adacıkta ----------
  let towerLamp = null, towerFlag = null, flagBase = null;
  const TOWER = { x: CFG.seaX + 105, z: 40 };
  function buildMaidenTower(scene) {
    const gb = new GeoBuilder();
    gb.seg = 1000;
    const r = makeRng(1110);
    const TX = TOWER.x, TZ = TOWER.z, W = -0.6;
    const rock = [hexRgb('#8f8878'), hexRgb('#a39b88'), hexRgb('#7d786c')];
    const stone = hexRgb('#ebe4d2'), stoneD = hexRgb('#cfc5ae'), white = hexRgb('#f7f3ea'), lead = hexRgb('#7f9298'), dark = hexRgb('#3d4f55'), glass = hexRgb('#a8d4d2');
    const add = (g, col) => { gb.geom(g, null, col); g.dispose(); };
    // kayalar
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2 + r() * 0.3, d = 13 + r() * 6;
      const g = new THREE.DodecahedronGeometry(2.4 + r() * 2.2, 0);
      g.scale(1.3, 0.55 + r() * 0.35, 1.1); g.rotateY(r() * 6);
      g.translate(TX + Math.cos(a) * d, W + 0.3, TZ + Math.sin(a) * d * 0.8);
      add(g, rock[k % 3]);
    }
    // taş rıhtım / platform
    gb.box(TX - 15, W - 1, TZ - 11, TX + 15, 1.6, TZ + 11, stoneD);
    gb.box(TX - 15.2, 1.6, TZ - 11.2, TX + 15.2, 2.3, TZ - 10.6, stone);
    gb.box(TX - 15.2, 1.6, TZ + 10.6, TX + 15.2, 2.3, TZ + 11.2, stone);
    gb.box(TX - 15.2, 1.6, TZ - 11.2, TX - 14.6, 2.3, TZ + 11.2, stone);
    gb.box(TX + 14.6, 1.6, TZ - 11.2, TX + 15.2, 2.3, TZ + 11.2, stone);
    // iskele (kıyıya bakan batı tarafı)
    gb.box(TX - 24, 0.6, TZ - 2, TX - 15, 1.1, TZ + 2, hexRgb('#b9875a'));
    for (const pz of [-1.8, 1.8]) for (let px = -23; px <= -16; px += 3.5) gb.box(TX + px - 0.2, W - 1, TZ + pz - 0.2, TX + px + 0.2, 1.1, TZ + pz + 0.2, hexRgb('#7d5f45'));
    // ana bina (iki katlı, beyaz, kurşun çatılı)
    const bx0 = TX - 12, bx1 = TX + 1, bz0 = TZ - 7, bz1 = TZ + 7;
    gb.box(bx0, 1.6, bz0, bx1, 8.4, bz1, white, { topCol: lead });
    gb.box(bx0 - 0.3, 4.8, bz0 - 0.3, bx1 + 0.3, 5.2, bz1 + 0.3, stoneD);
    const roof = new THREE.ConeGeometry(1, 1, 4, 1); roof.rotateY(Math.PI / 4);
    roof.scale((bx1 - bx0) * 0.74, 3.2, (bz1 - bz0) * 0.74); roof.translate((bx0 + bx1) / 2, 8.4 + 1.6, TZ);
    add(roof, lead);
    // pencereler (kemerli görünüm için iki parça)
    for (let k = 0; k < 4; k++) {
      const x = bx0 + 2 + k * 3;
      for (const y of [2.8, 6.0]) {
        for (const [z, s] of [[bz0 - 0.05, -1], [bz1 + 0.05, 1]]) {
          gb.box(x - 0.55, y, Math.min(z, z + s * 0.05), x + 0.55, y + 1.7, Math.max(z, z + s * 0.05), dark);
        }
      }
    }
    for (const z of [TZ - 3.5, TZ, TZ + 3.5]) for (const y of [2.8, 6.0]) gb.box(bx0 - 0.08, y, z - 0.55, bx0 - 0.02, y + 1.7, z + 0.55, dark);
    // kule: kare gövde
    const kx = TX + 6, kz = TZ;
    gb.box(kx - 3.6, 1.6, kz - 3.6, kx + 3.6, 13, kz + 3.6, white, { topCol: stoneD });
    gb.box(kx - 3.9, 12.6, kz - 3.9, kx + 3.9, 13.3, kz + 3.9, stoneD);
    for (const y of [4.5, 9]) for (const [dx, dz, sx2, sz2] of [[0, -3.65, 0.5, 0.06], [0, 3.65, 0.5, 0.06], [-3.65, 0, 0.06, 0.5], [3.65, 0, 0.06, 0.5]])
      gb.box(kx + dx - sx2, y, kz + dz - sz2, kx + dx + sx2, y + 1.8, kz + dz + sz2, dark);
    // sekizgen gövde
    const oct = new THREE.CylinderGeometry(2.7, 2.9, 7, 8); oct.translate(kx, 13.3 + 3.5, kz); add(oct, white);
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) / 8 * Math.PI * 2;
      const w = new THREE.BoxGeometry(0.6, 1.6, 0.1); w.rotateY(-a + Math.PI / 2);
      w.translate(kx + Math.cos(a) * 2.78, 17.2, kz + Math.sin(a) * 2.78); add(w, dark);
    }
    // balkon
    const bal = new THREE.CylinderGeometry(3.7, 3.4, 0.45, 16); bal.translate(kx, 20.5, kz); add(bal, stoneD);
    const rail = new THREE.CylinderGeometry(3.6, 3.6, 0.9, 16, 1, true); rail.translate(kx, 21.2, kz); add(rail, hexRgb('#5f7074'));
    // fener odası (cam) ve kubbe
    const lan = new THREE.CylinderGeometry(1.8, 1.8, 2.6, 8); lan.translate(kx, 22, kz); add(lan, glass);
    const cap = new THREE.CylinderGeometry(2.3, 2.3, 0.35, 8); cap.translate(kx, 23.4, kz); add(cap, lead);
    const spire = new THREE.ConeGeometry(2.1, 6.2, 8); spire.translate(kx, 23.55 + 3.1, kz); add(spire, lead);
    const fin = new THREE.CylinderGeometry(0.06, 0.06, 1.6, 4); fin.translate(kx, 30.4, kz); add(fin, hexRgb('#c9a84a'));
    const ball = new THREE.SphereGeometry(0.22, 6, 4); ball.translate(kx, 31.2, kz); add(ball, hexRgb('#c9a84a'));
    // bayrak direği
    const pole = new THREE.CylinderGeometry(0.06, 0.08, 6, 5); pole.translate(TX - 13.5, 1.6 + 3, TZ - 9.5); add(pole, hexRgb('#e6e3dc'));
    const m = new THREE.Mesh(gb.build(), staticMat);
    m.castShadow = true;
    scene.add(m);
    // fener ışığı (yanıp söner)
    towerLamp = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), new THREE.MeshBasicMaterial({ color: 0xfff2b0 }));
    towerLamp.position.set(kx, 22, kz);
    scene.add(towerLamp);
    // dalgalanan bayrak
    const cv = document.createElement('canvas'); cv.width = 192; cv.height = 128;
    const g2 = cv.getContext('2d');
    g2.fillStyle = '#d9473f'; g2.fillRect(0, 0, 192, 128);
    g2.fillStyle = '#fff'; g2.beginPath(); g2.arc(70, 64, 32, 0, 7); g2.fill();
    g2.fillStyle = '#d9473f'; g2.beginPath(); g2.arc(78, 64, 26, 0, 7); g2.fill();
    g2.fillStyle = '#fff'; g2.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5 + Math.PI / 2, rr = k % 2 ? 6 : 15; g2.lineTo(116 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); }
    g2.fill();
    const fg = new THREE.PlaneGeometry(2.7, 1.8, 10, 1); fg.translate(1.35, 0, 0);
    towerFlag = new THREE.Mesh(fg, new THREE.MeshLambertMaterial({ map: srgb(new THREE.CanvasTexture(cv)), side: THREE.DoubleSide }));
    towerFlag.position.set(TX - 13.5, 6.6, TZ - 9.5);
    flagBase = fg.attributes.position.array.slice();
    scene.add(towerFlag);
  }

  // ---------- martılar ----------
  let gullMesh = null;
  const gulls = [];
  let gullCallT = 3;
  function buildGulls(scene) {
    const gb = new GeoBuilder();
    const wh = hexRgb('#fbfaf5'), gr = hexRgb('#aeb9bd'), tip = hexRgb('#3d474b'), beak = hexRgb('#e8b040');
    gb.box(-0.09, -0.07, -0.32, 0.09, 0.07, 0.3, wh);
    gb.box(-0.05, -0.02, 0.3, 0.05, 0.03, 0.42, beak);
    // kanatlar: köke yakın düz, uçları yukarı (y ölçeğiyle çırpılır)
    const wing = (sgn) => {
      const g = new THREE.BufferGeometry();
      const v = [0, 0, 0.12, sgn * 0.55, 0.1, 0.05, 0, 0, -0.14, sgn * 0.55, 0.1, 0.05, sgn * 0.55, 0.1, -0.12, 0, 0, -0.14,
        sgn * 0.55, 0.1, 0.05, sgn * 0.95, 0.32, -0.08, sgn * 0.55, 0.1, -0.12];
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
      return g;
    };
    for (const sg of [-1, 1]) {
      const g = wing(sg);
      const p = g.attributes.position.array, n = g.attributes.normal.array;
      for (let i = 0; i < p.length / 3; i++) gb._v(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], 0, 1, 0, 0, 0, i >= 6 ? tip : gr);
    }
    gullMesh = new THREE.InstancedMesh(gb.build(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 64);
    gullMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    gullMesh.frustumCulled = false;
    scene.add(gullMesh);
    const r = makeRng(99);
    // uçanlar: sahil boyunca ve Kız Kulesi çevresinde daireler çizer
    for (let k = 0; k < 40; k++) {
      const atTower = k < 12;
      gulls.push({
        fly: true, cx: atTower ? TOWER.x + (r() - 0.5) * 20 : CFG.seaX + (r() - 0.3) * 60, cz: atTower ? TOWER.z + (r() - 0.5) * 20 : (r() - 0.5) * CFG.half * 2,
        rad: 6 + r() * 20, a: r() * 6.28, w: (0.25 + r() * 0.35) * (r() < 0.5 ? -1 : 1), y: (atTower ? 18 : 7) + r() * 14, ph: r() * 6, x: 0, z: 0,
      });
    }
    // korkulukta oturanlar: motor yaklaşınca havalanır
    for (let k = 0; k < 22; k++) {
      const z = (r() - 0.5) * CFG.half * 2;
      gulls.push({ fly: false, px: CFG.seaX - 0.28, pz: z, py: curb + 1.02, air: 0, tgt: 0, t: 0, a: r() * 6.28, h: r() * 6.28, ph: r() * 6, x: CFG.seaX, z });
    }
  }
  const _gm = new THREE.Matrix4(), _gq = new THREE.Quaternion(), _ge = new THREE.Euler(), _gp = new THREE.Vector3(), _gs = new THREE.Vector3();
  let seaTime = 0;
  function updateSea(dt) {
    seaTime += dt;
    const P = typeof Player !== 'undefined' ? Player.state : null;
    if (towerLamp) {
      const on = (seaTime % 3) < 0.5;
      towerLamp.material.color.set(on ? 0xfff6c8 : 0xc9b98a);
      towerLamp.scale.setScalar(on ? 1.25 : 0.8);
    }
    if (towerFlag) {
      const pos = towerFlag.geometry.attributes.position, a = pos.array;
      for (let i = 0; i < a.length; i += 3) {
        const x = flagBase[i];
        a[i + 2] = Math.sin(x * 2.6 - seaTime * 6) * 0.18 * x / 2.7;
        a[i + 1] = flagBase[i + 1] + Math.sin(x * 2 - seaTime * 4) * 0.05 * x;
      }
      pos.needsUpdate = true;
    }
    if (!gullMesh) return;
    let n = 0, nearest = 1e9;
    for (const g of gulls) {
      let x, y, z, yaw, flap, roll = 0;
      if (g.fly) {
        g.a += g.w * dt;
        x = g.cx + Math.cos(g.a) * g.rad; z = g.cz + Math.sin(g.a) * g.rad;
        y = g.y + Math.sin(g.a * 2 + g.ph) * 1.5;
        yaw = Math.atan2(-Math.sin(g.a) * Math.sign(g.w), Math.cos(g.a) * Math.sign(g.w));
        roll = -Math.sign(g.w) * 0.35;
        g.ph += dt * 5;
        const glide = Math.sin(g.ph * 0.23) > 0.2;
        flap = glide ? 0.55 : Math.sin(g.ph * 2.2);
      } else {
        if (P && g.tgt === 0 && Math.abs(P.x - g.px) < 9 && Math.abs(P.z - g.pz) < 9 && Math.abs(P.speed) > 1.5) {
          g.tgt = 1; g.t = 7 + Math.random() * 6;
          if (typeof Sound !== 'undefined' && Math.random() < 0.6) Sound.gull(Math.hypot(P.x - g.px, P.z - g.pz));
        }
        if (g.tgt === 1) { g.t -= dt; if (g.t <= 0) g.tgt = 0; }
        g.air += ((g.tgt ? 1 : 0) - g.air) * Math.min(1, dt * (g.tgt ? 1.6 : 0.5));
        if (g.air < 0.02) g.air = 0;
        g.a += dt * 0.9 * g.air;
        const rad = 7 * g.air;
        x = g.px + 4 * g.air + Math.cos(g.a) * rad; z = g.pz + Math.sin(g.a) * rad;
        y = g.py + g.air * 9;
        g.ph += dt * 9;
        if (g.air > 0.05) { yaw = g.a + Math.PI; flap = Math.sin(g.ph * 1.6); }
        else { yaw = g.h + Math.sin(seaTime * 0.7 + g.ph) * 0.3; flap = 0.15; }
      }
      g.x = x; g.z = z;
      if (P) nearest = Math.min(nearest, Math.abs(P.x - x) + Math.abs(P.z - z));
      _ge.set(0, yaw, roll, 'YXZ'); _gq.setFromEuler(_ge);
      _gp.set(x, y, z); _gs.set(1.1, flap * 1.6 || 0.05, 1.1);
      _gm.compose(_gp, _gq, _gs);
      gullMesh.setMatrixAt(n++, _gm);
    }
    gullMesh.count = n;
    gullMesh.instanceMatrix.needsUpdate = true;
    // ara ara martı sesi
    if (P && P.x > CFG.seaX - 90) {
      gullCallT -= dt;
      if (gullCallT <= 0) { gullCallT = 3 + Math.random() * 6; if (typeof Sound !== 'undefined') Sound.gull(nearest); }
    }
  }

  function signTexture(text, bg, fg) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const g = cv.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
    g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(4, 4, 248, 56);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let fs = 30; g.font = `bold ${fs}px Arial`;
    while (g.measureText(text).width > 230 && fs > 12) { fs -= 2; g.font = `bold ${fs}px Arial`; }
    g.fillText(text, 128, 34);
    const t = srgb(new THREE.CanvasTexture(cv));
    t.anisotropy = 4;
    return t;
  }

  function pickRestaurants(scene) {
    pois.forEach(p => { p.underBridge = inZoneArea(p.x, p.z, 3); });
    const cands = pois.filter(p => (p.lot.b - p.lot.a) >= 9 && !inZoneArea(p.x, p.z, 8));
    for (let k = cands.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [cands[k], cands[j]] = [cands[j], cands[k]]; }
    const colors = ['#b3261e', '#1f6f43', '#c25e00', '#264b8a', '#7a1f5c', '#8a6d1f', '#2c2c2c'];
    const gb = new GeoBuilder();
    let idx = 0;
    for (const p of cands) {
      if (restaurants.length >= RESTAURANT_NAMES.length) break;
      if (restaurants.some(r => Math.hypot(r.x - p.x, r.z - p.z) < 70)) continue;
      const name = RESTAURANT_NAMES[idx++];
      const col = colors[restaurants.length % colors.length];
      p.restaurant = true;
      const r = { name, x: p.x, z: p.z, poi: p, color: col };
      restaurants.push(r);
      // tente + tabela
      const sw = CFG.sidewalk;
      const a = p.lot.a + 0.8, b = p.lot.b - 0.8;
      const blk = blocks.find(bk => bk.bi === p.bi && bk.bj === p.bj);
      const c3 = hexRgb(col);
      let face, sx, sz, rot;
      if (p.side === 'n') { face = blk.z0 + sw; gb.box(a, 3.0, face - 1.6, b, 3.35, face, c3); sx = (a + b) / 2; sz = face - 0.12; rot = Math.PI; }
      if (p.side === 's') { face = blk.z1 - sw; gb.box(a, 3.0, face, b, 3.35, face + 1.6, c3); sx = (a + b) / 2; sz = face + 0.12; rot = 0; }
      if (p.side === 'w') { face = blk.x0 + sw; gb.box(face - 1.6, 3.0, a, face, 3.35, b, c3); sx = face - 0.12; sz = (a + b) / 2; rot = -Math.PI / 2; }
      if (p.side === 'e') { face = blk.x1 - sw; gb.box(face, 3.0, a, face + 1.6, 3.35, b, c3); sx = face + 0.12; sz = (a + b) / 2; rot = Math.PI / 2; }
      const w = Math.min(b - a, 9);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: signTexture(name, col, '#ffffff') }));
      sign.position.set(sx, 3.6 + w / 8, sz);
      sign.rotation.y = rot;
      scene.add(sign);
    }
    scene.add(new THREE.Mesh(gb.build(), staticMat));
  }

  function update(dt) {
    updateSea(dt);
    for (const f of ferries) {
      f.position.z += f.userData.speed * dt;
      if (f.position.z > 1000) f.position.z = -1000;
      if (f.position.z < -1000) f.position.z = 1000;
    }
  }

  return {
    build, update, getHeight, surfaceBlocked, queryColliders, isRoad, hazardAt,
    blocks, pois, restaurants, zones, bridges, colliders, closures, bumps, parked, plazas, hazards,
    get staticMat() { return staticMat; },
  };
})();
