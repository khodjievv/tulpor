// What lies under a point of a car, from the top down: node tools/down.mjs <id> x z
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
const [id, x, z] = [process.argv[2], +process.argv[3], +process.argv[4]], doc = await io.read(`public/models/${id}.glb`), out = [];
for (const n of doc.getRoot().listNodes()) for (const p of n.getMesh()?.listPrimitives() || []) {
  const M = n.getWorldMatrix(), P = p.getAttribute('POSITION'), I = p.getIndices().getArray(), v = [];
  const at = (i) => { P.getElement(i, v); return [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); };
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [at(I[t]), at(I[t + 1]), at(I[t + 2])], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-12) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, w = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d;
    if (u >= 0 && w >= 0 && u + w <= 1) out.push([u * a[1] + w * b[1] + (1 - u - w) * c[1], n.getName(), p.getMaterial().getName()]); } }
console.log('##', id, x, z); for (const o of out.sort((p, q) => q[0] - p[0]).slice(0, 9)) console.log(' ', o[0].toFixed(3), o[1], o[2]);
