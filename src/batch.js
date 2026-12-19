// A car can be 400 separate meshes, and every one of them costs the processor time on every frame: that, more than
// the pixels, is what makes phones and small laptops stutter. Once a car has settled, the meshes that share a
// material and move together are joined into one. The originals stay in the scene, hidden, because the lights,
// plates and doors look things up by their names. Lamps and anything holding a child keep their own mesh.
import { BufferAttribute, BufferGeometry, Matrix3, Matrix4, Mesh, Vector3 } from 'three';
import { inner } from './night.js';
import { isLamp } from './engine.js';
import { lean, singleGlass } from './studio.js';

const made = new WeakMap(); // first geometry of a group -> joined shapes: a car shown again is not joined again
const KNOWN = new Set(['position', 'normal', 'tangent', 'uv', 'uv1', 'uv2', 'color', 'shade']);

const breathe = () => new Promise((ok) => setTimeout(ok, 0));

function join(list, home) {
  const inv = new Matrix4().copy(home.matrixWorld).invert(), first = list[0].geometry;
  let verts = 0, idx = 0;
  for (const o of list) { verts += o.geometry.attributes.position.count; idx += o.geometry.index.count; }
  const out = {};
  for (const [n, a] of Object.entries(first.attributes)) {
    const turned = n === 'position' || n === 'normal' || n === 'tangent';
    const size = turned && n !== 'tangent' ? 3 : a.itemSize;
    out[n] = new BufferAttribute(new (turned ? Float32Array : a.array.constructor)(verts * size), size, turned ? false : a.normalized);
  }
  const index = new (verts > 65535 ? Uint32Array : Uint16Array)(idx);
  const m = new Matrix4(), nm = new Matrix3(), v = new Vector3();
  let vo = 0, io = 0;
  for (const o of list) {
    const g = o.geometry, n = g.attributes.position.count;
    m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m);
    for (const [name, a] of Object.entries(g.attributes)) {
      const to = out[name];
      if (name === 'position' || name === 'normal' || name === 'tangent') {
        for (let i = 0; i < n; i++) {
          v.fromBufferAttribute(a, i);
          if (name === 'position') v.applyMatrix4(m); else if (name === 'normal') v.applyMatrix3(nm).normalize(); else v.transformDirection(m);
          to.setXYZ(vo + i, v.x, v.y, v.z);
          if (name === 'tangent') to.setW(vo + i, a.getW(i));
        }
      } else to.array.set(a.array.subarray(0, n * a.itemSize), vo * a.itemSize);
    }
    const I = g.index.array, flip = m.determinant() < 0, count = g.index.count;
    for (let i = 0; i < count; i += 3) {
      index[io + i] = I[i] + vo; index[io + i + 1] = I[i + (flip ? 2 : 1)] + vo; index[io + i + 2] = I[i + (flip ? 1 : 2)] + vo;
    }
    vo += n; io += count;
  }
  const geo = new BufferGeometry();
  for (const n in out) geo.setAttribute(n, out[n]);
  geo.setIndex(new BufferAttribute(index, 1));
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}

export async function joinMeshes(mv, id, alive, quiet) {
  const scene = inner(mv, 'scene'), root = scene?.model; // the car itself: it leaves with everything in it
  if (!root) return;
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse((o) => {
    const m = o.material, g = o.geometry;
    if (!o.isMesh || o.isSkinnedMesh || !o.name || !o.visible || o.children.length || Array.isArray(m) || m.isShaderMaterial || !m.visible) return;
    if (o.userData.noHit || !g.index || g.groups.length > 1 || Object.keys(g.morphAttributes).length || isLamp(o, root, id)) return;
    if (g.drawRange.start || g.drawRange.count !== Infinity) return;
    let key = m.uuid;
    for (const [n, a] of Object.entries(g.attributes).sort((x, y) => (x[0] < y[0] ? -1 : 1))) { if (!KNOWN.has(n) || a.isInterleavedBufferAttribute) return; key += `|${n}${a.itemSize}${a.normalized}${a.array.constructor.name}`; }
    let home = root; // a door's pieces turn with its hinge
    for (let p = o.parent; p && p !== root; p = p.parent) if (/^hinge-/.test(p.name)) { home = p; break; }
    key += home.uuid + o.renderOrder + '|' + o.castShadow + o.receiveShadow;
    if (!groups.has(key)) groups.set(key, { home, list: [] });
    groups.get(key).list.push(o);
  });
  if (lean()) singleGlass(mv);
  for (const { home, list } of groups.values()) {
    if (list.length < 2) continue;
    await quiet();
    if (!alive()) return;
    home.updateMatrixWorld(true);
    const first = list[0].geometry, at = new Matrix4().copy(home.matrixWorld).invert(), rel = new Matrix4();
    // the two front doors can share their shapes, mirrored: where each piece sits is part of the key
    const sign = list.map((o) => o.geometry.uuid + rel.multiplyMatrices(at, o.matrixWorld).elements.map((n) => n.toFixed(3))).join();
    if (!made.has(first)) made.set(first, new Map());
    const known = made.get(first);
    let geo = known.get(sign);
    if (!geo) known.set(sign, (geo = join(list, home)));
    const one = new Mesh(geo, list[0].material);
    one.renderOrder = list[0].renderOrder;
    one.castShadow = list[0].castShadow; one.receiveShadow = list[0].receiveShadow;
    home.add(one);
    one.updateMatrixWorld(true);
    for (const o of list) { o.visible = false; o.geometry.dispose(); } // frees the graphics memory; the shapes themselves stay for look-ups
    scene.queueRender();
    await breathe();
  }
}
