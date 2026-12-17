// Gives a car real paint: node tools/paint.mjs in.glb out.glb "<material regex>" <colour>[@vecarz] [all]
//   colour: r,g,b (linear) | keep (leave the model's own colour) | vecarz (the red of the linked Ghost)
//   @vecarz: use the paint finish of the vecarz Rolls-Royce Ghost on Sketchfab (550ff3bc...):
//            metallic .97, roughness .36, full clear coat with no clear-coat roughness
// Every matching material that is not already dark trim gets the paint (pass "all" to include dark ones).
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat } from '@gltf-transform/extensions';
const [, , src, dst, rx, spec, all] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const cc = doc.createExtension(KHRMaterialsClearcoat);
const [col, fin] = spec.split('@');
const VEC = col === 'vecarz' || fin === 'vecarz';
const keep = col === 'keep';
const colour = col === 'vecarz' ? [0.32, 0.012, 0.02] : keep ? null : col.split(',').map(Number);
const re = new RegExp(rx, 'i');
for (const m of doc.getRoot().listMaterials()) {
  if (!re.test(m.getName())) continue;
  const f = m.getBaseColorFactor();
  if (!all && Math.max(f[0], f[1], f[2]) < 0.5) continue; // black trim that shares the paint name
  if (!keep) { m.setBaseColorTexture(null); m.setBaseColorFactor([...colour, f[3]]); }
  const light = Math.min(...(keep ? f : colour).slice(0, 3)) > 0.6; // white stays white: full metal would turn it silver
  m.setMetallicFactor(VEC ? (light ? 0.3 : 0.97) : 0.55);
  m.setRoughnessFactor(VEC ? 0.36 : 0.32);
  m.setMetallicRoughnessTexture(null);
  m.setExtension('KHR_materials_clearcoat', cc.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(VEC ? 0 : 0.04));
  console.log('paint', m.getName(), keep ? f.map((v) => v.toFixed(2)).join(',') : '');
}
await io.write(dst, doc);
