// Cuts doors, hood and trunk out of a car whose body is one merged mesh, so the site can open them.
// Every triangle whose centre falls inside a part's region (measured in fractions of the car's
// length, width and height) moves into its own node, grouped under door_fl / door_fr / door_rl /
// door_rr / hood / trunk. The site's parts.js finds those names and hinges them.
//
// usage: node tools/split-parts.mjs in.glb out.glb '{"front":1, ...overrides}'
//   front: +1 if the nose points to +X/+Z (the long axis), -1 otherwise
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [inF, outF, cfgJson = '{}'] = process.argv.slice(2);
const cfg = {
  front: 1,
  fd: [0.47, 0.665], // front door, along the length (0 = rear bumper, 1 = front bumper)
  rd: [0.275, 0.47], // rear door
  dw: 0.7, // doors: how far out from the centre line (0..1 of half width)
  dh: [0.2, 0.86], // doors: height band (0 = ground, 1 = roof)
  hood: { u: 0.74, h: 0.58, w: 0.94 },
  trunk: { u: 0.045, h: [0.24, 0.9], w: 0.94 },
  skip: 'tire|tyre|wheel|rim|brake|disc|disk|calip|rotor',
  ...JSON.parse(cfgJson),
};
const SKIP = new RegExp(cfg.skip, 'i');
const GLASS = /glass|window|vehglass|windo|windshield/i;

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inF);
const root = doc.getRoot();
const scene = root.getDefaultScene() || root.listScenes()[0];
const bb = getBounds(scene);
const size = bb.max.map((v, i) => v - bb.min[i]);
const L = size[0] > size[2] ? 0 : 2, W = L === 0 ? 2 : 0;
const centerW = (bb.min[W] + bb.max[W]) / 2, halfW = size[W] / 2;

function regionOf(p, matName) {
  const u = cfg.front > 0 ? (p[L] - bb.min[L]) / size[L] : (bb.max[L] - p[L]) / size[L];
  const lat = p[W] - centerW, w = Math.abs(lat) / halfW;
  const h = (p[1] - bb.min[1]) / size[1];
  const side = lat > 0 ? 'l' : 'r';
  if (w >= cfg.dw && h >= cfg.dh[0] && h <= cfg.dh[1]) {
    if (u >= cfg.fd[0] && u < cfg.fd[1]) return 'door_f' + side;
    if (u >= cfg.rd[0] && u < cfg.rd[1]) return 'door_r' + side;
  }
  if (cfg.hood && u >= cfg.hood.u && h >= cfg.hood.h && w <= cfg.hood.w && !GLASS.test(matName)) return 'hood';
  if (cfg.trunk && u <= cfg.trunk.u && h >= cfg.trunk.h[0] && h <= cfg.trunk.h[1] && w <= cfg.trunk.w) return 'trunk';
  return null;
}

const xf = (m, v) => [
  m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
  m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
  m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
];

const groups = {};
const groupNode = (key) => (groups[key] ||= (() => { const g = doc.createNode(key); scene.addChild(g); return g; })());
const buffer = root.listBuffers()[0];
const counts = {};
let n = 0;

for (const node of root.listNodes()) {
  let mesh = node.getMesh();
  if (!mesh || Object.values(groups).includes(node)) continue;
  const wm = node.getWorldMatrix();
  // a mesh shared by several nodes gets its own copy here, so cutting it does not touch the others
  if (mesh.listParents().filter((p) => p.propertyType === 'Node').length > 1) {
    const copy = doc.createMesh(mesh.getName());
    for (const prim of mesh.listPrimitives()) copy.addPrimitive(prim.clone());
    node.setMesh(copy);
    mesh = copy;
  }
  for (const prim of mesh.listPrimitives()) {
    if (prim.getMode() !== 4) continue; // triangles only
    const matName = prim.getMaterial()?.getName() || '';
    const wheelish = SKIP.test(matName) || SKIP.test(node.getName()); // wheels never go with doors or the hood
    const pos = prim.getAttribute('POSITION');
    let idx = prim.getIndices();
    const count = idx ? idx.getCount() : pos.getCount();
    const get = idx ? (i) => idx.getScalar(i) : (i) => i;
    const buckets = { keep: [] };
    const a = [], b = [], c = [];
    for (let t = 0; t < count; t += 3) {
      const i0 = get(t), i1 = get(t + 1), i2 = get(t + 2);
      pos.getElement(i0, a); pos.getElement(i1, b); pos.getElement(i2, c);
      const centre = xf(wm, [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
      let key = regionOf(centre, matName) || 'keep';
      if (wheelish && key !== 'trunk') key = 'keep';
      (buckets[key] ||= []).push(i0, i1, i2);
    }
    let keys = Object.keys(buckets).filter((k) => k !== 'keep' && buckets[k].length);
    if (!keys.length) continue;
    if (cfg.whole) {
      // models made of many small objects: an object goes whole to the part most of it sits in, or stays
      const best = keys.sort((x, y) => buckets[y].length - buckets[x].length)[0];
      if (buckets[best].length / count < cfg.whole) continue;
      const all = [];
      for (let t = 0; t < count; t++) all.push(get(t));
      for (const k of Object.keys(buckets)) buckets[k] = [];
      buckets[best] = all;
      keys = [best];
    }
    // a small object that is nearly all inside one part goes over whole
    const total = count;
    if (keys.length === 1 && buckets[keys[0]].length / total >= 0.85) { buckets[keys[0]].push(...buckets.keep); buckets.keep = []; }
    const mkIdx = (arr) => {
      const big = pos.getCount() > 65535;
      return doc.createAccessor().setType('SCALAR').setArray(big ? new Uint32Array(arr) : new Uint16Array(arr)).setBuffer(buffer);
    };
    for (const k of keys) {
      const part = prim.clone().setIndices(mkIdx(buckets[k]));
      const m = doc.createMesh(`${k}_${n}`).addPrimitive(part);
      const pn = doc.createNode(`${k}_${n++}`).setMesh(m).setMatrix(wm);
      groupNode(k).addChild(pn);
      counts[k] = (counts[k] || 0) + buckets[k].length / 3;
    }
    if (buckets.keep.length) prim.setIndices(mkIdx(buckets.keep));
    else mesh.removePrimitive(prim);
  }
}
// everything that stays becomes one flat "body" group (world positions kept), so it can be merged
// into a few draw calls without being merged into the doors
const body = doc.createNode('body');
scene.addChild(body);
const partNodes = new Set(Object.values(groups).flatMap((g) => g.listChildren()));
for (const node of root.listNodes()) {
  const mesh = node.getMesh();
  if (!mesh || partNodes.has(node) || !mesh.listPrimitives().length) continue;
  body.addChild(doc.createNode(node.getName()).setMesh(mesh).setMatrix(node.getWorldMatrix()));
  node.setMesh(null);
}
await io.write(outF, doc);
console.log('axis', 'xyz'[L], 'size', size.map((v) => +v.toFixed(3)).join(' x '), 'triangles moved:', JSON.stringify(Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Math.round(v)]))));
