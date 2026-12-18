// Puts a "TULPOR." number plate on the front and back of every car.
// Most models have no plate of their own, so we find a flat spot on each bumper with a ray and
// fix a plate there. The plate is attached to whatever it sits on, so it rises with a tailgate.
import { Raycaster, Vector3, Box3, Mesh, PlaneGeometry, MeshStandardMaterial, CanvasTexture, SRGBColorSpace } from 'three';

const sceneOf = (mv) => {
  const sym = Object.getOwnPropertySymbols(mv).find((s) => s.description === 'scene');
  return sym ? mv[sym] : null;
};

import saved from './plates.json'; // where each car's plates go, worked out once (searching for the spot freezes the page for a second or two)

let texture = null;
function plateTexture() {
  if (texture) return texture;
  const c = document.createElement('canvas');
  c.width = 1040; c.height = 220;
  const x = c.getContext('2d');
  const r = 26;
  x.fillStyle = '#111';
  x.beginPath(); x.roundRect(0, 0, c.width, c.height, r); x.fill();
  x.fillStyle = '#f7f7f5';
  x.beginPath(); x.roundRect(9, 9, c.width - 18, c.height - 18, r - 8); x.fill();
  x.fillStyle = '#0d0d0d';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '900 150px Archivo, "Arial Black", sans-serif';
  x.fillText('TULPOR.', c.width / 2, c.height / 2 + 8);
  texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

export async function addPlates(mv, frame, id) {
  const scene = sceneOf(mv);
  const root = scene?.target;
  if (!root) return;
  try { await document.fonts?.load('900 150px Archivo'); } catch { /* the fallback font will do */ }
  root.updateMatrixWorld(true);

  // the car alone: model-viewer's own shadow planes hang under the same root and would make it look bigger
  const box = new Box3();
  root.traverse((o) => { if (o.isMesh && o.name && !o.material?.isShaderMaterial) box.union(new Box3().setFromObject(o)); });
  const size = box.getSize(new Vector3());
  const center = box.getCenter(new Vector3());
  const L = frame?.L || (size.x > size.z ? 'x' : 'z');
  const W = L === 'x' ? 'z' : 'x';
  const front = frame?.front || 1;
  const plateW = size[L] * 0.105; // a 520 mm plate on a ~5 m car
  const plateH = plateW * (110 / 520);

  const known = saved[id];
  if (known && known.every((k) => root.getObjectByName(k.on))) {
    for (const k of known) {
      const holder = root.getObjectByName(k.on);
      // the model's own blank plate: ours takes its place (the mesh stays, so ours still moves with the boot)
      if (k.hide && holder.material) { holder.material = holder.material.clone(); holder.material.visible = false; }
      mount(root.localToWorld(new Vector3(...k.p)), k.dir, holder, k.w);
    }
    root.updateMatrixWorld(true);
    scene.queueRender?.();
    return;
  }

  // only solid paintwork and bumpers count, not glass or lights
  const solid = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.visible) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m && m.transparent && m.opacity < 0.6) return;
    solid.push(o);
  });
  const ray = new Raycaster();
  const hitAt = (dirSign, y, w) => {
    const origin = center.clone();
    origin[L] += dirSign * size[L];
    origin.y = y; origin[W] = center[W] + w;
    const dir = new Vector3(); dir[L] = -dirSign;
    ray.set(origin, dir);
    return ray.intersectObjects(solid, false)[0] || null;
  };

  // a model's own plate, if it has one, shows exactly where the plate belongs
  const own = (dirSign) => {
    let found = null;
    root.traverse((o) => {
      if (found || !o.isMesh || !/plate/i.test(o.name) || /light|lamp/i.test(o.name)) return;
      const b = new Box3().setFromObject(o);
      const c = b.getCenter(new Vector3());
      if (Math.sign(c[L] - center[L]) !== dirSign) return;
      const sz = b.getSize(new Vector3());
      if (sz[W] < plateW * 0.5 || sz[W] > plateW * 2) return;
      found = { o, c, b };
    });
    return found;
  };

  const place = (dirSign, prefer) => {
    const mine = own(dirSign);
    if (mine) {
      const ray2 = hitAt(dirSign, mine.c.y, mine.c[W] - center[W]);
      const p = mine.c.clone();
      p[L] = (dirSign > 0 ? mine.b.max[L] : mine.b.min[L]) + dirSign * size[L] * 0.002;
      return mount(p, dirSign, ray2?.object || mine.o);
    }
    let best = null;
    for (let f = 0.14; f <= 0.6; f += 0.025) {
      const y = box.min.y + size.y * f;
      const hit = hitAt(dirSign, y, 0);
      if (!hit || !hit.face) continue;
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld);
      if (n[L] * dirSign < 0.8) continue; // must face straight out of the nose or tail
      // flat across the plate's width?
      const a = hitAt(dirSign, y, plateW * 0.48), b = hitAt(dirSign, y, -plateW * 0.48);
      if (!a || !b) continue;
      const depth = Math.max(Math.abs(a.point[L] - hit.point[L]), Math.abs(b.point[L] - hit.point[L]));
      if (depth > plateW * 0.12) continue;
      const score = Math.abs(f - prefer) + depth / plateW;
      if (!best || score < best.score) best = { score, hit, y, depth };
    }
    if (!best) return;
    const { hit } = best;
    // stand the plate a touch proud of the furthest point under it, so nothing pokes through
    const p = hit.point.clone();
    p[L] += dirSign * (best.depth + size[L] * 0.002);
    mount(p, dirSign, hit.object);
  };

  function mount(p, dirSign, holder, scale = 1) {
    if (!known) (window.__plates ||= {})[id] = [...(window.__plates[id] || []), { on: holder.name, dir: dirSign, p: root.worldToLocal(p.clone()).toArray().map((v) => +v.toFixed(4)) }];
    const forward = new Vector3(); forward[L] = dirSign;
    const plate = new Mesh(
      new PlaneGeometry(plateW, plateH),
      new MeshStandardMaterial({ map: plateTexture(), roughness: 0.35, metalness: 0.05 }),
    );
    plate.name = 'tulpor-plate';
    plate.scale.setScalar(scale);
    plate.position.copy(p);
    plate.lookAt(p.clone().add(forward));
    scene.add(plate);
    plate.updateMatrixWorld(true);
    holder.attach(plate);
  }

  place(front, 0.3);
  place(-front, 0.4);
  root.updateMatrixWorld(true);
  scene.queueRender?.();
}
