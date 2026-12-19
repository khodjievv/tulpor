// Prints every mesh node of a model with its size, middle and materials: node tools/tree.mjs file.glb [max lines]
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(process.argv[2]);
const r = (v) => v.map((x) => +x.toPrecision(3)).join(',');
const par = new Map(); for (const n of doc.getRoot().listNodes()) for (const c of n.listChildren()) par.set(c, n);
console.log('WHOLE', ...['min', 'max'].map((k) => r(getBounds(doc.getRoot().listScenes()[0])[k])));
let i = 0; for (const n of doc.getRoot().listNodes()) { if (!n.getMesh() || i++ >= (+process.argv[3] || 60)) continue; const b = getBounds(n); const t = n.getMesh().listPrimitives().reduce((s, p) => s + p.getIndices().getCount() / 3, 0); console.log(`${par.get(n)?.getName() || ''}/${n.getName()}`, t, '[' + r(b.min) + ' | ' + r(b.max) + ']', n.getMesh().listPrimitives().map((p) => p.getMaterial()?.getName()).join('+')); }
