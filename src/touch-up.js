// Small repairs to single parts that the models came with unfinished.
import { BufferAttribute, CanvasTexture, Color, CylinderGeometry, Mesh, MeshStandardMaterial, SRGBColorSpace, Vector3 } from 'three';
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
// the Range Rover Sport came with a bare dashboard: its two screens and the climate strip are drawn here
const panels = {};
function panel(name, w, h, draw) {
  if (panels[name]) return panels[name];
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#07080b'; g.fillRect(0, 0, w, h);
  draw(g, w, h);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return (panels[name] = t);
}
const mapView = (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#16202b'); bg.addColorStop(1, '#0a0e14');
  g.fillStyle = bg; g.beginPath(); g.roundRect(90, 70, 560, h - 110, 22); g.fill();
  g.save(); g.clip(); g.strokeStyle = '#2b3948'; g.lineWidth = 9;
  for (const [a, b, c, d] of [[60, 160, 700, 250], [60, 420, 700, 330], [210, 40, 300, 600], [470, 40, 420, 600], [60, 300, 700, 520]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  g.strokeStyle = '#4aa3ff'; g.lineWidth = 12; g.beginPath(); g.moveTo(440, 600); g.lineTo(452, 372); g.lineTo(275, 400); g.lineTo(240, 190); g.stroke();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(452, 372, 15, 0, 7); g.fill(); g.restore();
  for (const [y, a, b] of [[70, 'Meridian 3D', 'Now playing'], [70 + (h - 94) / 2, '21\u00b0  Auto', 'Climate']]) {
    g.fillStyle = '#151a22'; g.beginPath(); g.roundRect(672, y, w - 712, (h - 126) / 2, 22); g.fill();
    g.fillStyle = '#eef2f7'; g.font = '600 38px Inter, Arial'; g.fillText(a, 672 + (w - 712) / 2, y + (h - 126) / 4 + 14);
    g.fillStyle = '#8e98a6'; g.font = '500 24px Inter, Arial'; g.fillText(b, 672 + (w - 712) / 2, y + (h - 126) / 4 - 34);
  }
  g.fillStyle = '#dfe5ec'; g.font = '600 26px Inter, Arial'; g.fillText('12:30', 140, 38); g.fillText('21 \u00b0C', w - 100, 38);
  g.fillStyle = '#6c7686'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(44, 120 + i * 88, 13, 0, 7); g.fill(); }
};
const dials = (g, w, h) => {
  for (const [x, v, u] of [[w * 0.2, '0', 'km/h'], [w * 0.8, 'P', 'x1000 rpm']]) {
    g.lineWidth = 6; g.strokeStyle = '#39414e'; g.beginPath(); g.arc(x, h / 2, h * 0.38, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    g.lineWidth = 4; g.strokeStyle = '#dfe5ec'; for (let i = 0; i <= 16; i++) { const a = Math.PI * (0.75 + (1.5 * i) / 16), r = h * 0.35; g.beginPath(); g.moveTo(x + Math.cos(a) * r, h / 2 + Math.sin(a) * r); g.lineTo(x + Math.cos(a) * (r - (i % 2 ? 12 : 22)), h / 2 + Math.sin(a) * (r - (i % 2 ? 12 : 22))); g.stroke(); }
    g.fillStyle = '#fff'; g.font = '600 92px Inter, Arial'; g.fillText(v, x, h / 2); g.fillStyle = '#8e98a6'; g.font = '500 25px Inter, Arial'; g.fillText(u, x, h * 0.72);
  }
  g.fillStyle = '#dfe5ec'; g.font = '600 34px Inter, Arial'; g.fillText('RANGE ROVER', w / 2, h * 0.36); g.fillStyle = '#4aa3ff'; g.fillRect(w / 2 - 70, h * 0.5, 140, 5); g.fillStyle = '#8e98a6'; g.font = '500 28px Inter, Arial'; g.fillText('Comfort  \u00b7  530 hp', w / 2, h * 0.66);
};
const climate = (g, w, h) => { for (const x of [0.14, 0.86]) { g.strokeStyle = '#aab2bf'; g.lineWidth = 6; g.beginPath(); g.arc(w * x, h / 2, h * 0.36, 0, 7); g.stroke(); g.fillStyle = '#eef2f7'; g.font = '600 44px Inter, Arial'; g.fillText('21\u00b0', w * x, h / 2); } g.fillStyle = '#8e98a6'; g.font = '600 30px Inter, Arial'; ['AUTO', 'MAX', 'A/C', 'SYNC'].forEach((s, i) => g.fillText(s, w * (0.32 + i * 0.12), h / 2)); };
function screen(root, holder, map, w, h, at, tilt, bend) { // a slightly bent sheet of glass facing the seats
  const a = w / bend, geo = new CylinderGeometry(bend, bend, h, 24, 1, true, -a / 2, a); // seen from inside the bend
  geo.translate(0, 0, -bend);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i));
  const m = new Mesh(geo, new MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.85, roughness: 0.18, metalness: 0, side: 1 }));
  m.name = 'screen'; m.position.set(...at); m.rotation.x = tilt; m.userData.noHit = true;
  root.add(m); m.updateMatrixWorld(true); holder?.attach(m);
}
const FIXES = {
  rrsport(root) {
    if (root.getObjectByName('screen')) return;
    let body = null; root.traverse((o) => { if (!body && o.isMesh && /Black2_b$/.test(o.name)) body = o; });
    screen(root, body, panel('map', 1200, 620, mapView), 0.33, 0.17, [0, 1.09, 0.5], 0.28, 0.9);
    screen(root, body, panel('dials', 1200, 430, dials), 0.31, 0.11, [0.375, 1.135, 0.56], 0.2, 1.4);
    screen(root, body, panel('climate', 1000, 170, climate), 0.27, 0.046, [0, 0.965, 0.455], 0.4, 1.6);
  },
  xb7(root) { // seats and dashboard shone like wet paint: soft dark leather instead
    root.traverse((o) => {
      const m = o.material;
      if (!o.isMesh || m.name !== 'leather_paintable') return;
      Object.assign(m, { roughness: 0.62, metalness: 0, clearcoat: 0, roughnessMap: null, metalnessMap: null, needsUpdate: true });
      m.color.setScalar(1.8);
    });
  },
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
