// Turns a rigidly skinned model (each piece bound 100% to one bone, as in game rips) into plain
// meshes that hang under their bones, so a door is a normal object we can swing on a hinge.
// node tools/unskin.mjs in.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';

const [, , src, dst] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const root = doc.getRoot();

const mul = (m, x, y, z, w) => [
  m[0] * x + m[4] * y + m[8] * z + m[12] * w,
  m[1] * x + m[5] * y + m[9] * z + m[13] * w,
  m[2] * x + m[6] * y + m[10] * z + m[14] * w,
];

let moved = 0, kept = 0;
for (const node of root.listNodes()) {
  const skin = node.getSkin();
  const mesh = node.getMesh();
  if (!skin || !mesh) continue;
  const joints = skin.listJoints();
  const ibm = skin.getInverseBindMatrices();
  const left = [];
  for (const prim of mesh.listPrimitives()) {
    const J = prim.getAttribute('JOINTS_0');
    const W = prim.getAttribute('WEIGHTS_0');
    if (!J || !W) { left.push(prim); continue; }
    // which bone carries each vertex
    const count = J.getCount();
    const j = [], w = [];
    let bone = -1, rigid = true;
    for (let i = 0; i < count && rigid; i++) {
      J.getElement(i, j); W.getElement(i, w);
      let best = 0;
      for (let k = 1; k < 4; k++) if (w[k] > w[best]) best = k;
      if (w[best] < 0.99) rigid = false;
      else if (bone === -1) bone = j[best];
      else if (bone !== j[best]) rigid = false;
    }
    if (!rigid || bone < 0) { left.push(prim); kept++; continue; }
    const m = ibm ? ibm.getElement(bone, []) : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const copy = prim.clone();
    const pos = prim.getAttribute('POSITION').clone();
    const v = [];
    for (let i = 0; i < pos.getCount(); i++) { pos.getElement(i, v); pos.setElement(i, mul(m, v[0], v[1], v[2], 1)); }
    copy.setAttribute('POSITION', pos);
    const nrm = prim.getAttribute('NORMAL');
    if (nrm) {
      const n2 = nrm.clone();
      for (let i = 0; i < n2.getCount(); i++) {
        n2.getElement(i, v);
        const r = mul(m, v[0], v[1], v[2], 0);
        const l = Math.hypot(r[0], r[1], r[2]) || 1;
        n2.setElement(i, [r[0] / l, r[1] / l, r[2] / l]);
      }
      copy.setAttribute('NORMAL', n2);
    }
    const tan = prim.getAttribute('TANGENT');
    if (tan) copy.setAttribute('TANGENT', null);
    copy.setAttribute('JOINTS_0', null).setAttribute('WEIGHTS_0', null);
    const piece = doc.createMesh(`${mesh.getName()}`).addPrimitive(copy);
    joints[bone].addChild(doc.createNode(`${mesh.getName() || node.getName()}`).setMesh(piece));
    moved++;
  }
  if (left.length === mesh.listPrimitives().length) continue;
  const rest = doc.createMesh(mesh.getName());
  for (const p of left) rest.addPrimitive(p);
  node.setMesh(left.length ? rest : null);
  if (!left.length) node.setSkin(null);
}
await doc.transform(prune());
await io.write(dst, doc);
console.log('moved', moved, 'kept skinned', kept);
