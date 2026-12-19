// node_modules/three içinden oyunun kullandığı dosyaları vendor/three altına kopyalar: node tools/vendor.mjs
import fs from 'node:fs';
import path from 'node:path';

const SRC = 'node_modules/three';
const DST = 'vendor/three';
const FILES = [
  ['build/three.module.js', 'three.module.js'],
  ['build/three.core.js', 'three.core.js'],
  ['examples/jsm/loaders/GLTFLoader.js', 'addons/loaders/GLTFLoader.js'],
  ['examples/jsm/utils/BufferGeometryUtils.js', 'addons/utils/BufferGeometryUtils.js'],
  ['examples/jsm/utils/SkeletonUtils.js', 'addons/utils/SkeletonUtils.js'],
  ['examples/jsm/libs/meshopt_decoder.module.js', 'addons/libs/meshopt_decoder.module.js'],
  ['examples/jsm/geometries/RoundedBoxGeometry.js', 'addons/geometries/RoundedBoxGeometry.js'],
  ['LICENSE', 'LICENSE'],
];
fs.rmSync(DST, { recursive: true, force: true });
for (const [s, d] of FILES) {
  const to = path.join(DST, d);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(path.join(SRC, s), to);
}
const v = JSON.parse(fs.readFileSync(path.join(SRC, 'package.json'), 'utf8')).version;
console.log('three', v, '->', DST);
