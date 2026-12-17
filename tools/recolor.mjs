// Sets the base colour of named materials: node tools/recolor.mjs in.glb out.glb name=r,g,b ...
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , src, dst, ...pairs] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src);
const want = Object.fromEntries(pairs.map((p) => { const [n, c] = p.split('='); return [n, c.split(',').map(Number)]; }));
for (const m of doc.getRoot().listMaterials()) {
  const c = want[m.getName()];
  if (c) { m.setBaseColorFactor([...c, m.getBaseColorFactor()[3]]); console.log('recolor', m.getName()); }
}
await io.write(dst, doc);
