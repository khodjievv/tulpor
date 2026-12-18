// Lists the loose pieces (connected islands) inside the meshes whose name or material matches, biggest first.
// node tools/islands.mjs in.glb "<regex>" [count]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , src, rx, top = 25] = process.argv;
const S = +(process.env.S || 1);
const re = new RegExp(rx, 'i');
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(src);
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix();
  mesh.listPrimitives().forEach((prim, pi) => {
    if (!re.test(node.getName() + ' ' + prim.getMaterial()?.getName())) return;
    const pos = prim.getAttribute('POSITION'), idx = prim.getIndices() || { getArray: () => Int32Array.from({ length: prim.getAttribute('POSITION').getCount() }, (_, i) => i) };
    const n = pos.getCount(), key = new Map(), weld = new Int32Array(n), v = [0, 0, 0], P = [];
    for (let i = 0; i < n; i++) {
      pos.getElement(i, v);
      const w = [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); P.push(w);
      const k = process.env.RAW ? i : v.map((x) => x.toPrecision(5)).join() + (process.env.UV ? prim.getAttribute('TEXCOORD_0').getElement(i, []).map((x) => x.toFixed(4)).join() : '') + (process.env.NOR ? prim.getAttribute('NORMAL').getElement(i, []).map((x) => x.toFixed(1)).join() : ''); if (!key.has(k)) key.set(k, i); weld[i] = key.get(k);
    }
    const par = Int32Array.from({ length: n }, (_, i) => i);
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    const I = idx.getArray();
    for (let i = 0; i < I.length; i += 3) { const a = find(weld[I[i]]); for (const b of [I[i + 1], I[i + 2]]) par[find(weld[b])] = a; }
    const g = new Map();
    for (let i = 0; i < I.length; i += 3) { const r = find(weld[I[i]]); let e = g.get(r); if (!e) g.set(r, e = { t: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); e.t++; for (const q of [I[i], I[i + 1], I[i + 2]]) for (let a = 0; a < 3; a++) { e.lo[a] = Math.min(e.lo[a], P[q][a]); e.hi[a] = Math.max(e.hi[a], P[q][a]); } }
    const list = [...g.values()].sort((a, b) => b.t - a.t);
    console.log(`# ${node.getName()} [${prim.getMaterial()?.getName()}] tris ${I.length / 3}, pieces ${list.length}`);
    list.slice(0, +top).forEach((e, i) => console.log(i, e.t, e.lo.map((x) => (x*S).toFixed(2)).join(), '->', e.hi.map((x) => (x*S).toFixed(2)).join()));
  });
}
