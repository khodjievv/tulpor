// Gets the other cars ready in the background, so switching is instant: each one is downloaded and
// unpacked, then its textures and shaders are handed to the graphics card in small steps between frames.
import { inner } from './night.js';

const idle = () => new Promise((ok) => (window.requestIdleCallback ? requestIdleCallback(ok, { timeout: 1500 }) : setTimeout(ok, 60)));
const ready = new Set();
let queue = [];
let running = false;

export function fetchCar(mv, url) { // start (or join) loading right now, at full speed
  return inner(mv, 'renderer')?.loader.preload(url, mv).catch(() => {});
}

async function prepare(mv, url, quiet) {
  const renderer = inner(mv, 'renderer');
  const scene = inner(mv, 'scene');
  await fetchCar(mv, url);
  const gltf = await renderer.loader.constructor.cache.get(url);
  if (!gltf?.scene) return;
  const gl = renderer.threeRenderer;
  const maps = new Set();
  gltf.scene.traverse((o) => { if (o.material) for (const v of Object.values(o.material)) if (v?.isTexture) maps.add(v); });
  for (const t of maps) { await quiet(); await idle(); gl.initTexture(t); }
  await quiet(); await idle();
  await gl.compileAsync(gltf.scene, scene.getCamera(), scene).catch(() => {});
}

// quiet(): resolves when nothing is moving on screen
export async function warmCars(mv, urls, quiet) {
  queue = urls.filter((u) => !ready.has(u));
  if (running) return;
  running = true;
  while (queue.length) {
    const url = queue.shift();
    if (ready.has(url)) continue;
    ready.add(url);
    await quiet();
    try { await prepare(mv, url, quiet); } catch (err) { console.warn('warm', err); }
  }
  running = false;
}
