// Fewer triangles without a visible change: nothing moves by more than `mm` millimetres, crumbs smaller than that go.
//   node tools/lighten.mjs in.glb out.glb 1.5 'materials to keep smooth'
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier as S } from 'meshoptimizer';
const [, , src, dst, mm = '1.5'] = process.argv;
await S.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src);
await doc.transform(weld());
let a = 0, b = 0, twice = 0;
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
  let I = new Uint32Array(p.getIndices().getArray()); const P = new Float32Array(p.getAttribute('POSITION').getArray()), N = new Float32Array(p.getAttribute('NORMAL').getArray());
  // some models carry every face twice, once for each side; the materials already show both sides
  const before = I.length / 3, ids = new Map(), id = (i) => { const k = [0, 1, 2].map((q) => Math.round(P[i * 3 + q] * 2e4)).join(); if (!ids.has(k)) ids.set(k, ids.size); return ids.get(k); }, seen = new Set(), keep = [];
  for (let i = 0; i < I.length; i += 3) { const k = [id(I[i]), id(I[i + 1]), id(I[i + 2])].sort((x, y) => x - y).join(); if (seen.has(k)) continue; seen.add(k); keep.push(I[i], I[i + 1], I[i + 2]); }
  I = new Uint32Array(keep); twice += before - I.length / 3;
  const [out] = S.simplifyWithAttributes(I, P, 3, N, 3, [0.01, 0.01, 0.01], null, 0, mm / 1000, ['ErrorAbsolute', 'Prune', ...(process.argv[5] && !new RegExp(process.argv[5]).test(p.getMaterial().getName()) ? ['Permissive'] : [])]);
  a += before; b += out.length / 3;
  if (!out.length) { p.dispose(); continue; }
  p.getIndices().setArray(out);
}
await doc.transform(prune());
await io.write(dst, doc);
console.log(dst, a, '->', b, 'doubles', twice);
