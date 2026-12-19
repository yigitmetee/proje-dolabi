// PAKETAT - motor, kurye ve sürüş fiziği
'use strict';

const Player = (() => {
  const st = {
    x: LAYOUT.X(4) + LAYOUT.lanesV(4)[0], z: (LAYOUT.Z(4) + LAYOUT.Z(5)) / 2, y: 0, heading: Math.PI, speed: 0, vy: 0,
    steer: 0, lean: 0, pitch: 0, onGround: true, crashT: 0, maxSpeed: 23, odometer: 0,
    onSidewalk: false, hornT: 0,
    leanV: 0, moveH: Math.PI, susp: 0, suspV: 0, bY: 0, bV: 0, foot: 0, tuck: 0, slide: 0, lastHaz: null, brakeIn: 0,
  };
  let root, leanG, bodyG, wheelF, wheelB, boxMesh, blob, riderG;
  let events = {};
  const R = 0.45;

  // ---------- detaylı kurye motoru, sürücü ve çanta (kodla modellenmiş) ----------
  function companyBoxTexture(co, side) {
    const S = 256;
    const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
    const g = cv.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, co.primary); grd.addColorStop(1, co.dark);
    g.fillStyle = grd; g.fillRect(0, 0, S, S);
    if (side) {
      // reflektör şerit
      g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, S * 0.8, S, S * 0.06);
      // logo rozeti
      g.fillStyle = co.secondary;
      g.beginPath(); g.arc(S / 2, S * 0.3, S * 0.13, 0, Math.PI * 2); g.fill();
      g.fillStyle = co.primary; g.font = `900 ${S * 0.16}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(co.name[0].toLowerCase(), S / 2, S * 0.305);
      g.fillStyle = co.secondary;
      let fs = S * 0.15; g.font = `900 ${fs}px Arial`;
      while (g.measureText(co.short).width > S * 0.9) { fs -= 2; g.font = `900 ${fs}px Arial`; }
      g.fillText(co.short, S / 2, S * 0.6);
    } else {
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(S * 0.08, S * 0.08, S * 0.84, S * 0.84);
      g.fillStyle = co.secondary; g.font = `900 ${S * 0.13}px Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(co.short, S / 2, S / 2);
    }
    const t = srgb(new THREE.CanvasTexture(cv));
    t.anisotropy = 4;
    return t;
  }

  const _mm = new THREE.Matrix4(), _qq = new THREE.Quaternion(), _vv = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
  function put(gb, g, x, y, z, col, rx = 0, ry = 0, rz = 0) {
    _qq.setFromEuler(new THREE.Euler(rx, ry, rz));
    _mm.compose(_vv.set(x, y, z), _qq, _one);
    gb.geom(g, _mm, col); g.dispose();
  }
  const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  // iki nokta arası kapsül (uzuv)
  function limb(gb, a, b, r, col, sx = 1, sz = 1) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A); const len = dir.length();
    const g = new THREE.CapsuleGeometry(r, Math.max(0.001, len), 4, 10);
    g.scale(sx, 1, sz);
    _qq.setFromUnitVectors(_up, dir.normalize());
    _mm.compose(A.add(B).multiplyScalar(0.5), _qq, _one);
    gb.geom(g, _mm, col); g.dispose();
  }
  // yan profil (z,y) -> x ekseninde kalınlaştırılmış yumuşak gövde parçası
  function profile(gb, pts, width, col, bevel = 0.05) {
    const sh = new THREE.Shape();
    sh.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      if (p.length === 4) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]);
    }
    const g = new THREE.ExtrudeGeometry(sh, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 8 });
    g.rotateY(-Math.PI / 2);
    g.translate((width - bevel * 2) / 2, 0, 0);
    gb.geom(g, null, col); g.dispose();
  }

  function makeWheel(r) {
    const g = new THREE.Group();
    const gb = new GeoBuilder();
    const tire = new THREE.TorusGeometry(r - 0.065, 0.065, 8, 20); tire.rotateY(Math.PI / 2);
    gb.geom(tire, null, hexRgb('#43494b')); tire.dispose();
    const rim = new THREE.CylinderGeometry(r - 0.11, r - 0.11, 0.07, 18); rim.rotateZ(Math.PI / 2);
    gb.geom(rim, null, hexRgb('#5f6668')); rim.dispose();
    for (let k = 0; k < 5; k++) {
      const s = new THREE.BoxGeometry(0.03, r - 0.12, 0.04); s.translate(0, (r - 0.12) / 2, 0); s.rotateX(k / 5 * Math.PI * 2);
      gb.geom(s, null, hexRgb('#c7ccd2')); s.dispose();
    }
    const disc = new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.012, 16); disc.rotateZ(Math.PI / 2); disc.translate(0.06, 0, 0);
    gb.geom(disc, null, hexRgb('#9ea3a8')); disc.dispose();
    const hub = new THREE.CylinderGeometry(0.045, 0.045, 0.14, 8); hub.rotateZ(Math.PI / 2);
    gb.geom(hub, null, hexRgb('#c7ccd2')); hub.dispose();
    g.add(new THREE.Mesh(gb.build(), bikeMat));
    return g;
  }

  let bikeMat, frontG, helmetMat, headG, legs;
  function build(scene, company) {
    const co = COMPANIES[company];
    root = new THREE.Group();
    leanG = new THREE.Group();
    bodyG = new THREE.Group();
    root.add(leanG); leanG.add(bodyG);
    bikeMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 45, specular: 0x333333 });

    const prim = hexRgb(co.primary), sec = hexRgb(co.secondary), dark = hexRgb('#4a5154'), gray = hexRgb('#79817f'),
      chrome = hexRgb('#c9ced4'), black = hexRgb('#3c4244'), lens = hexRgb('#fff3c4'), red = hexRgb('#cf5a4a');

    // --- gövde ---
    const gb = new GeoBuilder();
    // arka gövde (sele altı yan kapaklar)
    profile(gb, [[-0.98, 0.66], [-0.95, 0.86, -0.75, 0.88], [-0.18, 0.86], [-0.02, 0.82, -0.02, 0.62], [-0.06, 0.42], [-0.45, 0.36], [-0.85, 0.42, -0.98, 0.66]], 0.38, dark);
    // firma renginde yan şerit
    profile(gb, [[-0.92, 0.72], [-0.2, 0.74], [-0.12, 0.66], [-0.85, 0.64, -0.92, 0.72]], 0.4, prim, 0.02);
    // basamak (ayak koyma yeri)
    put(gb, rb(0.4, 0.07, 0.62, 0.03), 0, 0.4, 0.14, gray);
    // ön kalkan / burun (firma rengi)
    profile(gb, [[0.28, 0.4], [0.44, 0.38], [0.7, 0.46, 0.7, 0.68], [0.66, 0.98], [0.5, 1.1, 0.4, 1.02], [0.33, 0.62, 0.28, 0.4]], 0.44, prim);
    // iç kalkan (bacak tarafı, koyu)
    profile(gb, [[0.24, 0.42], [0.3, 0.42], [0.36, 0.7, 0.42, 1.0], [0.36, 1.02], [0.27, 0.7, 0.24, 0.42]], 0.4, dark, 0.03);
    // sele
    profile(gb, [[-0.82, 0.86], [-0.82, 0.96, -0.6, 0.97], [-0.42, 0.95], [-0.3, 1.0, -0.14, 0.97], [-0.08, 0.87]], 0.34, black, 0.05);
    // motor bloğu, salıncak, egzoz
    put(gb, rb(0.22, 0.24, 0.6, 0.05), 0.1, 0.33, -0.42, gray);
    const ex = new THREE.CylinderGeometry(0.055, 0.05, 0.55, 10); ex.rotateX(Math.PI / 2);
    put(gb, ex, 0.21, 0.36, -0.62, chrome);
    put(gb, rb(0.13, 0.13, 0.12, 0.03), 0.21, 0.36, -0.9, dark);
    // arka çamurluk, plaka, stop
    put(gb, rb(0.2, 0.05, 0.34, 0.02), 0, 0.58, -0.98, dark, -0.5);
    put(gb, rb(0.2, 0.12, 0.02, 0.01), 0, 0.5, -1.08, hexRgb('#f2f2f2'), -0.2);
    put(gb, rb(0.22, 0.07, 0.06, 0.02), 0, 0.73, -0.99, red);
    // arka taşıyıcı (çanta için)
    put(gb, rb(0.38, 0.04, 0.46, 0.015), 0, 0.99, -0.68, dark);
    for (const s of [-1, 1]) put(gb, rb(0.03, 0.12, 0.03, 0.01), s * 0.17, 0.93, -0.5, dark);
    bodyG.add(new THREE.Mesh(gb.build(), bikeMat));

    // --- ön takım (direksiyonla döner) ---
    frontG = new THREE.Group();
    frontG.position.set(0, 1.0, 0.56);
    frontG.rotation.order = 'YXZ';
    const fb = new GeoBuilder();
    // frontG yerel uzayı: başlık noktası orijinde
    for (const s of [-1, 1]) limb(fb, [s * 0.09, 0, 0], [s * 0.09, -0.7, 0.17], 0.028, chrome);
    put(fb, rb(0.38, 0.1, 0.16, 0.04), 0, 0.1, -0.02, prim);         // gidon kapağı
    const bar = new THREE.CylinderGeometry(0.018, 0.018, 0.72, 8); bar.rotateZ(Math.PI / 2);
    put(fb, bar, 0, 0.1, -0.04, chrome);
    for (const s of [-1, 1]) {
      const grip = new THREE.CylinderGeometry(0.026, 0.026, 0.12, 8); grip.rotateZ(Math.PI / 2);
      put(fb, grip, s * 0.32, 0.1, -0.04, black);
      limb(fb, [s * 0.2, 0.12, -0.02], [s * 0.33, 0.27, -0.05], 0.009, chrome);      // ayna sapı
      const mir = new THREE.SphereGeometry(0.05, 10, 6); mir.scale(1.4, 0.75, 0.35);
      put(fb, mir, s * 0.35, 0.29, -0.05, dark);
    }
    put(fb, rb(0.18, 0.09, 0.06, 0.03), 0, -0.02, 0.15, lens);       // far
    put(fb, rb(0.22, 0.13, 0.05, 0.03), 0, -0.02, 0.12, dark);
    // ön çamurluk
    put(fb, rb(0.17, 0.05, 0.36, 0.02), 0, -0.36, 0.2, prim, 0.12);
    frontG.add(new THREE.Mesh(fb.build(), bikeMat));
    // ön cam (şeffaf)
    const ws = new THREE.Mesh(rb(0.34, 0.3, 0.015, 0.006), new THREE.MeshPhongMaterial({ color: 0x9fb4c4, transparent: true, opacity: 0.35, shininess: 120, depthWrite: false }));
    ws.position.set(0, 0.28, 0.06); ws.rotation.x = -0.35;
    frontG.add(ws);
    wheelF = makeWheel(0.29);
    wheelF.position.set(0, -0.71, 0.17);
    frontG.add(wheelF);
    bodyG.add(frontG);

    wheelB = makeWheel(0.29);
    wheelB.position.set(0, 0.29, -0.62);
    bodyG.add(wheelB);

    // --- sürücü (kalçadan eğilen gövde, dönen baş, yere basabilen bacaklar) ---
    const HIP = [0, 1.04, -0.42], NECK = [0, 1.66, -0.26];
    const riderMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const part = (gb, piv) => { const g = gb.build(); g.translate(-piv[0], -piv[1], -piv[2]); const m = new THREE.Mesh(g, riderMat); return m; };
    riderG = new THREE.Group();
    riderG.position.set(...HIP);
    const rbd = new GeoBuilder();
    const pants = hexRgb('#5f6f7c'), jacket = hexRgb('#55606e'), skin = hexRgb('#e0b08e'), glove = hexRgb('#454c4e'), boot = hexRgb('#6b5848');
    put(rbd, rb(0.34, 0.2, 0.3, 0.08), 0, 1.04, -0.42, pants);                  // kalça
    legs = {};
    for (const s of [-1, 1]) {
      const hipP = [s * 0.11, 1.03, -0.38], kneeP = [s * 0.15, 1.0, -0.01];
      const tg = new GeoBuilder(), sgb = new GeoBuilder();
      limb(tg, hipP, kneeP, 0.085, pants);                                       // uyluk
      limb(sgb, kneeP, [s * 0.16, 0.5, 0.1], 0.065, pants);                      // baldır
      put(sgb, rb(0.12, 0.11, 0.27, 0.04), s * 0.16, 0.47, 0.16, boot);         // bot
      const thigh = new THREE.Group(), knee = new THREE.Group();
      thigh.position.set(...hipP); thigh.add(part(tg, hipP));
      knee.position.set(kneeP[0] - hipP[0], kneeP[1] - hipP[1], kneeP[2] - hipP[2]); knee.add(part(sgb, kneeP));
      thigh.add(knee); bodyG.add(thigh);
      legs[s] = { thigh, knee };
    }
    for (const s of [-1, 1]) {
      limb(rbd, [s * 0.2, 1.56, -0.3], [s * 0.26, 1.33, -0.03], 0.068, jacket);  // üst kol
      limb(rbd, [s * 0.26, 1.33, -0.03], [s * 0.31, 1.14, 0.42], 0.058, jacket);  // ön kol
      const hand = new THREE.SphereGeometry(0.055, 8, 6); hand.scale(1, 0.8, 1.3);
      put(rbd, hand, s * 0.32, 1.11, 0.5, glove);
    }
    // gövde: mont + firma yeleği + reflektör şeritler
    limb(rbd, [0, 1.1, -0.42], [0, 1.58, -0.3], 0.155, jacket, 1.3, 0.85);
    limb(rbd, [0, 1.12, -0.43], [0, 1.55, -0.31], 0.165, prim, 1.32, 0.88);
    for (const y of [1.25, 1.4]) {
      const band = new THREE.CylinderGeometry(0.2, 0.2, 0.035, 14, 1, true); band.scale(1.3, 1, 0.9);
      put(rbd, band, 0, y, -0.4 + (y - 1.25) * 0.25, hexRgb('#d9dde0'), 0.25);
    }
    limb(rbd, [0, 1.62, -0.27], [0, 1.7, -0.24], 0.055, skin);                   // boyun
    riderG.add(part(rbd, HIP));
    // kask
    headG = new THREE.Group();
    headG.position.set(NECK[0] - HIP[0], NECK[1] - HIP[1], NECK[2] - HIP[2]);
    riderG.add(headG);
    helmetMat = new THREE.MeshPhongMaterial({ color: co.primary, shininess: 110, specular: 0x666666 });
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.165, 18, 12), helmetMat);
    helmet.scale.set(1, 1.02, 1.14); helmet.position.set(0, 0.16, 0.04);
    const visor = new THREE.Mesh(new THREE.SphereGeometry(0.168, 18, 10, -Math.PI * 0.3, Math.PI * 0.6, Math.PI * 0.36, Math.PI * 0.26),
      new THREE.MeshPhongMaterial({ color: 0x34444a, shininess: 160, specular: 0xaaaaaa }));
    visor.scale.set(1.02, 1.04, 1.16); visor.position.copy(helmet.position);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.014, 6, 24, Math.PI), new THREE.MeshPhongMaterial({ color: co.secondary, shininess: 80 }));
    stripe.rotation.set(0, Math.PI / 2, 0); stripe.scale.set(1.14, 1.02, 1); stripe.position.copy(helmet.position);
    headG.add(helmet, visor, stripe);
    bodyG.add(riderG);

    // --- teslimat çantası ---
    const sideT = companyBoxTexture(co, true), topT = companyBoxTexture(co, false);
    const mSide = new THREE.MeshLambertMaterial({ map: sideT }), mTop = new THREE.MeshLambertMaterial({ map: topT });
    boxMesh = new THREE.Mesh(rb(0.54, 0.5, 0.52, 0.05), [mSide, mSide, mTop, mTop, mSide, mSide]);
    boxMesh.position.set(0, 1.26, -0.7);
    const lid = new THREE.Mesh(rb(0.555, 0.03, 0.535, 0.012), new THREE.MeshLambertMaterial({ color: 0x4a5053 }));
    lid.position.set(0, 1.42, -0.7);
    bodyG.add(boxMesh, lid);

    root.traverse(o => { if (o.isMesh) o.castShadow = true; });

    blob = new THREE.Mesh(new THREE.CircleGeometry(0.6, 16), new THREE.MeshBasicMaterial({ color: 0x2c4650, transparent: true, opacity: 0.22, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2;
    blob.scale.set(0.6, 1.6, 1);
    scene.add(root, blob);
    sync();
  }

  function setEvents(e) { events = e; }

  function impact(amount, reason) { events.onShake && events.onShake(amount, reason); }

  function crash(reason, severity) {
    if (st.crashT > 0) return;
    st.crashT = 1.8;
    st.speed = 0;
    impact(severity, reason);
    events.onCrash && events.onCrash(reason);
  }

  function resolveStatic(nx, nz) {
    const list = City.queryColliders(nx, nz, R + 0.5);
    let hitN = null;
    for (const c of list) {
      if (st.y > c.yMax) continue;
      const cx = clamp(nx, c.x0, c.x1), cz = clamp(nz, c.z0, c.z1);
      const dx = nx - cx, dz = nz - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < R * R) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          nx = cx + dx / d * R; nz = cz + dz / d * R;
          hitN = [dx / d, dz / d];
        } else {
          // merkez kutunun içinde: en yakın kenara it
          const l = nx - c.x0, r = c.x1 - nx, t = nz - c.z0, b = c.z1 - nz;
          const m = Math.min(l, r, t, b);
          if (m === l) { nx = c.x0 - R; hitN = [-1, 0]; } else if (m === r) { nx = c.x1 + R; hitN = [1, 0]; }
          else if (m === t) { nz = c.z0 - R; hitN = [0, -1]; } else { nz = c.z1 + R; hitN = [0, 1]; }
        }
      }
    }
    return { nx, nz, hitN };
  }

  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

  function update(dt, input) {
    const prevSpeed = st.speed;
    let steerIn = 0;
    const hand = !!input.brake;
    if (st.crashT > 0) {
      st.crashT -= dt;
      st.speed *= Math.pow(0.05, dt);
    } else {
      const up = input.up, down = input.down;
      const sp = st.speed;
      if (up) {
        if (sp >= 0) st.speed += 7.5 * (1 - (sp / st.maxSpeed) * 0.85) * dt;
        else st.speed += 14 * dt;
      }
      if (down) {
        if (sp > 0.3) st.speed -= 15 * dt;
        else st.speed = Math.max(-4.5, sp - 6 * dt);
      }
      if (hand) {
        const s0 = st.speed;
        st.speed -= Math.sign(s0) * 13 * dt;
        if (Math.sign(st.speed) !== Math.sign(s0)) st.speed = 0;
        if (Math.abs(s0) > 14) impact(dt * 6, 'brake');
      }
      if (!up && !down) {
        const s0 = st.speed;
        st.speed -= (s0 * 0.18 + Math.sign(s0) * 0.6) * dt;
        if (Math.sign(st.speed) !== Math.sign(s0)) st.speed = 0;
      }
      st.speed = clamp(st.speed, -4.5, st.maxSpeed);
      if (down && sp > 13) impact(dt * 2.5, 'brake');
      st.brakeIn = down && sp > 0.5 ? 1 : hand ? 0.7 : 0;

      steerIn = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      st.steer += (steerIn - st.steer) * Math.min(1, dt * 7);
    }

    // yatma: hız arttıkça daha çok yatar; yay-sönüm ile gecikmeli ve doğal
    const av = Math.abs(st.speed);
    const leanMax = 0.8 * smooth(1.2, 10, av);
    let leanT = -st.steer * leanMax;
    if (st.crashT > 0) leanT = (st.lean >= 0 ? 1 : -1) * 1.35;
    else if (av < 0.6 && st.onGround) leanT = -0.15;           // durunca sol ayağı yere basar
    st.leanV += ((leanT - st.lean) * 75 - st.leanV * 15) * dt;
    st.lean += st.leanV * dt;
    st.lean = clamp(st.lean, -1.4, 1.4);

    // dönüş: motor yattıkça döner (yüksek hızda), düşük hızda doğrudan gidon
    if (st.crashT <= 0) {
      const turnRate = (2.55 - (av / st.maxSpeed) * 1.1) * Math.min(1, av / 2.2);
      const lowW = 1 - smooth(1.5, 7, av);
      const leanTurn = leanMax > 0.05 ? clamp(-st.lean / leanMax, -1.15, 1.15) : st.steer;
      const k = leanTurn * (1 - lowW) + st.steer * lowW;
      const drift = hand && av > 6 ? 1.6 : 1;
      st.heading += k * turnRate * drift * dt * (st.speed >= 0 ? 1 : -1) * (st.onGround ? 1 : 0.3);
    }
    // kayma: hareket yönü burnun yönünü takip eder; el freninde arka kayar
    const grip = st.crashT > 0 ? 2.5 : hand && av > 6 ? 2.0 : 13;
    if (av < 0.5 || st.speed < 0) st.moveH = st.heading;
    else st.moveH += angDiff(st.moveH, st.heading) * (1 - Math.exp(-grip * dt));
    st.slide = angDiff(st.moveH, st.heading);
    if (Math.abs(st.slide) > 0.25 && av > 8) impact(dt * 3, 'slide');

    // süspansiyon: frende burun dalar, gazda arka çöker; tümseklerde zıplar
    const acc = (st.speed - prevSpeed) / Math.max(dt, 1e-4);
    const suspT = clamp(-acc * 0.012, -0.07, 0.1);
    st.suspV += ((suspT - st.susp) * 110 - st.suspV * 12) * dt;
    st.susp += st.suspV * dt;
    st.bV += (-st.bY * 160 - st.bV * 9) * dt;
    st.bY = clamp(st.bY + st.bV * dt, -0.12, 0.2);

    // hareket (alt adımlar)
    const dist = Math.abs(st.speed * dt);
    const steps = Math.max(1, Math.ceil(dist / 0.35));
    const fx = Math.sin(st.moveH), fz = Math.cos(st.moveH);
    const stepD = st.speed * dt / steps;
    for (let s = 0; s < steps; s++) {
      let nx = st.x + fx * stepD, nz = st.z + fz * stepD;
      const B = CFG.bounds;
      if (nx < B.minX || nx > B.maxX || nz < B.minZ || nz > B.maxZ) {
        nx = clamp(nx, B.minX, B.maxX); nz = clamp(nz, B.minZ, B.maxZ);
        if (Math.abs(st.speed) > 8) impact(Math.abs(st.speed) * 0.8, 'wall');
        st.speed *= 0.3;
      }
      if (City.surfaceBlocked(nx, nz, st.y)) {
        const v = Math.abs(st.speed);
        if (v > 9) crash('wall', 22 + v);
        else if (v > 3) impact(v * 1.2, 'wall');
        st.speed *= -0.15;
        break;
      }
      const r = resolveStatic(nx, nz);
      if (r.hitN) {
        const dot = -(fx * r.hitN[0] + fz * r.hitN[1]) * Math.sign(st.speed || 1);
        const v = Math.abs(st.speed) * Math.max(0, dot);
        if (v > 10) crash('wall', 20 + v * 1.5);
        else if (v > 3) { impact(v * 1.3, 'wall'); st.bV += v * 0.08; }
        st.speed *= 1 - 0.85 * Math.max(0, dot);
      }
      const moved = Math.hypot(r.nx - st.x, r.nz - st.z);
      st.odometer += moved;
      st.x = r.nx; st.z = r.nz;

      // dikey
      const g = City.getHeight(st.x, st.z, st.y);
      if (st.onGround) {
        const dh = g - st.y;
        if (dh > 0.001) {
          if (dh > 0.1 && Math.abs(st.speed) > 3) { impact(Math.abs(st.speed) * 0.45, 'curb'); st.bV += Math.abs(st.speed) * 0.12; }
          st.y = g;
        } else if (dh < -0.45) {
          st.onGround = false; st.vy = 0;
        } else {
          if (dh < -0.1 && Math.abs(st.speed) > 3) { impact(Math.abs(st.speed) * 0.3, 'curb'); st.bV -= Math.abs(st.speed) * 0.06; }
          st.y = g;
        }
      }
    }
    if (!st.onGround) {
      st.vy -= 22 * dt;
      st.y += st.vy * dt;
      const g = City.getHeight(st.x, st.z, st.y + 0.3);
      if (st.y <= g) {
        const imp = -st.vy;
        st.y = g; st.vy = 0; st.onGround = true;
        st.bV -= imp * 0.25;
        if (imp > 6) crash('fall', 20 + imp * 3); else if (imp > 2.5) impact(imp * 2.5, 'land');
      }
    }
    st.onSidewalk = st.onGround && st.y > 0.1 && st.y < 0.3;
    if (st.onSidewalk && Math.abs(st.speed) > 9) { impact(dt * Math.abs(st.speed) * 0.12, 'bumpy'); st.bV += (Math.random() - 0.5) * dt * 20; }

    // çukur ve kasis
    const hz = st.onGround && st.y < 0.3 ? City.hazardAt(st.x, st.z) : null;
    if (hz && hz !== st.lastHaz && av > 2) {
      if (hz.kind === 'pothole') { impact(4 + av * 0.75, 'pothole'); st.bV -= 0.6 + av * 0.05; st.speed *= 0.92; st.leanV += (Math.random() - 0.5) * 3; }
      else { impact(av > 5 ? av * 0.7 : 0.5, 'kasis'); st.bV += 0.5 + av * 0.09; if (av > 13) { st.onGround = false; st.vy = av * 0.13; } }
    }
    st.lastHaz = hz;

    collideTraffic();

    // görsel
    const gA = City.getHeight(st.x + fx * 0.7, st.z + fz * 0.7, st.y + 0.3), gB = City.getHeight(st.x - fx * 0.7, st.z - fz * 0.7, st.y + 0.3);
    const tp = st.onGround ? Math.atan2(gA - gB, 1.4) : st.pitch;
    st.pitch += (clamp(tp, -0.5, 0.5) - st.pitch) * Math.min(1, dt * 10);
    st.foot += ((av < 0.8 && st.onGround && st.crashT <= 0 ? 1 : 0) - st.foot) * Math.min(1, dt * 6);
    st.tuck += ((st.brakeIn ? -0.6 : 0) + av / st.maxSpeed - st.tuck) * Math.min(1, dt * 4);
    const spin = st.speed * dt / 0.29;
    wheelF.rotation.x += spin; wheelB.rotation.x += st.slide && hand ? spin * 0.3 : spin;
    sync();
  }

  function collideTraffic() {
    if (st.y > 2) return;
    const fx = Math.sin(st.heading), fz = Math.cos(st.heading);
    const cars = Traffic.cars, n = Traffic.activeCars;
    for (let k = 0; k < n; k++) {
      const c = cars[k];
      const dx = st.x - c.x, dz = st.z - c.z;
      if (dx > 8 || dx < -8 || dz > 8 || dz < -8) continue;
      const cfx = Math.sin(c.heading), cfz = Math.cos(c.heading);
      const along = dx * cfx + dz * cfz;
      const lat = -dx * cfz + dz * cfx;
      const hl = c.len / 2 + R, hw = c.wid / 2 + R;
      if (Math.abs(along) < hl && Math.abs(lat) < hw) {
        const pa = hl - Math.abs(along), pl = hw - Math.abs(lat);
        let nx, nz;
        if (pa < pl) { const sg = Math.sign(along) || 1; st.x += cfx * pa * sg; st.z += cfz * pa * sg; nx = cfx * sg; nz = cfz * sg; }
        else { const sg = Math.sign(lat) || 1; st.x += -cfz * pl * sg; st.z += cfx * pl * sg; nx = -cfz * sg; nz = cfx * sg; }
        const rvx = fx * st.speed - cfx * c.speed, rvz = fz * st.speed - cfz * c.speed;
        const imp = -(rvx * nx + rvz * nz);
        if (imp > 6.5) crash('car', 25 + imp * 2);
        else if (imp > 1.5) { impact(imp * 2.5, 'car'); st.speed *= 0.5; }
        if (imp > 1.5 && st.crashT <= 0) events.onCarTouch && events.onCarTouch();
      }
    }
    const peds = Traffic.peds, np = Traffic.activePeds;
    for (let k = 0; k < np; k++) {
      const p = peds[k];
      if (p.down > 0) continue;
      const dx = p.x - st.x, dz = p.z - st.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 0.75 * 0.75) {
        const d = Math.sqrt(d2) || 0.01;
        if (Math.abs(st.speed) > 2.5) {
          Traffic.knockPed(p, dx / d, dz / d);
          impact(12 + Math.abs(st.speed), 'ped');
          events.onPed && events.onPed();
          st.speed *= 0.4;
        } else {
          st.x -= dx / d * (0.75 - d); st.z -= dz / d * (0.75 - d);
        }
      }
    }
  }

  function sync() {
    root.position.set(st.x, st.y, st.z);
    root.rotation.y = st.heading;
    leanG.rotation.z = st.lean;
    leanG.rotation.x = -st.pitch + st.susp;
    root.rotation.y = st.heading;
    const av = Math.abs(st.speed);
    bodyG.position.y = st.bY;
    // gidon: düşük hızda geniş, yüksekte küçük açı; kaymada karşı gidon
    if (frontG) frontG.rotation.y = st.crashT > 0 ? 0.5 : st.steer * (0.5 - 0.4 * smooth(2, 12, av)) - st.slide * 0.6;
    if (riderG) {
      // viraja içeri doğru sarkar, hızlanınca öne eğilir, frende öne yığılır
      riderG.rotation.z = st.lean * 0.3;
      riderG.position.x = -st.lean * 0.1;
      riderG.rotation.x = 0.04 + st.tuck * 0.16 + st.susp * 1.5;
      riderG.position.y = 1.04 + st.bY * 0.4;
      headG.rotation.y = st.steer * 0.45;
      headG.rotation.z = -st.lean * 0.45 - st.lean * 0.3;
      headG.rotation.x = -st.tuck * 0.12;
      // durunca sol ayak yere
      const f = st.foot;
      legs[1].thigh.rotation.order = 'ZXY';
      legs[1].thigh.rotation.set(1.3 * f, 0, 0.28 * f);
      legs[1].knee.rotation.set(-1.3 * f, 0, 0);
      legs[-1].thigh.rotation.set(0, 0, 0);
    }
    blob.position.set(st.x, City.getHeight(st.x, st.z, st.y + 0.3) + 0.03, st.z);
    blob.rotation.z = -st.heading;
  }

  function setBoxVisible(v) { if (boxMesh) boxMesh.material.forEach(m => { m.emissive && m.emissive.setHex(v ? 0x222222 : 0); }); }

  function teleport(x, z, h) { st.x = x; st.z = z; st.heading = h; st.speed = 0; st.crashT = 0; st.vy = 0; st.onGround = true; st.steer = 0; st.lean = 0; st.leanV = 0; st.moveH = h; st.slide = 0; st.bY = 0; st.bV = 0; st.y = City.getHeight(x, z, 10); sync(); }

  return { build, update, setEvents, teleport, setBoxVisible, state: st, get root() { return root; }, get blob() { return blob; } };
})();
