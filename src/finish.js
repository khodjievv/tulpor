// Every car gets its own kind of paint: solid lacquer, candy, pearl, liquid metal, satin or matte.
// Only the surface changes; each car keeps its own colour.
import { Color } from 'three';
import { inner } from './night.js';

// metal: 0 = solid colour, 1 = bare metal. rough: 0 = mirror, 1 = chalk. coat: the clear lacquer on top
export const FINISHES = {
  lacquer: { name: 'Solid gloss lacquer', metal: 0, rough: 0.42, coat: 1 },
  candy: { name: 'Candy metallic', metal: 0.82, rough: 0.2, coat: 1, flakes: { size: 900, amount: 0.16 } },
  metallic: { name: 'Gloss metallic', metal: 0.55, rough: 0.27, coat: 1, flakes: { size: 800, amount: 0.22 } },
  pearl: { name: 'Pearl', metal: 0.3, rough: 0.24, coat: 1, sheen: 0.35, flakes: { size: 1100, amount: 0.12 } },
  liquid: { name: 'Liquid metal', metal: 1, rough: 0.13, coat: 1 },
  satin: { name: 'Satin metallic', metal: 0.97, rough: 0.36, coat: 1, flakes: { size: 800, amount: 0.12 } },
  matte: { name: 'Frozen matte', metal: 0.75, rough: 0.4, coat: 0.2, flakes: { size: 800, amount: 0.2 } },
};

// the colour a mesh really shows: material colour times its texture at the mesh's first point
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

// body paint = clear-coated, neither mirror-smooth (chrome) nor rough (leather, plastic)
export function findPaint(root) {
  const seen = new Map();
  root.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m || /leather/i.test(m.name)) return; // (the B7's seats are lacquered in the file)
    if (!m.userData.paint && (!(m.clearcoat > 0) || m.clearcoatRoughness > 0.01)) return;
    const n = o.geometry.index?.count || o.geometry.attributes.position.count;
    if (!seen.has(m) || seen.get(m).n < n) seen.set(m, { n, o });
  });
  const out = [];
  for (const [m, { o, n }] of seen) {
    const uv = o.geometry.attributes.uv;
    const col = m.color.clone();
    if (m.map && uv) col.multiply(pixel(m.map, uv.getX(0), uv.getY(0)));
    if (!m.userData.paint) {
      const rm = m.roughnessMap && uv ? pixel(m.roughnessMap, uv.getX(0), uv.getY(0), true).g : 1;
      const mm = m.metalnessMap && uv ? pixel(m.metalnessMap, uv.getX(0), uv.getY(0), true).b : 1;
      const rough = m.roughness * rm;
      if (rough < 0.28 || rough > 0.45) continue;
      m.userData.paint = { rm, mm };
    }
    out.push({ m, n, name: m.name, bright: Math.max(col.r, col.g, col.b) });
  }
  return out;
}

export function applyFinish(mv, id, colour) {
  const f = FINISHES[id], scene = inner(mv, 'scene');
  if (!f || !scene?.target) return [];
  const paints = findPaint(scene.target);
  for (const { m } of paints) {
    const { rm, mm } = m.userData.paint;
    m.roughness = Math.min(1, f.rough / Math.max(rm, 0.05));
    m.metalness = Math.min(1, f.metal / Math.max(mm, 0.05));
    m.clearcoat = f.coat;
    if (f.coat === 1 && 'specularIntensity' in m) m.specularIntensity = 0.25; // the lacquer on top does the mirroring
    if ('iridescence' in m) {
      m.iridescence = f.sheen || 0;
      if (f.sheen) { m.iridescenceIOR = 1.6; m.iridescenceThicknessRange = [180, 420]; }
    }
    if (colour) m.color.set(colour);
    m.needsUpdate = true;
  }
  scene.queueRender();
  return paints;
}
