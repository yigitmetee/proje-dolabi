// Model özetini yazdırır: node tools/inspect.mjs assets/raw/*.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/core';

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const root = doc.getRoot();
  let verts = 0, prims = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { prims++; verts += p.getAttribute('POSITION').getCount(); }
  const scene = root.listScenes()[0];
  const b = getBounds(scene);
  const r = v => v.map(x => x.toFixed(2)).join(',');
  console.log(`\n== ${f}\n verts=${verts} prims=${prims} meshes=${root.listMeshes().length} skins=${root.listSkins().length} textures=${root.listTextures().length}`);
  console.log(` bbox min=[${r(b.min)}] max=[${r(b.max)}]`);
  console.log(' materials: ' + root.listMaterials().map(m => `${m.getName()}(${r(m.getBaseColorFactor().slice(0, 3))}${m.getBaseColorTexture() ? ',tex' : ''})`).join(' '));
  console.log(' anims: ' + root.listAnimations().map(a => {
    let d = 0; for (const s of a.listSamplers()) { const arr = s.getInput().getArray(); d = Math.max(d, arr[arr.length - 1]); }
    return `${a.getName()}(${d.toFixed(2)}s)`;
  }).join(' '));
}
