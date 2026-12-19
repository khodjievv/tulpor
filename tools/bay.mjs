// Lists the meshes whose middle lies in a box: node tools/bay.mjs file.glb x y0 y1 z0 z1
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import draco3d from 'draco3dgltf';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.decoder': await draco3d.createDecoderModule() });
const doc = await io.read(process.argv[2]); const [x, y0, y1, z0, z1] = process.argv.slice(3).map(Number);
const par = new Map(); for (const n of doc.getRoot().listNodes()) for (const c of n.listChildren()) par.set(c, n);
const B = getBounds(doc.getRoot().listScenes()[0]); console.log('WHOLE', B.min.map((v) => v.toFixed(2)).join(), B.max.map((v) => v.toFixed(2)).join());
for (const n of doc.getRoot().listNodes()) { if (!n.getMesh()) continue; const b = getBounds(n), c = b.min.map((v, i) => (v + b.max[i]) / 2);
  if (Math.abs(c[0] - (+process.argv[8] || 0)) > x || c[1] < y0 || c[1] > y1 || c[2] < z0 || c[2] > z1) continue;
  console.log(`${par.get(n)?.getName() || ''}/${n.getName()}`, n.getMesh().listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0), '[' + b.min.map((v) => v.toFixed(2)) + ' | ' + b.max.map((v) => v.toFixed(2)) + ']', n.getMesh().listPrimitives().map((p) => p.getMaterial()?.getName()).join('+')); }
