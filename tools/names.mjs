import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const names = new Map();
for (const n of doc.getRoot().listNodes()) { const k = n.getName().replace(/[._]?\d+$/,''); names.set(k, (names.get(k)||0)+1); }
console.log([...names.entries()].map(([k,v])=>v>1?`${k}x${v}`:k).join(' | ').slice(0, +process.argv[3] || 3000));
