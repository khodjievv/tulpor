// Small repairs to single parts that the models came with unfinished.
import { BufferAttribute, CanvasTexture, Color, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
import { inner } from './night.js';

let dash = null;
function gauges() { // the G 63's left screen: speed and revs
  if (dash) return dash;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 400;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 400); bg.addColorStop(0, '#0b0d12'); bg.addColorStop(1, '#050608');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 400);
  const dial = (x, max, step, red, unit, big) => {
    const y = 205, r = 158, a0 = Math.PI * 0.75, span = Math.PI * 1.5;
    const glow = g.createRadialGradient(x, y, 20, x, y, r * 1.1); glow.addColorStop(0, '#1a0608'); glow.addColorStop(0.75, '#14161c'); glow.addColorStop(1, 'transparent');
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, r * 1.1, 0, 7); g.fill();
    g.lineWidth = 5; g.strokeStyle = '#c9ced8'; g.beginPath(); g.arc(x, y, r, a0, a0 + span); g.stroke();
    if (red) { g.strokeStyle = '#ff2a2a'; g.lineWidth = 9; g.beginPath(); g.arc(x, y, r - 4, a0 + span * red, a0 + span); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const n = max / step;
    for (let i = 0; i <= n * 2; i++) {
      const a = a0 + (span * i) / (n * 2), main = i % 2 === 0, s = Math.sin(a), k = Math.cos(a);
      g.strokeStyle = red && i / (n * 2) >= red ? '#ff4a4a' : '#eef1f6'; g.lineWidth = main ? 5 : 2;
      g.beginPath(); g.moveTo(x + k * (r - 6), y + s * (r - 6)); g.lineTo(x + k * (r - (main ? 26 : 17)), y + s * (r - (main ? 26 : 17))); g.stroke();
      if (main) { g.fillStyle = '#eef1f6'; g.font = '600 21px Inter, Arial'; g.fillText(String((i / 2) * step), x + k * (r - 47), y + s * (r - 47)); }
    }
    g.fillStyle = '#fff'; g.font = '700 40px Archivo, Arial'; g.fillText(big, x, y + 62);
    g.fillStyle = '#8f96a3'; g.font = '500 18px Inter, Arial'; g.fillText(unit, x, y + 95);
  };
  dial(236, 320, 40, 0, 'km/h', '0');
  dial(788, 8, 1, 0.82, 'x1000 rpm', 'P');
  g.fillStyle = '#e8ebf1'; g.font = '800 46px Archivo, Arial'; g.fillText('AMG', 512, 150);
  g.fillStyle = '#ff3b3b'; g.fillRect(462, 182, 100, 5);
  g.fillStyle = '#9aa1ae'; g.font = '500 24px Inter, Arial'; g.fillText('V8 BITURBO', 512, 222); g.fillText('21 °C', 512, 300);
  dash = new CanvasTexture(c); dash.colorSpace = SRGBColorSpace; dash.flipY = false; dash.anisotropy = 8;
  return dash;
}

// nose, left: which way the car points and which way is the driver's left, on the ground
const pick = document.createElement('canvas'); pick.width = pick.height = 1;
function shown(o) { // the colour a part takes from its palette picture
  const im = o.material.map?.image, uv = o.geometry.attributes.uv;
  if (!im || !uv) return null;
  const g = pick.getContext('2d', { willReadFrequently: true }), at = (x, n) => Math.min(n - 1, Math.floor((((x % 1) + 1) % 1) * n));
  g.clearRect(0, 0, 1, 1); g.drawImage(im, at(uv.getX(0), im.width), at(uv.getY(0), im.height), 1, 1, 0, 0, 1, 1);
  return [...g.getImageData(0, 0, 1, 1).data];
}
const rubber = () => new MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.85, metalness: 0 });
const FIXES = {
  cayman(root) { // grey tyres
    root.traverse((o) => { if (o.isMesh && /^Tyre (Rim )?Texture$/.test(o.material.name)) o.material.color.set(/Rim/.test(o.material.name) ? 0x1d1d1f : 0x6e6e72); });
  },
  urus(root) { // white trim, screens and grey tyres: anodised dark metal, glass and rubber instead
    const trim = new MeshStandardMaterial({ color: 0x3a3b40, roughness: 0.34, metalness: 0.9 });
    const glass = new MeshStandardMaterial({ color: 0x090a0d, roughness: 0.16, metalness: 0.2 });
    const tyre = rubber();
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (/^Object_(65|73|105|114)$/.test(o.name)) o.material = tyre;
      else if (/^Object_153$/.test(o.name)) o.material = glass;
      else if (/^Object_(157|161|163|20|24|31|35|84|88|97|101)$/.test(o.name) && shown(o)?.[0] > 200) o.material = trim;
    });
  },
  g63(root, nose, left) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (/^AMG_gauges_AMG_gauges/.test(o.name) && !o.userData.fixed) {
        o.userData.fixed = true;
        const geo = o.geometry.clone(), p = geo.attributes.position, v = new Vector3(), uv = new Float32Array(p.count * 2);
        let a0 = 1e9, a1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
          uv[i * 2] = -(v.x * left.x + v.z * left.z); uv[i * 2 + 1] = v.y;
          a0 = Math.min(a0, uv[i * 2]); a1 = Math.max(a1, uv[i * 2]); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
        }
        for (let i = 0; i < p.count; i++) { uv[i * 2] = (uv[i * 2] - a0) / (a1 - a0); uv[i * 2 + 1] = 1 - (uv[i * 2 + 1] - y0) / (y1 - y0); }
        geo.setAttribute('uv', new BufferAttribute(uv, 2));
        o.geometry = geo;
        o.material = new MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: gauges(), roughness: 0.25, metalness: 0 });
      }
      if (/AMG_symbols_embossed/.test(o.name)) o.material = new MeshStandardMaterial({ color: new Color(0x0c0c0e), roughness: 0.55, metalness: 0 });
    });
  },
};
export function touchUp(mv, id, nose, left) {
  const scene = inner(mv, 'scene');
  if (!FIXES[id] || !scene?.target) return;
  scene.target.updateMatrixWorld(true);
  FIXES[id](scene.target, nose, left);
  scene.queueRender();
}
