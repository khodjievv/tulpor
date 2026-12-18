// Stands a Z-up model the right way up for glTF (Y-up): wraps the scene in a node turned -90° about X.
// node tools/upright.mjs in.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , src, dst] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const scene = doc.getRoot().listScenes()[0];
const wrap = doc.createNode('upright').setRotation([-Math.SQRT1_2, 0, 0, Math.SQRT1_2]);
for (const c of scene.listChildren()) { scene.removeChild(c); wrap.addChild(c); }
scene.addChild(wrap);
await io.write(dst, doc);
