import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  console.log('==', f);
  for (const m of doc.getRoot().listMaterials()) {
    const c = m.getBaseColorFactor().map((v) => v.toFixed(2)).join(',');
    console.log(' ', m.getName().slice(-48).padEnd(48), m.getAlphaMode(), 'col', c, 'met', m.getMetallicFactor().toFixed(2), 'rgh', m.getRoughnessFactor().toFixed(2), m.getBaseColorTexture() ? 'TEX' : '', m.listExtensions().map((e) => e.extensionName.replace('KHR_materials_', '')).join(' '));
  }
}
