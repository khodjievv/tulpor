// Turns named nodes about X by a number of degrees (premultiplied), e.g. a skeleton root left Z-up.
// node tools/rotate-node.mjs in.glb out.glb "<node regex>" -90
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , src, dst, rx, deg] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const a = (Number(deg) * Math.PI) / 360;
const q = [Math.sin(a), 0, 0, Math.cos(a)];
const mul = (p, r) => [
  p[3] * r[0] + p[0] * r[3] + p[1] * r[2] - p[2] * r[1],
  p[3] * r[1] - p[0] * r[2] + p[1] * r[3] + p[2] * r[0],
  p[3] * r[2] + p[0] * r[1] - p[1] * r[0] + p[2] * r[3],
  p[3] * r[3] - p[0] * r[0] - p[1] * r[1] - p[2] * r[2],
];
const re = new RegExp(rx);
for (const n of doc.getRoot().listNodes()) {
  if (!re.test(n.getName())) continue;
  const t = n.getTranslation();
  // rotate the translation too, so the node turns about the scene origin
  const c = Math.cos(2 * a), s = Math.sin(2 * a);
  n.setTranslation([t[0], t[1] * c - t[2] * s, t[1] * s + t[2] * c]);
  n.setRotation(mul(q, n.getRotation()));
  console.log('turned', n.getName());
}
await io.write(dst, doc);
