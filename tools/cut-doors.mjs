// For a car that came as one shell (Rolls-Royce Cullinan): cuts its doors and tailgate out along clean straight lines,
// splitting triangles exactly on the line, and gives every cut edge some depth so the open door is not a paper sheet.
//   node tools/cut-doors.mjs in.glb out.glb   (metres, nose at +z; shapes are drawn in the side view [z, y] or the rear view [x, y])
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const [, , src, dst] = process.argv;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(src), scene = doc.getRoot().listScenes()[0], buf = doc.getRoot().listBuffers()[0];
const FRONT = [[1.05, 0.365], [1.1, 1.2], [1.12, 1.232], [0.56, 1.66], [0.28, 1.735], [-0.195, 1.752], [-0.075, 0.365]];
const REAR = [[-0.085, 0.365], [-0.205, 1.752], [-0.845, 1.742], [-0.965, 1.23], [-0.965, 0.365]];
const GATE = [[-0.6, 1.0], [0.6, 1.0], [0.6, 1.2], [0.53, 1.62], [-0.53, 1.62], [-0.6, 1.2]];
const SIDE = /^(main_col|kuz_bl|kuz_cr|glass|dver_cr|inter|mirrors|zercalo)/;
const parts = [
  ...[[1, 'l'], [-1, 'r']].flatMap(([s, k]) => [['door_f' + k, FRONT], ['door_r' + k, REAR]].map(([name, poly]) => ({ name, poly, uv: (p) => [p[2], p[1]], in: [-s, 0, 0], depth: 0.06, ok: (n, t) => SIDE.test(n) && t.every((p) => p.p[0] * s > (n === 'inter' && p.p[1] > 1.24 ? 0.66 : 0.52)) }))),
  { name: 'trunk', poly: GATE, uv: (p) => [p[0], p[1]], in: [0, 0, 1], depth: 0.05, ok: (n, t) => /^(main_col|kuz_bl|kuz_cr|glass|logo_trunk)/.test(n) && t.every((p) => p.p[2] < -1.85) },
];
const area = (q) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0);
const grow = (q, d) => { // push every side out by d
  const s = Math.sign(area(q)), L = q.map((a, i) => { const b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = [(b[1] - a[1]) / l * s, -(b[0] - a[0]) / l * s]; return { n, c: n[0] * a[0] + n[1] * a[1] + d }; });
  return L;
};
const mix = (a, b, t) => ({ p: a.p.map((v, i) => v + (b.p[i] - v) * t), n: a.n.map((v, i) => v + (b.n[i] - v) * t), t: a.t.map((v, i) => v + (b.t[i] - v) * t) });
function split(poly, side, uv) { // poly: list of corners; returns [inside, outside, the cut]
  const d = poly.map((v) => { const q = uv(v.p); return side.n[0] * q[0] + side.n[1] * q[1] - side.c; });
  const I = [], O = [], cut = [];
  poly.forEach((a, i) => {
    const j = (i + 1) % poly.length, b = poly[j];
    (d[i] <= 0 ? I : O).push(a);
    if (d[i] <= 0 !== d[j] <= 0) { const m = mix(a, b, d[i] / (d[i] - d[j])); I.push(m); O.push(m); cut.push(m); }
  });
  return [I, O, cut];
}
function carve(tri, lines, uv) { // the piece inside the shape, the pieces outside, and the inside's cut edges
  let cur = tri; const out = [], edges = [];
  for (const s of lines) { if (cur.length < 3) break; const [I, O] = split(cur, s, uv); if (O.length >= 3) out.push(O); cur = I; }
  if (cur.length < 3) return { inside: null, out: [tri], edges };
  for (let i = 0; i < cur.length; i++) { const a = cur[i], b = cur[(i + 1) % cur.length], A = uv(a.p), B = uv(b.p); for (const s of lines) { const e = (q) => Math.abs(s.n[0] * q[0] + s.n[1] * q[1] - s.c) < 1e-6; if (e(A) && e(B)) edges.push([a, b]); } }
  return { inside: cur, out, edges };
}
const dark = doc.createMaterial('jamb').setBaseColorFactor([0.012, 0.012, 0.013, 1]).setMetallicFactor(0).setRoughnessFactor(0.6).setDoubleSided(true);
const groups = {}; for (const { name } of parts) scene.addChild((groups[name] = doc.createNode(name)));
const acc = (type, a) => doc.createAccessor().setType(type).setArray(a).setBuffer(buf);
const build = (tris, mat) => { const P = [], N = [], T = []; for (const v of tris) { P.push(...v.p); const l = Math.hypot(...v.n) || 1; N.push(...v.n.map((x) => x / l)); T.push(...v.t); } return doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T))).setIndices(acc('SCALAR', Uint32Array.from({ length: tris.length }, (_, i) => i))); };
const fan = (q) => { const o = []; for (let i = 1; i < q.length - 1; i++) o.push(q[0], q[i], q[i + 1]); return o; };
const rim = { body: [] };
for (const g of scene.listChildren().filter((n) => n.getName() === 'body')) for (const node of g.listChildren()) {
  const name = node.getName().replace(/_b$/, ''), prim = node.getMesh().listPrimitives()[0], I = prim.getIndices().getArray();
  const A = ['POSITION', 'NORMAL', 'TEXCOORD_0'].map((k) => prim.getAttribute(k)), at = (i) => ({ p: A[0].getElement(i, []), n: A[1].getElement(i, []), t: A[2].getElement(i, []) });
  let body = [], moved = {}, touched = false;
  for (let i = 0; i < I.length; i += 3) {
    const tri = [at(I[i]), at(I[i + 1]), at(I[i + 2])];
    let keep = [tri];
    for (const q of parts) {
      if (!q.ok(name, tri)) continue;
      const own = /^(mirrors|zercalo)/.test(name) && q.name.startsWith('door_f'); // mirrors ride on the front door whole
      if (own) { (moved[q.name] ||= []).push(...fan(tri)); keep = []; touched = true; break; }
      if (/^(mirrors|zercalo)/.test(name)) continue;
      q.small ||= grow(q.poly, -0.003); q.big ||= grow(q.poly, 0.003);
      const a = carve(tri, q.small, q.uv);
      if (!a.inside) continue;
      touched = true;
      (moved[q.name] ||= []).push(...fan(a.inside));
      const deep = /^(main_col|kuz_bl)/.test(name);
      const skirt = (edges, list) => { for (const [u, v] of edges) { const c = (w) => ({ ...w, p: w.p.map((x, j) => x + q.in[j] * q.depth) }); list.push(u, v, c(v), u, c(v), c(u)); } };
      if (deep) skirt(a.edges, (rim[q.name] ||= []));
      keep = keep.flatMap((p) => { const r = carve(p, q.big, q.uv); if (deep) skirt(r.edges, rim.body); return r.out; });
    }
    for (const k of keep) body.push(...fan(k));
  }
  if (!touched) continue;
  const mat = prim.getMaterial();
  for (const [k, t] of Object.entries(moved)) { groups[k].addChild(doc.createNode(`${name}_${k}`).setMesh(doc.createMesh(`${name}_${k}`).addPrimitive(build(t, mat)))); console.log(k, name, t.length / 3); }
  if (body.length) node.getMesh().removePrimitive(prim).addPrimitive(build(body, mat)); else node.dispose();
}
for (const [k, t] of Object.entries(rim)) if (t.length) (k === 'body' ? scene.listChildren().find((n) => n.getName() === 'body') : groups[k]).addChild(doc.createNode('jamb_' + k).setMesh(doc.createMesh('jamb_' + k).addPrimitive(build(t, dark))));
await io.write(dst, doc);
