// Gives a car real paint: node tools/paint.mjs in.glb out.glb "<material regex>" r,g,b
// BeamNG-style models ship with a placeholder (pure red, or a tint mask) where the paint goes.
// Every matching material that is not already dark trim gets the colour as metallic paint with a clear coat.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat } from '@gltf-transform/extensions';
const [, , src, dst, rx, rgb, all] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const cc = doc.createExtension(KHRMaterialsClearcoat);
const colour = rgb.split(',').map(Number);
const re = new RegExp(rx, 'i');
for (const m of doc.getRoot().listMaterials()) {
  if (!re.test(m.getName())) continue;
  const f = m.getBaseColorFactor();
  if (!all && Math.max(f[0], f[1], f[2]) < 0.5) continue; // black trim that shares the paint name
  m.setBaseColorTexture(null);
  m.setBaseColorFactor([...colour, f[3]]);
  m.setMetallicFactor(0.55);
  m.setRoughnessFactor(0.32);
  m.setMetallicRoughnessTexture(null);
  m.setExtension('KHR_materials_clearcoat', cc.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0.04));
  console.log('paint', m.getName());
}
await io.write(dst, doc);
