// For checking: in the dev site's console, import('/tools/sheet.js').then((s) => s.sheet(3)) saves a strip of car number 3
// (front, everything open from behind, driver's seat) to models-src/check/car-03.webp
const m = document.getElementById('car'), W = (ms) => new Promise((r) => setTimeout(r, ms)), F = window.__film;
let first = true;
import { inner } from '/src/night.js';
// keeps drawing when the window is minimised, where browsers stop animation frames
window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 16); window.cancelAnimationFrame = clearTimeout;
const R = inner(m, 'renderer'); R.threeRenderer.setAnimationLoop(null); R.threeRenderer.setAnimationLoop((t) => R.render(t));
export async function run(list, night) { window.__log = []; for (const i of list) { await sheet(i, night); window.__log.push(i); } }
export async function sheet(i, night = false) {
  if (i || !first) { const l = new Promise((r) => m.addEventListener('load', r, { once: true })); F.show(i); await l; await W(2000); }
  first = false;
  const c = document.createElement('canvas'); c.width = 2400; c.height = 450;
  const g = c.getContext('2d'); g.fillStyle = '#a9adb3'; g.fillRect(0, 0, 2400, 450);
  const snap = async (k) => { // read straight from the graphics card: a minimised window never shows new frames
    await W(300);
    const sc = inner(m, 'scene'), gl = R.threeRenderer.getContext();
    for (let j = 0; j < 3; j++) { sc.queueRender(); R.render(performance.now()); await W(40); }
    sc.queueRender(); R.render(performance.now());
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    R.threeRenderer.state.reset(); R.threeRenderer.setRenderTarget(null);
    for (let i = 0; i < px.length; i += 4) { const q = px[i + 3]; if (q && q < 255) for (let z = 0; z < 3; z++) px[i + z] = Math.min(255, px[i + z] * 255 / q); }
    const im = await createImageBitmap(new ImageData(new Uint8ClampedArray(px.buffer), w, h), { imageOrientation: 'flipY' });
    g.save(); g.beginPath(); g.rect(k * 800, 0, 800, 450); g.clip(); g.drawImage(im, k * 800, 0, 800, 800 * h / w); g.restore();
  };
  F.start(); F.set(1); await snap(2); F.end(); await W(600);
  const ob = m.getCameraOrbit().theta * 180 / Math.PI;
  if (night) { g.fillStyle = '#000'; g.fillRect(0, 0, 1600, 450); document.getElementById('engineBtn').click(); await W(1500); }
  m.cameraOrbit = `${ob + 48}deg 74deg 62%`; m.jumpCameraToGoal(); await snap(0);
  if (!night) for (const b of ['hoodBtn', 'doorsBtn', 'trunkBtn']) { const e = document.getElementById(b); if (!e.hidden) e.click(); }
  m.cameraOrbit = `${ob - 128}deg 70deg 74%`; m.jumpCameraToGoal(); await W(1300); await snap(1);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.92));
  await fetch(`/__poster?dir=check&id=${night ? 'night' : 'car'}-${String(i).padStart(2, '0')}`, { method: 'POST', body: blob });
}
