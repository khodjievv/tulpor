// Works out how much light reaches every point of a car (ambient occlusion) and saves it to public/shade/<id>.bin (gzip):
// one byte per vertex, 0 = open, 255 = fully hidden, shapes in the order three.js walks the model.
// node tools/shade.mjs <id> [rays]     needs three-mesh-bvh: BVH=<path to its folder>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const base = process.env.BVH;
const { MeshBVH } = await import(pathToFileURL(base + '/node_modules/three-mesh-bvh/build/index.module.js'));
const THREE = await import(pathToFileURL(base + '/node_modules/three/build/three.module.js'));
const { keyOf: partOf } = await import('../src/parts.js');
const id = process.argv[2], RAYS = +(process.argv[3] || 40);
const file = `public/models/${id}.glb`;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
const raw = fs.readFileSync(file), json = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)));
const root = (await io.read(file)).getRoot(), meshes = root.listMeshes();

// the same key three.js uses to share one geometry between equal primitives
const keyOf = (p) => { const d = p.extensions?.KHR_draco_mesh_compression, a = (o) => Object.keys(o).sort().map((k) => k + ':' + o[k]).join(); return d ? `d${d.bufferView}:${p.indices}:${a(d.attributes)}` : `${p.indices}:${a(p.attributes)}:${p.mode}`; };
// what lies under the hood and the trunk lid is seen only when they are open: there the lids cast no shadow
const shapes = new Map(), tris = [], lidTris = { hood: [], trunk: [] };
const walk = (n, parent, above) => {
  const node = json.nodes[n], m = new THREE.Matrix4();
  const own = partOf(node.name || ''), lid = own ? (lidTris[own] ? own : null) : above;
  if (node.matrix) m.fromArray(node.matrix);
  else m.compose(new THREE.Vector3(...(node.translation || [0, 0, 0])), new THREE.Quaternion(...(node.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(node.scale || [1, 1, 1])));
  m.premultiply(parent);
  if (node.mesh !== undefined) json.meshes[node.mesh].primitives.forEach((jp, i) => {
    const prim = meshes[node.mesh].listPrimitives()[i], mat = json.materials?.[jp.material] || {};
    const pos = prim.getAttribute('POSITION').getArray(), nor = prim.getAttribute('NORMAL')?.getArray(), idx = prim.getIndices()?.getArray();
    const n3 = new THREE.Matrix3().getNormalMatrix(m), v = new THREE.Vector3(), P = new Float32Array(pos.length), N = new Float32Array(pos.length);
    for (let k = 0; k < pos.length; k += 3) {
      v.set(pos[k], pos[k + 1], pos[k + 2]).applyMatrix4(m).toArray(P, k);
      if (nor) v.set(nor[k], nor[k + 1], nor[k + 2]).applyMatrix3(n3).normalize().toArray(N, k);
    }
    const key = keyOf(jp);
    if (!shapes.has(key)) shapes.set(key, { P, N, count: pos.length / 3, lid });
    const name = (mat.name || '') + (node.name || '');
    const clear = mat.alphaMode === 'BLEND' || mat.extensions?.KHR_materials_transmission || /glass|window|windshield|shadow/i.test(name);
    if (!clear) for (let k = 0, c = idx ? idx.length : P.length / 3; k < c; k++) { const j = (idx ? idx[k] : k) * 3; (lid ? lidTris[lid] : tris).push(P[j], P[j + 1], P[j + 2]); }
  });
  for (const c of node.children || []) walk(c, m, lid);
};
for (const n of json.scenes[json.scene || 0].nodes) walk(n, new THREE.Matrix4(), null);

const shapeOf = (list) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(list), 3)); g.computeBoundingBox(); return g; };
const join = (...l) => [].concat(...l);
const geo = shapeOf(join(tris, lidTris.hood, lidTris.trunk));
const open = Object.entries(lidTris).filter(([, l]) => l.length).map(([k, l]) => {
  const box = shapeOf(l).boundingBox, s = box.getSize(new THREE.Vector3());
  box.min.x += s.x * 0.02; box.max.x -= s.x * 0.02; box.min.z += s.z * 0.02; box.max.z -= s.z * 0.02; box.min.y = -1e9;
  return { box, bvh: new MeshBVH(shapeOf(join(tris, ...Object.entries(lidTris).filter(([o]) => o !== k).map(([, v]) => v))), { maxLeafTris: 8 }) };
});
const size = geo.boundingBox.getSize(new THREE.Vector3()), L = Math.max(size.x, size.y, size.z), floor = geo.boundingBox.min.y;
const bvh = new MeshBVH(geo, { maxLeafTris: 8 });
const far = L * 0.22, lift = L * 0.0009;
const dirs = []; // even spread over the half-sphere, denser towards straight up (where light counts most)
for (let i = 0; i < RAYS; i++) { const r = Math.sqrt((i + 0.5) / RAYS), a = i * 2.399963; dirs.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]); }
const ray = new THREE.Ray(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(1, 0, 0);
const parts = [], counts = [];
for (const s of shapes.values()) {
  const out = new Uint8Array(s.count);
  const seen = new Map();
  for (let i = 0; i < s.count; i++) {
    const k = i * 3;
    n.fromArray(s.N, k);
    if (n.lengthSq() < 0.5) continue;
    const same = `${Math.round(s.P[k] / L * 8e3)},${Math.round(s.P[k + 1] / L * 8e3)},${Math.round(s.P[k + 2] / L * 8e3)},${Math.round(n.x * 5)},${Math.round(n.y * 5)},${Math.round(n.z * 5)}`;
    if (seen.has(same)) { out[i] = seen.get(same); continue; }
    t.crossVectors(Math.abs(n.y) < 0.9 ? up : side, n).normalize(); b.crossVectors(n, t);
    let hidden = 0;
    const under = !s.lid && open.find((o) => o.box.containsPoint(ray.origin.fromArray(s.P, k)));
    for (const d of dirs) {
      ray.direction.set(0, 0, 0).addScaledVector(t, d[0]).addScaledVector(b, d[1]).addScaledVector(n, d[2]);
      ray.origin.fromArray(s.P, k).addScaledVector(n, lift);
      const hit = (under ? under.bvh : bvh).raycastFirst(ray, THREE.DoubleSide, 0, far);
      let h = hit ? (1 - (hit.distance / far) ** 1.5) : 0;
      if (ray.direction.y < -0.05) { const g = (floor - ray.origin.y) / ray.direction.y; if (g < L * 0.2) h = Math.max(h, 0.75 * (1 - Math.max(0, g) / (L * 0.2))); }
      hidden += h;
    }
    out[i] = Math.round(Math.min(1, hidden / RAYS) * 63) * 4;
    seen.set(same, out[i]);
  }
  parts.push(out); counts.push(s.count);
}
const head = new Uint32Array([counts.length, ...counts]);
fs.mkdirSync('public/shade', { recursive: true });
const gz = zlib.gzipSync(Buffer.concat([Buffer.from(head.buffer), ...parts]), { level: 9 });
fs.writeFileSync(`public/shade/${id}.bin`, gz);
const all = Buffer.concat(parts); let sum = 0; for (const x of all) sum += x;
console.log(id, counts.length, 'shapes', all.length, 'points', (gz.length / 1024) | 0, 'KB, average', (sum / all.length / 252).toFixed(2));
