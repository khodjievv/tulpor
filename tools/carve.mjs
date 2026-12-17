// Moves the triangles of one mesh that sit inside given boxes (model space) into their own named nodes,
// e.g. rear side windows that were modelled as part of the roof, so they can travel with their doors.
// node tools/carve.mjs in.glb out.glb "<mesh node regex>" '{"name":[x0,x1,y0,y1,z0,z1], ...}'
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , src, dst, rx, boxesJson] = process.argv;
const boxes = Object.entries(JSON.parse(boxesJson));
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const re = new RegExp(rx, 'i');
const nodes = doc.getRoot().listNodes();
for (const node of nodes) {
  if (!node.getMesh() || !re.test(node.getName())) continue;
  const parent = nodes.find((n) => n.listChildren().includes(node));
  const M = node.getWorldMatrix();
  const w = (v) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]];
  for (const prim of node.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    const idx = prim.getIndices();
    const arr = idx.getArray();
    const keep = [], take = Object.fromEntries(boxes.map(([k]) => [k, []]));
    const v = [];
    for (let t = 0; t < arr.length; t += 3) {
      const c = [0, 0, 0];
      for (let j = 0; j < 3; j++) { const p = w(pos.getElement(arr[t + j], v)); c[0] += p[0] / 3; c[1] += p[1] / 3; c[2] += p[2] / 3; }
      const hit = boxes.find(([, b]) => c[0] >= b[0] && c[0] <= b[1] && c[1] >= b[2] && c[1] <= b[3] && c[2] >= b[4] && c[2] <= b[5]);
      (hit ? take[hit[0]] : keep).push(arr[t], arr[t + 1], arr[t + 2]);
    }
    for (const [name, list] of Object.entries(take)) {
      if (!list.length) continue;
      const p2 = prim.clone();
      p2.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(list)).setBuffer(idx.getBuffer()));
      const n2 = doc.createNode(name).setTranslation(node.getTranslation()).setRotation(node.getRotation()).setScale(node.getScale()).setMesh(doc.createMesh(name).addPrimitive(p2));
      (parent || doc.getRoot().listScenes()[0]).addChild(n2);
      console.log(name, list.length / 3, 'triangles');
    }
    idx.setArray(new Uint32Array(keep));
  }
}
await io.write(dst, doc);
