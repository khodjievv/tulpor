import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  console.log('==', f.split('/').pop(), doc.getRoot().listMaterials().map((m) => m.getName().replace(/MercedesAMG_G63SUVRewardRecycled_2020/,'').slice(0,40) + (m.getBaseColorTexture() ? '*' : '')).join(' | ').slice(0, 2500));
}
