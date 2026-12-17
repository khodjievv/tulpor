// Lists materials with their base colour and texture, to spot placeholder (magenta) materials.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
for (const m of doc.getRoot().listMaterials()) {
  const c = m.getBaseColorFactor().map((v) => v.toFixed(2)).join(',');
  const t = m.getBaseColorTexture();
  console.log(m.getName().padEnd(40), c, t ? t.getName() || t.getURI() || 'tex' : '-', m.getMetallicFactor().toFixed(2), m.getRoughnessFactor().toFixed(2));
}
