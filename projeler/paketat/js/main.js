// PAKETAT - ana döngü, render ve performans yönetimi
'use strict';

(() => {
  if (!window.THREE) return;
  const Q0 = QUALITY[Settings.get('quality')];
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  const dprBase = () => Math.min(window.devicePixelRatio || 1, QUALITY[Settings.get('quality')].maxDpr) * QUALITY[Settings.get('quality')].pixelRatio;
  let resScale = 1;
  renderer.setPixelRatio(dprBase());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  document.getElementById('app').appendChild(renderer.domElement);
  Toon.init(renderer, Q0.antialias ? 4 : 0);

  const scene = new THREE.Scene();
  const SKY = 0xd6ebe1;
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, Q0.fogNear, Q0.fogFar);
  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.3, Q0.far);

  // gökyüzü kubbesi: ufukta sis rengi, yukarıda koyu mavi (tek çizim, çok ucuz)
  const skyMat = new THREE.ShaderMaterial({
    uniforms: { top: { value: new THREE.Color(0x5fc0bd) }, mid: { value: new THREE.Color(0x96d6cf) }, bottom: { value: new THREE.Color(SKY) }, sunDir: { value: new THREE.Vector3(-0.43, 0.86, 0.29).normalize() } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bottom; uniform vec3 sunDir; varying vec3 vP;
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += vn(p) * a; p *= 2.03; a *= 0.5; } return v; }
      void main(){ vec3 d = normalize(vP); float h = clamp(d.y * 1.4, 0.0, 1.0);
        vec3 c = mix(bottom, mid, smoothstep(0.0, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.9, h));
        // anime bulutları: kalın kümülüsler, net kenar ve iki tonlu gölge
        if (d.y > 0.02) { vec2 cp = d.xz / (d.y + 0.25) * 1.6; float n = fbm(cp + vec2(3.0, 1.0)); float m = smoothstep(0.52, 0.56, n) * smoothstep(0.02, 0.2, d.y);
          float sh = smoothstep(0.6, 0.66, fbm(cp + vec2(3.06, 1.05))); vec3 cc = mix(vec3(0.72, 0.86, 0.86), vec3(0.98, 0.98, 0.95), sh); c = mix(c, cc, m); }
        float s = max(dot(d, sunDir), 0.0); c += vec3(1.0,0.9,0.7) * (smoothstep(0.9993, 0.9996, s) * 1.5 + pow(s, 12.0) * 0.12);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -1; sky.scale.setScalar(10);
  scene.add(sky);

  const hemi = new THREE.HemisphereLight(0xdcecea, 0xbcb3a0, 1.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.0);
  sun.position.set(-60, 120, 40);
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 10; sc.far = 300;
  sun.shadow.bias = -0.0008;
  scene.add(sun, sun.target);

  // ---------- dünya ----------
  City.build(scene);
  Traffic.init(scene, (x, z) => {
    const p = Player.state;
    Sound.honk(Math.hypot(x - p.x, z - p.z));
  });
  Rules.init(scene);
  let lastRisk = 0;
  Rules.setCallbacks({
    onFine(kind, name, amt, by) {
      if (by === 'eds') { UI.camFlash(); Sound.shutter(); UI.toast(`📸 EDS yakaladı: ${name} — ${fmtMoney(amt)} ceza!`, 'bad', 3200); }
      else { Sound.siren(); UI.toast(`🚓 Polis gördü: ${name} — ${fmtMoney(amt)} ceza!`, 'bad', 3200); }
    },
    onRisk(kind, name) {
      const now = performance.now();
      if (now - lastRisk < 5000) return;
      lastRisk = now;
      UI.toast(`😈 ${name}… kimse görmedi`, 'info', 1600);
    },
  });

  // hedef işaretleri
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 60, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beacon.visible = false;
  const zoneRing = new THREE.Mesh(new THREE.RingGeometry(5.3, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
  zoneRing.rotation.x = -Math.PI / 2; zoneRing.visible = false;
  const arrowG = new THREE.ConeGeometry(0.32, 0.9, 4); arrowG.rotateX(Math.PI / 2);
  const arrow = new THREE.Mesh(arrowG, new THREE.MeshBasicMaterial({ color: 0x33ff88, depthTest: false, transparent: true }));
  arrow.renderOrder = 10; arrow.visible = false;
  scene.add(beacon, zoneRing, arrow);

  function applyQuality() {
    const Q = QUALITY[Settings.get('quality')];
    resScale = 1;
    renderer.setPixelRatio(dprBase());
    scene.fog.near = Q.fogNear; scene.fog.far = Q.fogFar;
    camera.far = Q.far; camera.updateProjectionMatrix();
    renderer.shadowMap.enabled = Q.shadows;
    Toon.setSamples(Q.antialias ? 4 : 0);
    sun.castShadow = Q.shadows;
    scene.traverse(o => { if (o.material) { const ms = Array.isArray(o.material) ? o.material : [o.material]; ms.forEach(m => m.needsUpdate = true); } });
    Traffic.setDensity(Q.cars, Q.peds);
  }
  applyQuality();

  // ---------- giriş ----------
  const keys = {};
  const input = { up: false, down: false, left: false, right: false, brake: false };
  let started = false, paused = false, camMode = [0, 1, 2].includes(Settings.get('cam')) ? Settings.get('cam') : 1;
  window.addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'text') return;
    keys[e.code] = true;
    if (!started) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if (e.code === 'Escape') { togglePause(); return; }
    if (paused) return;
    if (e.code === 'KeyT') UI.togglePhone();
    if (e.code === 'KeyE' || (e.code === 'Enter' && !UI.resultOpen())) { if (Orders.state.offer) { Orders.accept(); } }
    if (e.code === 'Enter' && UI.resultOpen()) UI.closeResult();
    if (e.code === 'KeyQ' && Orders.state.offer) Orders.reject();
    if (e.code === 'KeyH') Sound.horn();
    if (e.code === 'KeyC') { camMode = (camMode + 1) % 3; Settings.set('cam', camMode); }
    if (e.code === 'KeyR') respawn();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  function readInput() {
    input.up = keys.KeyW || keys.ArrowUp;
    input.down = keys.KeyS || keys.ArrowDown;
    input.left = keys.KeyA || keys.ArrowLeft;
    input.right = keys.KeyD || keys.ArrowRight;
    input.brake = keys.Space;
  }

  function togglePause() {
    paused = !paused;
    UI.showPause(paused);
    if (paused) Sound.engine(0, false, false);
  }

  function respawn() {
    const p = Player.state;
    const N = CFG.N, L = LAYOUT;
    // en yakın açık yolun iç şeridine
    const i = L.nearestI(p.x), j = L.nearestJ(p.z);
    const dx = Math.abs(p.x - L.X(i)), dz = Math.abs(p.z - L.Z(j));
    const vOpen = L.segOpen('v', i, L.segJ(p.z)), hOpen = L.segOpen('h', j, L.segI(p.x));
    if ((dx < dz && vOpen) || !hOpen) Player.teleport(L.X(i) + L.lanesV(i)[0], clamp(p.z, L.Z(0), L.Z(N)), Math.PI);
    else Player.teleport(clamp(p.x, L.X(0), L.X(N)), L.Z(j) + L.lanesH(j)[0], Math.PI / 2);
    // kavşak ortasına düşmesin
    UI.toast('🛵 Yola geri döndün', 'info', 1200);
  }

  // ---------- olaylar ----------
  let lastShakeToast = 0;
  Player.setEvents({
    onShake(amount, reason) {
      Orders.shake(amount, reason);
      if (amount > 4) { UI.flash(amount); Sound.bump(amount); camShake = Math.min(1.2, camShake + amount * 0.03); }
      const a = Orders.state.active;
      const now = performance.now();
      if (a && a.phase === 'deliver' && amount > 6 && now - lastShakeToast > 1500) {
        lastShakeToast = now;
        const msg = reason === 'pothole' ? '📦 Çukura girdin!' : reason === 'kasis' ? '📦 Kasisi hızlı geçtin!' : reason === 'curb' ? '📦 Kaldırım paketi sarstı!' : reason === 'land' ? '📦 Sert iniş!' : reason === 'brake' ? '📦 Sert fren!' : reason === 'wall' ? '📦 Çarptın, paket sarsıldı!' : '📦 Paket sarsıldı!';
        UI.toast(msg, 'bad', 1300);
      }
    },
    onCrash(reason) {
      Sound.crash();
      Orders.incident();
      UI.toast(reason === 'car' ? '💥 Araca çarptın!' : reason === 'fall' ? '💥 Düştün!' : '💥 Kaza yaptın!', 'bad', 1800);
      camShake = 1.5;
    },
    onCarTouch() { if (Math.random() < 0.5) Sound.honk(5); },
    onPed() {
      Orders.incident();
      Rules.violate('ped', Player.state);
      Sound.fail();
      UI.toast('🚶 Yayaya çarptın! Puanın düşecek', 'bad', 2000);
    },
  });

  Orders.setCallbacks({
    onOffer(o) { Sound.ding(); UI.toast(`${o.urgent ? '⚡ ACİL sipariş' : '🔔 Yeni sipariş'}: ${o.food.icon} ${o.food.name} — ${fmtMoney(o.pay)} (T / E)`, 'info', 3000); },
    onAccept(a) { Sound.pickup(); UI.toast(`✅ Kabul edildi! ${a.restaurant.name} restoranına git`, 'good', 2500); },
    onPickup(a) { Sound.pickup(); UI.toast(`📦 Paket alındı! ${a.name} bekliyor`, 'good', 2500); },
    onDelivered(r) { Sound.success(); UI.showResult(r); },
    onCancel() { Sound.fail(); UI.toast('❌ Sipariş iptal edildi', 'bad'); },
    onChange() { UI.renderPhone(); },
  });

  // ---------- ayarlar ----------
  function onSettings(k, v) {
    if (k === 'quality') applyQuality();
    if (k === 'volume') Sound.setVolume(v);
    if (k === 'sound') Sound.setEnabled(v);
    if (k === 'fps') document.getElementById('fps').classList.toggle('hidden', !v);
    if (k === 'autoRes' && !v) { resScale = 1; renderer.setPixelRatio(dprBase()); }
  }
  Sound.setVolume(Settings.get('volume'));
  Sound.setEnabled(Settings.get('sound'));

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---------- kamera ----------
  const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmpV = new THREE.Vector3();
  let camShake = 0, camRoll = 0;
  const CAMS = [{ d: 3.8, h: 1.9 }, { d: 5.6, h: 2.6 }, { d: 9, h: 4.6 }];
  function updateCamera(dt, snap) {
    const p = Player.state;
    const C = CAMS[camMode];
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const sp = Math.abs(p.speed);
    const d = C.d + sp * 0.06;
    tmpV.set(p.x - fx * d, p.y + C.h + sp * 0.02, p.z - fz * d);
    const k = snap ? 1 : 1 - Math.exp(-dt * 11);
    if (!isFinite(camPos.x) || !isFinite(camPos.y) || !isFinite(camPos.z)) camPos.copy(tmpV);
    else camPos.lerp(tmpV, k);
    if (!isFinite(camLook.x)) camLook.set(p.x, p.y, p.z);
    // kamera yerin altına girmesin
    camPos.y = Math.max(camPos.y, p.y + 1.0);
    camera.position.copy(camPos);
    if (camShake > 0) {
      camera.position.x += (Math.random() - 0.5) * camShake * 0.25;
      camera.position.y += (Math.random() - 0.5) * camShake * 0.25;
      camShake = Math.max(0, camShake - dt * 2.5);
    }
    tmpV.set(p.x + fx * 3, p.y + 1.3, p.z + fz * 3);
    camLook.lerp(tmpV, snap ? 1 : 1 - Math.exp(-dt * 12));
    camera.lookAt(camLook);
    // kamera motorla birlikte hafifçe yatar
    camRoll += ((p.lean || 0) * 0.22 - camRoll) * (snap ? 1 : Math.min(1, dt * 6));
    camera.rotateZ(camRoll);
    const fov = 62 + Math.min(14, sp * 0.55);
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * Math.min(1, dt * 3); camera.updateProjectionMatrix(); }
  }

  // ---------- başlat ----------
  function startGame(profile) {
    UI.startHud(profile);
    Player.build(scene, profile.company);
    const co = COMPANIES[profile.company];
    beacon.material.color.set(co.primary);
    updateCamera(0, true);
    started = true;
    setTimeout(() => UI.toast('📱 Telefonu aç (T) ve "Sipariş Al" de!', 'info', 4000), 600);
  }

  // menü arkasında yavaşça dönen kamera
  let menuAng = 0;
  function menuCamera(dt) {
    menuAng += dt * 0.05;
    camera.position.set(Math.cos(menuAng) * 160, 70, Math.sin(menuAng) * 160);
    camera.lookAt(0, 0, 0);
  }

  // ---------- döngü ----------
  let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsShow = 60, frameAvg = 16, resT = 0, mmT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000; last = now;
    if (!(dt > 0)) dt = 0.0001;
    tick(dt, now);
  }
  // test/hata ayıklama için: n kare ilerlet
  window.__paketat = { camera, scene, renderer, dbg: () => ({ camPos: camPos.toArray(), camLook: camLook.toArray(), camMode, camShake }) };
  window.__paketatStep =(n = 60, dt = 1 / 60) => { for (let i = 0; i < n; i++) { last += dt * 1000; tick(dt, last); } };
  function tick(dt, now) {
    if (dt > 0.1) dt = 0.1;
    fpsAcc += dt; fpsN++;
    if (fpsAcc >= 0.5) { fpsShow = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
    frameAvg = frameAvg * 0.95 + dt * 1000 * 0.05;

    // otomatik çözünürlük: kare süresi uzarsa çözünürlüğü düşür
    if (Settings.get('autoRes') && started) {
      resT += dt;
      if (resT > 1.0) {
        resT = 0;
        let ns = resScale;
        if (frameAvg > 21 && resScale > 0.55) ns = resScale - 0.1;
        else if (frameAvg < 14.5 && resScale < 1) ns = Math.min(1, resScale + 0.05);
        if (ns !== resScale) { resScale = ns; renderer.setPixelRatio(dprBase() * resScale); }
      }
    }

    if (!started) {
      Traffic.setView(camera.position.x, camera.position.z, 0, 0, 2000);
      Traffic.update(dt, null);
      City.update(dt);
      menuCamera(dt);
      sky.position.copy(camera.position);
      Toon.render(renderer, scene, camera, now / 1000);
      return;
    }
    if (!paused) {
      const sub = dt > 0.034 ? 2 : 1;
      readInput();
      for (let s = 0; s < sub; s++) Player.update(dt / sub, input);
      { const fx = Math.sin(Player.state.heading), fz = Math.cos(Player.state.heading); Traffic.setView(camera.position.x, camera.position.z, fx, fz, scene.fog.far + 10); }
      Traffic.update(dt, Player.state);
      City.update(dt);
      Orders.update(dt, Player.state);
      Rules.update(dt, Player.state);
      const p = Player.state;
      Sound.engine(p.speed, input.up, true);

      // hedef
      const t = Orders.target();
      if (t) {
        beacon.visible = zoneRing.visible = arrow.visible = true;
        beacon.position.set(t.x, 30, t.z);
        zoneRing.position.set(t.x, City.getHeight(t.x, t.z, 0.5) + 0.05, t.z);
        const a = Orders.state.active;
        zoneRing.material.color.set(a.inZone ? 0x33ff88 : a.phase === 'pickup' ? 0xffa020 : 0x33ccff);
        beacon.material.opacity = 0.22 + Math.sin(now / 300) * 0.06;
        const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
        arrow.position.set(p.x + fx * 2.2, p.y + 2.7, p.z + fz * 2.2);
        arrow.lookAt(t.x, p.y + 2.7, t.z);
        arrow.material.color.set(a.phase === 'pickup' ? 0xffa020 : 0x33ff88);
      } else beacon.visible = zoneRing.visible = arrow.visible = false;

      if (sun.castShadow) {
        sun.position.set(p.x - 60, 120, p.z + 40);
        sun.target.position.set(p.x, 0, p.z);
      }
      updateCamera(dt, false);
      UI.updateHud(dt, fpsShow);
      mmT -= dt;
      if (mmT <= 0) { mmT = 1 / 30; UI.drawMinimap(p, t); }
    }
    sky.position.copy(camera.position);
    Toon.render(renderer, scene, camera, now / 1000);
  }

  document.getElementById('loading').classList.add('hidden');
  UI.showMenu({
    onStart: (profile) => startGame(profile),
    onPause: () => togglePause(),
    onRespawn: () => respawn(),
    onSettings,
  });
  requestAnimationFrame(frame);
})();
