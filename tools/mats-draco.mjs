// node tools/mats-draco.mjs file.glb ...  — material list of a compressed model
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
for (const f of process.argv.slice(2)) {
  const d = await io.read(f);
  console.log('==', f);
  for (const m of d.getRoot().listMaterials()) {
    const c = m.getBaseColorFactor().map((v) => v.toFixed(2)).join(',');
    if (m.getExtension('KHR_materials_clearcoat') || /paint|body|carroz|^amdb11$/i.test(m.getName())) console.log('  ', m.getName(), c, m.getMetallicFactor().toFixed(2), m.getRoughnessFactor().toFixed(2), m.getBaseColorTexture() ? 'tex' : '');
  }
}
