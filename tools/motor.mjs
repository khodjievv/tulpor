// Puts an engine under the hood of a car whose model came with an empty bay, taken from another car on the site
// (same maker or same engine family where possible, licences allowing). Works on public/models/<id>.glb in place and
// can be run again: an engine it added before is taken out first. Run tools/shade.mjs <id> afterwards.
//   node tools/motor.mjs m4 x5 ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRDracoMeshCompression } from '@gltf-transform/extensions';
import { copyToDocument, prune, dedup } from '@gltf-transform/functions';
import draco3d from 'draco3dgltf';

// take: meshes, box: [x0,x1,y0,y1,z0,z1] only triangles inside, mid: the donor's middle and deck height, at: where that point goes
const BMW = { from: 'x7', take: /^(Chassis0091|Chassis0021)_b/, box: [-0.86, 0.86, 0.7, 1.2, 0.95, 2.4], mid: [0, 1.12, 1.7] };
const V8 = { from: 'db11', take: /^amdb11_(engine_v8|intake_v8|engbaycrap|strutbrace)/, box: [-0.66, 0.66, 0.35, 0.97, 0.6, 2.0], mid: [0, 0.93, 1.25] };
export const CARS = {
  m4: { ...BMW, at: [-0.013, 0.86, 1.5], scale: [0.92, 0.95, 0.9] },
  x5: { ...BMW, at: [0, 1.08, 1.72], scale: [1, 1, 1] },
  xb7: { ...BMW, at: [0, 1.06, 1.57], scale: [0.93, 1, 0.94] },
  rrsport: { ...V8, at: [0, 1.1, 1.6], scale: [1.25, 1.15, 1.1] },
  defender: { ...V8, at: [0, 1.12, 1.8], scale: [1.15, 1.15, 1.0] },
};

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule(), 'draco3d.encoder': await draco3d.createEncoderModule() });
const donors = {};
for (const id of process.argv.slice(2)) {
  const job = CARS[id], file = `public/models/${id}.glb`;
  const src = (donors[job.from] ||= await io.read(`public/models/${job.from}.glb`)), doc = await io.read(file), root = doc.getRoot();
  for (const n of root.listNodes()) if (/^Motor_/.test(n.getName())) { n.getMesh()?.dispose(); n.dispose(); }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: true }));
  const buckets = new Map();
  const [x0, x1, y0, y1, z0, z1] = job.box;
  for (const n of src.getRoot().listNodes()) {
    if (!n.getMesh() || !job.take.test(n.getName())) continue;
    const M = n.getWorldMatrix();
    for (const p of n.getMesh().listPrimitives()) {
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), U = p.getAttribute('TEXCOORD_0'), I = p.getIndices().getArray(), mat = p.getMaterial();
      if (/glass/i.test(mat.getName()) || mat.getAlphaMode() === 'BLEND') continue;
      if (!buckets.has(mat)) buckets.set(mat, { pos: [], nor: [], uv: [], idx: [] });
      const b = buckets.get(mat), seen = new Map(), v = [], q = [], w = [];
      const at = (i) => { P.getElement(i, v); return [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); };
      for (let t = 0; t < I.length; t += 3) {
        const c = [0, 1, 2].map((k) => at(I[t + k]));
        if (!c.every(([x, y, z]) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && z >= z0 && z <= z1)) continue;
        const flip = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]) < 0;
        for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
          const i = I[t + k];
          if (!seen.has(i)) {
            seen.set(i, b.pos.length / 3);
            const s = job.turn ? -1 : 1, [x, y, z] = c[k], S = job.scale;
            b.pos.push((x - job.mid[0]) * s * S[0] + job.at[0], (y - job.mid[1]) * S[1] + job.at[1], (z - job.mid[2]) * s * S[2] + job.at[2]);
            N.getElement(i, q);
            const m = [0, 1, 2].map((r) => M[r] * q[0] + M[4 + r] * q[1] + M[8 + r] * q[2]), e = [m[0] * s / S[0], m[1] / S[1], m[2] * s / S[2]], l = Math.hypot(...e) || 1;
            b.nor.push(...e.map((a) => a / l));
            if (U) { U.getElement(i, w); b.uv.push(w[0], w[1]); } else b.uv.push(0, 0);
          }
          b.idx.push(seen.get(i));
        }
      }
    }
  }
  const mats = [...buckets.keys()].filter((m) => buckets.get(m).idx.length);
  const map = copyToDocument(doc, src, mats), buf = root.listBuffers()[0];
  let total = 0;
  const home = root.listNodes().find((n) => n.getName() === 'body') || null, scene = root.listScenes()[0];
  mats.forEach((m, i) => {
    const b = buckets.get(m), copy = map.get(m); copy.setName(`Motor_${i}`);
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    const prim = doc.createPrimitive().setMaterial(copy).setAttribute('POSITION', acc('VEC3', new Float32Array(b.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(b.nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(b.uv)))
      .setIndices(acc('SCALAR', new Uint32Array(b.idx)));
    const node = doc.createNode(`Motor_${i}`).setMesh(doc.createMesh(`Motor_${i}`).addPrimitive(prim));
    const flat = home && home.getWorldMatrix().every((v, k) => Math.abs(v - (k % 5 === 0 ? 1 : 0)) < 1e-6);
    (flat ? home : scene).addChild(node);
    total += b.idx.length / 3;
  });
  for (const b of root.listBuffers().slice(1)) { for (const a of root.listAccessors()) if (a.getBuffer() === b) a.setBuffer(buf); b.dispose(); }
  await doc.transform(dedup({ propertyTypes: ['Texture'] }));
  doc.createExtension(KHRDracoMeshCompression).setRequired(true).setEncoderOptions({ method: KHRDracoMeshCompression.EncoderMethod.EDGEBREAKER, encodeSpeed: 5, decodeSpeed: 5, quantizationBits: { POSITION: 14, NORMAL: 10, COLOR: 8, TEX_COORD: 12, GENERIC: 12 } });
  await io.write(file, doc);
  console.log(id, total, 'triangles from', job.from);
}
