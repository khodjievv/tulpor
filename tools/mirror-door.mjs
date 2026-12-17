// Game rips often hold only one door per pair and mirror it at runtime. This copies a door
// subtree, mirrors it across the car (x) and renames it, so both sides have a real door.
// node tools/mirror-door.mjs in.glb out.glb root_boneDoorLF LF RF
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const [, , src, dst, rootName, from, to] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const nodes = doc.getRoot().listNodes();
const door = nodes.find((n) => n.getName() === rootName);
const parent = nodes.find((n) => n.listChildren().includes(door));
const rename = (s) => s.replaceAll(from, to).replace(/L_a/g, 'R_a').replace(/MirrorL/g, 'MirrorR').replace(/wingMirrorL/g, 'wingMirrorR');
const copy = (n) => {
  const c = doc.createNode(rename(n.getName())).setTranslation(n.getTranslation()).setRotation(n.getRotation()).setScale(n.getScale());
  if (n.getMesh()) c.setMesh(n.getMesh());
  for (const k of n.listChildren()) c.addChild(copy(k));
  return c;
};
const wrap = doc.createNode(`mirror_${rename(rootName)}`).setScale([-1, 1, 1]);
wrap.addChild(copy(door));
parent.addChild(wrap);
// drop the empty bone that was waiting for the other door
for (const n of nodes) if (n.getName() === rename(rootName) && !n.listChildren().some((k) => k.getMesh())) n.dispose();
await io.write(dst, doc);
console.log('mirrored', rootName, '->', rename(rootName));
