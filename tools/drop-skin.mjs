// Ignores a broken rig: removes skins so every mesh shows its bind-pose shape at its own node.
// node tools/drop-skin.mjs in.glb out.glb
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
const [, , src, dst] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
for (const n of doc.getRoot().listNodes()) {
  if (!n.getSkin()) continue;
  n.setSkin(null);
  for (const p of n.getMesh()?.listPrimitives() || []) p.setAttribute('JOINTS_0', null).setAttribute('WEIGHTS_0', null);
}
await doc.transform(prune());
await io.write(dst, doc);
