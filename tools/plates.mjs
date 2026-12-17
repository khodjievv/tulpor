import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const RX = /(plate|licen|number|nomer|kenteken|registr)/i;
  const mats = doc.getRoot().listMaterials().filter((m) => RX.test(m.getName())).map((m) => m.getName() + (m.getBaseColorTexture() ? '[tex]' : ''));
  const nodes = doc.getRoot().listNodes().filter((n) => RX.test(n.getName()) || RX.test(n.getMesh()?.getName() || '')).map((n) => n.getName());
  console.log('==', f.split('/').pop(), 'mats:', mats.join(', '), '| nodes:', nodes.slice(0, 8).join(', '));
}
