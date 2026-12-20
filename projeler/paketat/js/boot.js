// PAKETAT - açılış: Three.js modülünü yükler, 3D modelleri hazırlar, sonra oyun betiklerini sırayla çalıştırır
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

window.THREE = THREE;
window.RoundedBoxGeometry = RoundedBoxGeometry;

const loadTxt = document.getElementById('loadTxt');
const bar = document.getElementById('loadBar');
const setProgress = (p, txt) => { if (bar) bar.style.width = Math.round(p * 100) + '%'; if (txt && loadTxt) loadTxt.textContent = txt; };

// ---------- renk-boyama (tint) malzemesi ----------
// 'tint' köşe niteliği 1 olan yerler örnek rengini (araba boyası, tişört) alır, diğerleri kendi rengini korur.
function makeTintMaterial(MatClass = THREE.MeshLambertMaterial, params = {}) {
  const m = new MatClass(Object.assign({ vertexColors: true }, params));
  m.onBeforeCompile = sh => {
    const chunk = THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;', 'vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, tint );');
    sh.vertexShader = 'attribute float tint;\n' + sh.vertexShader.replace('#include <color_vertex>', chunk);
  };
  m.customProgramCacheKey = () => 'tint';
  return m;
}
window.makeTintMaterial = makeTintMaterial;

// ---------- model işleme ----------
function geometryFromParts(parts) {
  // parts: [{geo (indexed/nonindexed, world space), color:[r,g,b], tint:0|1}]
  let n = 0;
  const flat = parts.map(p => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo; n += g.attributes.position.count; return { g, p }; });
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), tint = new Float32Array(n);
  let o = 0;
  for (const { g, p } of flat) {
    const a = g.attributes.position.array;
    pos.set(a, o * 3);
    // çok koyu renkleri yumuşat (simsiyah yerine koyu gri-turkuaz): çizim tarzında göz yormaz
    const pc = p.tint ? p.color : [p.color[0] * 0.88 + 0.035, p.color[1] * 0.88 + 0.045, p.color[2] * 0.88 + 0.045];
    for (let i = 0; i < a.length / 3; i++) {
      col[(o + i) * 3] = pc[0]; col[(o + i) * 3 + 1] = pc[1]; col[(o + i) * 3 + 2] = pc[2];
      tint[o + i] = p.tint;
    }
    o += a.length / 3;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('tint', new THREE.BufferAttribute(tint, 1));
  geo.computeVertexNormals(); // indekssiz olduğu için düz (low-poly) gölgeleme
  return geo;
}

function matInfo(mat, tintNames) {
  const name = mat.name || '';
  const c = mat.color.clone();
  let tint = tintNames.some(t => name === t) ? 1 : 0;
  if (/window/i.test(name)) c.setRGB(0.2, 0.3, 0.33);
  if (/headlight/i.test(name)) c.setRGB(1.0, 0.92, 0.7);
  if (/taillight|brake/i.test(name)) c.setRGB(0.75, 0.16, 0.12);
  if (tint) c.setRGB(1, 1, 1);
  return { color: [c.r, c.g, c.b], tint };
}

function bakeCar(gltf, tintNames, targetLen) {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const parts = [];
  let lightZ = 0, lightN = 0;
  root.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    // sıkıştırılmış (normalize int16) konumları önce float'a çevir, yoksa dönüşümde kırpılır
    const src = o.geometry, pa = src.attributes.position;
    const fa = new Float32Array(pa.count * 3);
    for (let i = 0; i < pa.count; i++) { fa[i * 3] = pa.getX(i); fa[i * 3 + 1] = pa.getY(i); fa[i * 3 + 2] = pa.getZ(i); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(fa, 3));
    if (src.index) g.setIndex(src.index.clone());
    for (const gr of src.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
    g.applyMatrix4(o.matrixWorld);
    if (mats.length === 1) {
      const info = matInfo(mats[0], tintNames);
      parts.push({ geo: g, ...info });
      if (/headlight/i.test(mats[0].name)) { g.computeBoundingBox(); lightZ += (g.boundingBox.min.z + g.boundingBox.max.z) / 2; lightN++; }
    } else {
      for (const gr of g.groups) {
        const sub = g.index ? g.clone() : g.clone();
        sub.setIndex(Array.from(g.index.array.slice(gr.start, gr.start + gr.count)));
        parts.push({ geo: sub, ...matInfo(mats[gr.materialIndex], tintNames) });
      }
    }
  });
  const geo = geometryFromParts(parts);
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  // ön tarafı +z olsun
  if (lightN && lightZ / lightN < (bb.min.z + bb.max.z) / 2) geo.rotateY(Math.PI);
  geo.computeBoundingBox();
  const b2 = geo.boundingBox;
  const len = b2.max.z - b2.min.z;
  const s = targetLen ? targetLen / len : 1;
  geo.translate(-(b2.min.x + b2.max.x) / 2, -b2.min.y, -(b2.min.z + b2.max.z) / 2);
  geo.scale(s, s, s);
  geo.computeBoundingBox();
  const bf = geo.boundingBox;
  geo.computeBoundingSphere();
  return { geo, len: bf.max.z - bf.min.z, wid: bf.max.x - bf.min.x, height: bf.max.y };
}

function bakePed(gltf, targetH, frames = 8) {
  const root = gltf.scene;
  const skinned = [];
  root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
  const mixer = new THREE.AnimationMixer(root);
  const walk = gltf.animations.find(a => /walk/i.test(a.name));
  const idle = gltf.animations.find(a => /idle/i.test(a.name));
  const v = new THREE.Vector3();
  function snapshot() {
    root.updateMatrixWorld(true);
    const parts = [];
    for (const m of skinned) {
      m.skeleton.update();
      const src = m.geometry;
      const cnt = src.attributes.position.count;
      const arr = new Float32Array(cnt * 3);
      for (let i = 0; i < cnt; i++) {
        m.getVertexPosition(i, v);
        v.applyMatrix4(m.matrixWorld);
        arr[i * 3] = v.x; arr[i * 3 + 1] = v.y; arr[i * 3 + 2] = v.z;
      }
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      if (src.index) g.setIndex(src.index.clone());
      if (mats.length === 1 || !src.groups.length) {
        parts.push({ geo: g, ...pedMat(mats[0]) });
      } else {
        for (const gr of src.groups) {
          const sub = new THREE.BufferGeometry();
          sub.setAttribute('position', g.attributes.position);
          sub.setIndex(Array.from(src.index.array.slice(gr.start, gr.start + gr.count)));
          parts.push({ geo: sub, ...pedMat(mats[gr.materialIndex]) });
        }
      }
    }
    return geometryFromParts(parts);
  }
  function pedMat(mat) {
    const name = mat.name || '';
    const c = mat.color.clone();
    const tint = /^(shirt|undershirt)$/i.test(name) ? 1 : 0;
    if (tint) c.setRGB(1, 1, 1);
    return { color: [c.r, c.g, c.b], tint };
  }
  const out = { walk: [], idle: null };
  if (idle) { const a = mixer.clipAction(idle); a.play(); mixer.setTime(0.3); out.idle = snapshot(); a.stop(); }
  const wa = mixer.clipAction(walk); wa.play();
  for (let k = 0; k < frames; k++) { mixer.setTime(walk.duration * k / frames); out.walk.push(snapshot()); }
  if (!out.idle) out.idle = out.walk[0];
  // ölçek: boy targetH olsun, ayaklar y=0
  out.idle.computeBoundingBox();
  const bb = out.idle.boundingBox;
  const s = targetH / (bb.max.y - bb.min.y);
  const cx = (bb.min.x + bb.max.x) / 2, cz = (bb.min.z + bb.max.z) / 2;
  for (const g of [out.idle, ...out.walk]) { g.translate(-cx, -bb.min.y, -cz); g.scale(s, s, s); g.computeBoundingSphere(); }
  return out;
}

// ---------- yükleme ----------
const MODELS = {
  car_taxi: { kind: 'car', tint: [], len: 4.4 },
  car_sedan1: { kind: 'car', tint: ['Blue'], len: 4.4 },
  car_sedan2: { kind: 'car', tint: ['LightBlue'], len: 3.7 },
  car_suv: { kind: 'car', tint: ['White'], len: 4.6 },
  ped_man: { kind: 'ped', h: 1.76 },
  ped_woman_casual: { kind: 'ped', h: 1.66 },
  ped_woman_tank: { kind: 'ped', h: 1.64 },
  ped_character: { kind: 'ped', h: 1.74 },
};

async function loadModels() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const names = Object.keys(MODELS);
  const res = { cars: {}, peds: [] };
  let done = 0;
  await Promise.all(names.map(async n => {
    try {
      const g = await loader.loadAsync(`assets/models/${n}.glb`);
      const M = MODELS[n];
      if (M.kind === 'car') res.cars[n.replace('car_', '')] = bakeCar(g, M.tint, M.len);
      else res.peds.push(bakePed(g, M.h));
    } catch (e) { console.warn('Model yüklenemedi:', n, e); }
    done++;
    setProgress(0.1 + 0.6 * done / names.length, `Modeller hazırlanıyor... (${done}/${names.length})`);
  }));
  return res;
}

function loadScript(src) {
  return new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error(src));
    document.body.appendChild(s);
  });
}

(async () => {
  try {
    setProgress(0.05, 'Modeller indiriliyor...');
    window.ASSETS = await loadModels();
    const scripts = ['config', 'toon', 'city', 'traffic', 'player', 'orders', 'rules', 'audio', 'ui', 'main'];
    for (let i = 0; i < scripts.length; i++) {
      setProgress(0.7 + 0.3 * i / scripts.length, 'İstanbul inşa ediliyor...');
      await loadScript(`js/${scripts[i]}.js?v=${/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? Date.now() : (window.PAKETAT_VERSION || 1)}`);
    }
  } catch (e) {
    console.error(e);
    if (loadTxt) loadTxt.textContent = 'Oyun yüklenemedi: ' + e.message + ' — sayfayı yenile.';
  }
})();
