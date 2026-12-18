// "Start engine": every head, tail and running light of the car glowing (no sound).
// Lights are found by their mesh names; front ones glow
// white, rear ones red, depending on which end of the car they sit at.
import { Box3, Color, Vector3, Sprite, SpriteMaterial, CanvasTexture, AdditiveBlending, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { nightOn, nightOff } from './night.js';

const LIGHT = /head ?light|headlamp|tail ?light|taillamp|rear ?light|brake ?light|stop ?light|runninglight|running_light|drl|reverselight|lightemissive|light_geo|lights?_|_lights?|lamp|signal|indicator|highbeam|lowbeam|blinker|glass[LRC]?(?:HL|TL)_|chassis ?light|\blighta\b/i; // glassLTL_ = a game rip's tail-lamp lens
// housings, frames and trim inside a lamp assembly stay as they are; only the emitters and lenses light up
const TRIM = /black|plastic(?!ridges)|frame|chrome|housing|screw|paint|rubber|carbon|metal|body_|bumper|bamper|_mount|bracket/i;
const NOT = /interior|int_|cabin|dash|roof ?light|dome|reading|switch|button|lightbar_int|plate|license|licence|shadow|back ?light_|stalk|decals|mirror/i; // 'backlight' is the rear window

const sceneOf = (mv) => {
  const sym = Object.getOwnPropertySymbols(mv).find((s) => s.description === 'scene');
  return sym ? mv[sym] : null;
};

// the parts inside a lamp that really shine; the housing around them only catches a little of the light
const BULB = {
  front: /lens_\d|golub|x7_lowhigh|bruuu|runninglight|highbeam|lowbeam|_headlight_0$|svet\d|fara\d|lsiggls|kaki\d|headlight_[LR]_[3-6]$|^headlight[LR]_a_2$|^glass[LR]HL_a_1$|^Object_12[1378]$|lightled|G-class_headlight_0|lamp_alpha|headlight_[lr]001/,
  rear: /_taillight_0$|wankyslush|rear\d+_0$|run\d+_0$|RearDoor|^taillight[LR]_a_2$|light_[LR]_[345]$|taillight_1_0$|lights_lod0|brakelight_[lr]001_1|Brake_Light/,
};
let paints = []; // { m, day, night }: body paint, which goes deeper in the dark
let lit = []; // { m, old, full }: a lamp mesh, its own material and how bright it gets
let glows = []; // { o, full, p, dir }: light spilling out of the lamps and onto the floor
let level = 0;
const texes = {};
function draw(key, w, h, paint) {
  if (texes[key]) return texes[key];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  return (texes[key] = new CanvasTexture(c));
}
// bright in the middle and falling away the way real glare does, with no visible edge
const haloTexture = () => draw('halo', 256, 256, (g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 24; i++) { const t = i / 24; r.addColorStop(t, `rgba(255,255,255,${((0.012 / (t * t + 0.012)) * (1 - t) ** 1.5).toFixed(4)})`); }
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
});
// headlight light lying on the floor: u runs away from the car, v across it
const beamTexture = () => draw('beam', 256, 256, (g, w, h) => {
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = ((y + 0.5) / h - 0.5) * 2;
    let s = 0;
    for (const lamp of [-0.3, 0.3]) { const spread = 0.17 + u * 0.42; s += Math.exp(-(((v - lamp * (1 + u * 0.35)) / spread) ** 2)); }
    const far = Math.min(1, u / 0.16) * (1 - u) ** 1.9;
    const edge = Math.min(1, (1 - Math.abs(v)) / 0.25);
    const i = (y * w + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.max(0, Math.min(1, s * far * edge)) * 255;
  }
  g.putImageData(img, 0, 0);
});

const poolTexture = () => draw('pool', 256, 256, (g) => {
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (let i = 0; i <= 16; i++) { const t = i / 16; r.addColorStop(t, `rgba(255,255,255,${((1 - t * t) ** 3 * 0.9).toFixed(4)})`); }
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
});

function setLevel(k) {
  level = k;
  for (const l of lit) l.m.material.emissiveIntensity = l.full * k;
  for (const p of paints) p.m.color.copy(p.day).lerp(p.night, k);
  aim();
}
// glare is only strong when you look into the lamp; from the side there is almost none
let eyeOf = null;
function aim() {
  const eye = eyeOf?.();
  for (const g of glows) {
    let f = 1;
    if (g.dir && eye) { const d = eye.clone().sub(g.o.getWorldPosition(new Vector3())).normalize().dot(g.dir); f = Math.max(0, d) ** 1.3; }
    g.o.material.opacity = g.full * level * f;
  }
}

export function lightsOn(mv, parts) {
  clear();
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
  const W = L === 'x' ? 'z' : 'x';
  const front = parts?.front || 1;
  const half = size[L] / 2;
  // where the lamps are: one box per corner of the car
  const spots = { '1,1': new Box3(), '1,-1': new Box3(), '-1,1': new Box3(), '-1,-1': new Box3() };
  const spot = (end, p) => spots[`${end},${Math.sign(p[W] - center[W]) || 1}`];
  const meshes = [];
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
  const glassy = (m) => m.material.transparent || m.material.opacity < 1 || /glass|lens/i.test(m.name + m.material.name);
  const lamps = [];
  for (const m of meshes) {
    const mb = new Box3().setFromObject(m);
    // one mesh holding every lamp of the car (Forza-style Light_Geo): let its own texture colour the glow,
    // so white lamps glow white and red lamps red
    if (mb.max[L] - mb.min[L] > size[L] * 0.6) {
      const old = m.material, mat = old.clone();
      mat.emissive = new Color(0xffffff); mat.emissiveMap = mat.map || null;
      m.material = mat; lit.push({ m, old, full: mat.map ? 5 : 1 });
      const pos = m.geometry.attributes.position, v = new Vector3();
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        const along = ((v[L] - center[L]) / half) * front;
        if (Math.abs(along) > 0.78) spot(Math.sign(along), v).expandByPoint(v);
      }
      continue;
    }
    const c = mb.getCenter(new Vector3());
    const along = ((c[L] - center[L]) / half) * front; // +1 = nose, -1 = tail
    if (Math.abs(along) < 0.55) continue; // lamps sit at the ends, not the middle of the car
    lamps.push({ m, end: Math.sign(along), glass: glassy(m), box: mb, c });
  }
  for (const end of [1, -1]) {
    const mine = lamps.filter((l) => l.end === end);
    const bulbs = mine.some((l) => !l.glass);
    // the glare sits on the head or tail lamps themselves, not on indicators or fog lamps
    const main = mine.filter((l) => (end > 0 ? /head|low ?beam|high ?beam|drl|glassL?R?HL/i : /tail|brake|stop|glassL?R?TL/i).test(l.m.name + ' ' + l.m.material.name)).map((l) => l.m);
    const re = end > 0 ? BULB.front : BULB.rear;
    const known = mine.some((l) => re.test(l.m.name));
    for (const { m, glass: clear, box, c } of mine) {
      const bulb = known && re.test(m.name), glass = clear && !bulb;
      const wide = box.max[W] - box.min[W] > size[W] * 0.6; // a pair in one mesh
      if (main.length ? main.includes(m) : !(glass && bulbs)) for (const s of wide ? [-1, 1] : [Math.sign(c[W] - center[W]) || 1]) {
        const half = box.clone();
        if (wide) { if (s > 0) half.min[W] = box.max[W] - size[W] * 0.2; else half.max[W] = box.min[W] + size[W] * 0.2; }
        spots[`${end},${s}`].union(half);
      }
      const old = m.material, mat = old.clone();
      let full;
      mat.emissiveMap = null;
      if (end > 0) { // the lens stays clear glass and the bulbs behind it shine
        mat.emissive = new Color(0xf4f8ff);
        if (known && !bulb) { mat.emissiveMap = mat.map || null; full = glass ? 0.06 : 0.6; }
        else full = glass ? (bulbs ? 0.35 : 1.6) : 14;
      } else { // pure red and not too bright, or the tone mapping washes it out to pink
        mat.emissive = new Color(0xff0000); mat.map = null;
        mat.color = new Color(0x3a0204);
        if (mat.metalness !== undefined) { mat.metalness = 0; mat.metalnessMap = null; }
        if (glass) { mat.opacity = known ? 0.45 : Math.max(mat.opacity, 0.85); mat.transmission = 0; }
        full = known ? (bulb ? 0.95 : glass ? 0.12 : 0.16) : glass ? 0.45 : 0.72;
      }
      m.material = mat;
      lit.push({ m, old, full });
    }
  }

  deepenPaint(root);

  const add = (o, full, p, dir) => {
    o.name = ''; o.userData.noHit = true;
    o.renderOrder = 1001;
    o.position.copy(root.worldToLocal(p.clone()));
    root.add(o);
    glows.push({ o, full, p, dir });
  };
  const blend = { blending: AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, opacity: 0 };
  for (const [key, box] of Object.entries(spots)) {
    if (box.isEmpty()) continue;
    const end = +key.split(',')[0];
    const way = end * front;
    const p = box.getCenter(new Vector3());
    p[L] += way * (box.max[L] - box.min[L]) * 0.2; // a little ahead of the middle of the lamp
    const dir = new Vector3(); dir[L] = way;
    const color = end > 0 ? 0xeaf2ff : 0xff1408;
    const sizes = end > 0 ? [[1, 1], [2.8, 0.4]] : [[0.8, 0.5], [1.8, 0.2]];
    for (const [s, full] of sizes) {
      const glow = new Sprite(new SpriteMaterial({ map: haloTexture(), color, ...blend, depthTest: false }));
      glow.scale.setScalar(size[W] * 0.42 * s);
      add(glow, full, p, dir);
    }
  }
  // the pool of light on the floor: white ahead of the nose, a faint red one behind the tail
  const bottom = carBox.min.y;
  const flat = (tex, color, along, across, at, full, order) => {
    const o = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: tex, color, ...blend }));
    o.rotation.set(-Math.PI / 2, 0, L === 'x' ? (front > 0 ? 0 : Math.PI) : (front > 0 ? -Math.PI / 2 : Math.PI / 2));
    o.scale.set(along, across, 1);
    const p = center.clone(); p.y = bottom; p[L] += at;
    add(o, full, p, null);
    o.renderOrder = order;
  };
  const any = (end) => !spots[`${end},1`].isEmpty() || !spots[`${end},-1`].isEmpty();
  if (any(1)) flat(beamTexture(), 0xdfe9ff, size[L] * 0.95, size[W] * 1.9, front * (half * 0.96 + size[L] * 0.45), 0.6, -5);
  if (any(-1)) flat(poolTexture(), 0xff1a0c, size[L] * 0.42, size[W] * 1.5, -front * half * 1.04, 0.3, -5);

  eyeOf = () => scene.getCamera().getWorldPosition(new Vector3());
  mv.addEventListener('camera-change', aim);
  nightOn(mv, { L, size, center, bottom }, setLevel);
  return lit.length;
}

// bright paint under night lights burns out to white; taking its colour down leaves deep paint with
// the lights drawn on the lacquer, the way black paint already looks
function deepenPaint(root) {
  const seen = new Map();
  root.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !(m?.clearcoat > 0) || m.clearcoatRoughness > 0.01) return;
    const n = o.geometry.index?.count || o.geometry.attributes.position.count;
    if (!seen.has(m) || seen.get(m).n < n) seen.set(m, { n, o });
  });
  for (const [m, { o }] of seen) {
    const uv = o.geometry.attributes.uv;
    const col = m.color.clone();
    if (m.map && uv) col.multiply(pixel(m.map, uv.getX(0), uv.getY(0)));
    const rough = m.roughness * (m.roughnessMap && uv ? pixel(m.roughnessMap, uv.getX(0), uv.getY(0), true).g : 1);
    if (rough < 0.28 || rough > 0.45) continue; // chrome, leather and plastic are not paint
    const bright = Math.max(col.r, col.g, col.b);
    const k = Math.min(1, Math.sqrt(0.1 / Math.max(bright, 0.001)));
    paints.push({ m, day: m.color.clone(), night: m.color.clone().multiplyScalar(k) });
  }
}
const one = document.createElement('canvas'); one.width = one.height = 1;
function pixel(tex, u, v, raw) {
  const im = tex.image, g = one.getContext('2d', { willReadFrequently: true });
  const at = (x, n) => Math.min(n - 1, Math.floor((((x % 1) + 1) % 1) * n));
  g.clearRect(0, 0, 1, 1);
  g.drawImage(im, at(u, im.width), at(v, im.height), 1, 1, 0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  const c = new Color(r / 255, gg / 255, b / 255);
  return raw ? c : c.convertSRGBToLinear();
}

function clear() {
  for (const p of paints) p.m.color.copy(p.day);
  paints = [];
  for (const { m, old } of lit) { m.material.dispose?.(); m.material = old; }
  lit = [];
  for (const { o } of glows) { o.parent?.remove(o); o.material.dispose(); }
  glows = [];
  level = 0;
}
// quick: the car is leaving, so skip the fade
export function lightsOff(mv, quick = false) {
  mv.removeEventListener('camera-change', aim);
  nightOff(mv, setLevel, clear, quick);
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
