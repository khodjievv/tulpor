// "Start engine": every head, tail and running light of the car glowing (no sound).
// Lights are found by their mesh names; front ones glow
// white, rear ones red, depending on which end of the car they sit at.
import { Box3, Color, Vector3, Sprite, SpriteMaterial, CanvasTexture, AdditiveBlending } from 'three';

const LIGHT = /head ?light|headlamp|tail ?light|taillamp|rear ?light|brake ?light|stop ?light|runninglight|running_light|drl|reverselight|lightemissive|light_geo|lights?_|_lights?|lamp|signal|indicator|highbeam|lowbeam|blinker|glass[LRC]?(?:HL|TL)_|chassis ?light|\blighta\b/i; // glassLTL_ = a game rip's tail-lamp lens
// housings, frames and trim inside a lamp assembly stay as they are; only the emitters and lenses light up
const TRIM = /black|plastic(?!ridges)|frame|chrome|housing|screw|paint|rubber|carbon|metal|body_|bumper|bamper|_mount|bracket/i;
const NOT = /interior|int_|cabin|dash|roof ?light|dome|reading|switch|button|lightbar_int|plate|license|licence|shadow/i;

const sceneOf = (mv) => {
  const sym = Object.getOwnPropertySymbols(mv).find((s) => s.description === 'scene');
  return sym ? mv[sym] : null;
};

let lit = []; // [mesh, original material]
let flares = [];
let flareTex = null;
function flareTexture() {
  if (flareTex) return flareTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,250,240,.85)'); r.addColorStop(0.45, 'rgba(220,235,255,.22)'); r.addColorStop(1, 'rgba(200,220,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return (flareTex = new CanvasTexture(c));
}
export function lightsOn(mv, parts) {
  lightsOff(mv);
  const scene = sceneOf(mv);
  const root = scene?.target;
  if (!root) return 0;
  root.updateMatrixWorld(true);
  // the car alone: model-viewer hangs its (unnamed) shadow planes under the same root
  const carBox = new Box3();
  root.traverse((o) => { if (o.isMesh && o.name && !o.material?.isShaderMaterial) carBox.union(new Box3().setFromObject(o)); });
  const size = carBox.getSize(new Vector3());
  const center = carBox.getCenter(new Vector3());
  const L = size.x > size.z ? 'x' : 'z';
  const front = parts?.front || 1;
  const half = size[L] / 2;
  const meshes = [];
  const frontPts = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    let name = '';
    for (let p = o; p && p !== root; p = p.parent) name += ' ' + (p.name || '');
    name += ' ' + (o.material?.name || '');
    if (!LIGHT.test(name) || NOT.test(name)) return;
    // game rips name materials 'model | material | binding': only the material part counts
    const mn = (o.material?.name || '').split('|');
    const own = (o.name || '') + ' ' + (mn.length > 2 ? mn[1] : mn[0]);
    if (TRIM.test(own.replace(/lights?_lod/ig, ''))) return;
    meshes.push(o);
  });
  for (const m of meshes) {
    const mb = new Box3().setFromObject(m);
    // one mesh holding every lamp of the car (Forza-style Light_Geo): let its own texture colour the glow,
    // so white lamps glow white and red lamps red
    if (mb.max[L] - mb.min[L] > size[L] * 0.6) {
      const old = m.material, mat = old.clone();
      mat.emissive = new Color(0xffffff); mat.emissiveMap = mat.map || null; mat.emissiveIntensity = mat.map ? 9 : 1.5;
      m.material = mat; lit.push([m, old]);
      // remember where its front lamps are, for the flares
      const pos = m.geometry.attributes.position, v = new Vector3();
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (((v[L] - center[L]) / half) * front > 0.8) frontPts.push(v.clone());
      }
      continue;
    }
    const c = mb.getCenter(new Vector3());
    const along = ((c[L] - center[L]) / half) * front; // +1 = nose, -1 = tail
    if (Math.abs(along) < 0.55) continue; // lamps sit at the ends, not the middle of the car
    const rear = along < 0;
    const old = m.material;
    const mat = old.clone();
    const glass = mat.transparent || mat.opacity < 1 || /glass|lens/i.test(m.name + mat.name);
    mat.emissive = new Color(rear ? 0xff1a0a : 0xfff4e6);
    mat.emissiveIntensity = rear ? (glass ? 3 : 4.5) : (glass ? 6 : 9);
    if (!rear) { mat.emissive = new Color(0xffffff); mat.color = new Color(0xffffff); if (glass) mat.opacity = Math.max(mat.opacity, 0.75); }
    if (mat.emissiveMap === undefined) mat.emissiveMap = null;
    if (glass) { mat.opacity = Math.max(mat.opacity, 0.55); }
    if (rear) { mat.color = new Color(0x8a0505); mat.map = null; if (glass) { mat.opacity = 0.9; mat.transmission = 0; } mat.emissive = new Color(0xe00000); mat.emissiveIntensity = glass ? 1.3 : 1.8; } // brighter washes out to pink under the tone mapping // tail lamps read red even where the lens texture is pale
    m.material = mat;
    lit.push([m, old]);
  }
  // a soft flare over each headlamp, so they read as switched on from any angle
  const W = L === 'x' ? 'z' : 'x';
  for (const side of [-1, 1]) {
    const box = new Box3();
    for (const [m] of lit) {
      if (m.material.emissive.g < 0.5) continue; // rear
      const mb = new Box3().setFromObject(m);
      if (mb.max[L] - mb.min[L] > size[L] * 0.6) continue; // a whole-car lamp mesh has no single spot
      const c = mb.getCenter(new Vector3());
      if (Math.sign(c[W] - center[W]) === side) box.union(new Box3().setFromObject(m));
    }
    if (box.isEmpty()) for (const p of frontPts) if (Math.sign(p[W] - center[W]) === side) box.expandByPoint(p);
    if (box.isEmpty()) continue;
    const p = box.getCenter(new Vector3());
    p[L] = front > 0 ? Math.max(box.max[L], p[L]) : Math.min(box.min[L], p[L]);
    const glow = new Sprite(new SpriteMaterial({ map: flareTexture(), color: 0xffffff, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.95 }));
    glow.name = 'engine-glow';
    const sz = Math.min(size[W] * 0.34, 0.75);
    glow.scale.set(sz, sz, 1);
    glow.position.copy(root.worldToLocal(p));
    root.add(glow);
    flares.push(glow);
  }
  scene.queueRender?.();
  return lit.length;
}

export function lightsOff(mv) {
  for (const [m, old] of lit) { m.material.dispose?.(); m.material = old; }
  lit = [];
  for (const f of flares) { f.parent?.remove(f); f.material.dispose(); }
  flares = [];
  sceneOf(mv)?.queueRender?.();
}

// some models ship mirror-like window glass: make the named meshes real tinted glass you can see through
export function tintGlass(mv, re) {
  const scene = sceneOf(mv);
  scene?.target?.traverse((o) => {
    if (!o.isMesh || !re.test(o.name)) return;
    const m = o.material.clone();
    m.map = m.metalnessMap = m.roughnessMap = null;
    m.color = new Color(0x0b0c0e);
    m.metalness = 0; m.roughness = 0.05; m.transparent = true; m.opacity = 0.6; m.depthWrite = false;
    o.material = m;
  });
  scene?.queueRender();
}
