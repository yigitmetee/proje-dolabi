// Ham modelleri oyun için sadeleştirir ve sıkıştırır: node tools/optimize.mjs
// assets/raw/*.glb  ->  assets/models/*.glb
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, resample, meshopt, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

const SRC = 'assets/raw', DST = 'assets/models';
fs.mkdirSync(DST, { recursive: true });

// hangi dosya, ne kadar sadeleşsin, hangi animasyonlar kalsın
const JOBS = {
  car_taxi: { ratio: 0.35 },
  car_sedan1: { ratio: 0.35 },
  car_sedan2: { ratio: 0.35 },
  car_suv: { ratio: 0.35 },
  ped_man: { ratio: 0.5, anims: [/Man_Walk$/, /Man_Idle$/] },
  ped_woman_casual: { ratio: 0.5, anims: [/Female_Walk$/, /Female_Idle$/] },
  ped_woman_tank: { ratio: 0.5, anims: [/Female_Walk$/, /Female_Idle$/] },
  ped_character: { ratio: 0.5, anims: [/^CharacterArmature\|Walk$/, /^CharacterArmature\|Idle$/] },
};

const count = doc => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((a, p) => a + p.getAttribute('POSITION').getCount(), 0), 0);

for (const [name, job] of Object.entries(JOBS)) {
  const src = path.join(SRC, name + '.glb');
  if (!fs.existsSync(src)) { console.log('yok:', src); continue; }
  const doc = await io.read(src);
  const root = doc.getRoot();
  const before = count(doc);
  for (const a of root.listAnimations()) {
    const keep = job.anims && job.anims.some(r => r.test(a.getName()));
    if (!keep) a.dispose();
  }
  await doc.transform(
    dedup(),
    prune(),
    resample(),
    weld(),
    join({ keepNamed: false }),
    simplify({ simplifier: MeshoptSimplifier, ratio: job.ratio, error: 0.002, lockBorder: false }),
    prune(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
  );
  const out = path.join(DST, name + '.glb');
  await io.write(out, doc);
  console.log(`${name}: ${before} -> ${count(doc)} köşe, ${(fs.statSync(src).size / 1024).toFixed(0)} KB -> ${(fs.statSync(out).size / 1024).toFixed(0)} KB, animasyon: ${root.listAnimations().map(a => a.getName()).join(', ') || '-'}`);
}
