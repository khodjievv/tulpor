import '@google/model-viewer';
import { cars, TABS } from './cars.js';
import { setupParts, animatePart, projectPoints } from './parts.js';
import { addPlates } from './plates.js';
import { lightsOn, lightsOff, tintGlass } from './engine.js';
import { fetchCar, warmCars } from './warm.js';

const $ = (s) => document.querySelector(s);
const mv = $('#car');
const viewer = $('#viewer');
// laptops and narrow windows get the same showroom, just zoomed out to fit (the page is laid out for ~1780 x 1010)
function fitZoom() {
  const z = innerWidth > 860 ? Math.max(0.5, Math.min(1, innerWidth / 1780, innerHeight / 1010)) : 1;
  document.documentElement.style.setProperty('--z', z.toFixed(3));
}
fitZoom();
addEventListener('resize', fitZoom);
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; // a reload starts at the top, not halfway into the car
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const icons = {
  seat: '<path d="M8 4h5a2 2 0 0 1 2 2v7H9.5L8 4Zm1.5 9-1 7M15 13h3l-1 7M7 20h11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  engine: '<path d="M4 10h2V8h5V6h4v2h2l2 3v5h-2l-2 2H8l-2-2H4v-6Zm-2 2h2m16 0h2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>',
  power: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5l3.5 2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  drive: '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 4v5.5M5 16l5-2.5M19 16l-5-2.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  gear: '<path d="M6 5v14M12 5v14M18 5v7H6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
  speed: '<path d="M4.5 16a8 8 0 1 1 15 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="m12 15 4-5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  top: '<path d="M4 17a8 8 0 0 1 16 0M12 9v1M7 11l.7.7M17 11l-.7.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="m12 17 3-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
};
const svg = (name) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${icons[name] || ''}</svg>`;
const money = (n) => '$' + n.toLocaleString('en-US');
const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const poster = (c) => `/posters/${c.id}.webp`;
const glbOf = (c) => `${c.glb}?v=${__MODELS__[c.id] || 0}`; // the number changes with the file, so browsers can keep it for good

let carIndex = 0;
let car = cars[0];
let tabIndex = 0;
let box = null; // model size, worked out after it loads
let firstLoad = true;
let busy = false;
let parts = null; // doors, hood and trunk of the current car (when the model has them as separate pieces)

/* ---------- mouse lock: while the camera or the car is animating, dragging and zooming are off ---------- */
const locks = new Set();
const lockTimers = {};
function applyLock() {
  const on = locks.size > 0;
  mv.cameraControls = !on;
  document.body.classList.toggle('locked', on);
}
function lock(name) { clearTimeout(lockTimers[name]); locks.add(name); applyLock(); }
function unlock(name) { clearTimeout(lockTimers[name]); locks.delete(name); applyLock(); }
function lockFor(name, ms) { lock(name); lockTimers[name] = setTimeout(() => unlock(name), ms); }

/* ---------- opening curtain ---------- */
$('#introWord').innerHTML = [...'TULPOR.'].map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('');
const introBar = $('#introBar');
function endIntro() {
  if (!document.body.classList.contains('is-loading')) return;
  introBar.style.transform = 'scaleX(1)';
  setTimeout(() => document.body.classList.remove('is-loading'), reduceMotion ? 0 : 450);
}
setTimeout(endIntro, 9000); // never keep people waiting on a slow network

/* ---------- text that rolls up when the car changes ---------- */
function roll(el, text) {
  if (el.textContent === text) return;
  const box = el.parentElement;
  if (reduceMotion || firstLoad) { el.textContent = text; return; }
  box.classList.add('rolling');
  setTimeout(() => { el.textContent = text; box.classList.remove('rolling'); box.classList.add('rolled'); requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('rolled'))); }, 280);
}

/* ---------- fill the page for the current car ---------- */
function renderCar() {
  roll($('#make'), car.make);
  $('.title h1').classList.toggle('long', car.make.length > 9);
  roll($('#modelName'), `${car.model} - ${car.year}`);
  $('#mark').textContent = car.mark;
  $('#mark').style.setProperty('--n', Math.max(3, car.mark.length));
  $('#about').textContent = car.about;
  $('#price').innerHTML = `<small>from</small>${money(car.price)}`;
  mv.alt = `${car.make} ${car.model} in 3D. Drag to spin.`;

  $('#carNum').textContent = pad(carIndex + 1);
  $('#carTotal').textContent = pad(cars.length);
  $('#carLine').style.transform = `scaleX(${(carIndex + 1) / cars.length})`;
  $('#carNext').textContent = (() => { const n = cars[(carIndex + 1) % cars.length]; return `${n.make} ${n.model}`; })();

  $('#specs').innerHTML = car.specs.map((s, i) => {
    const val = `<div class="val">${s.value}${s.unit ? `<small>${s.unit}</small>` : ''}</div><div class="note">${s.note}</div>`;
    return `<article class="spec${s.dark ? ' dark' : ''}" style="--d:${i * 50}ms">
      <div class="top"><span class="sic">${svg(s.icon)}</span><span class="lbl">${s.label}</span></div>
      ${s.dark ? `<div class="val-box">${val}</div>` : `<div>${val}</div>`}
    </article>`;
  }).join('');

  document.querySelectorAll('.card').forEach((c) => c.classList.toggle('current', c.dataset.car === car.id));
  $('#fCar').value = car.id;
}

$('#tabs').innerHTML = TABS.map((t, i) =>
  `<button class="tab" type="button" role="tab" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${i}">${t.name}</button>`).join('');

/* ---------- camera for a tab ---------- */
const sideTurn = () => (box?.axis === 'x' ? 0 : 90) + (car.side < 0 ? 180 : 0);
const orbit = (v) => `${sideTurn() + v.turn * car.front}deg ${v.tilt}deg ${Math.round(v.zoom * 100)}%`;

function setTab(i) {
  tabIndex = i;
  zoomLevel = 1;
  lockFor('glide', 1300);
  if (tour) stopTour();
  if (inside) { exitInside(false); setTimeout(normalLimits, 900); }
  document.querySelectorAll('.tab').forEach((b) => {
    const on = +b.dataset.tab === i;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  const [title, text, extra] = car.story[i];
  $('#cardTitle').textContent = title;
  $('#cardText').textContent = text;
  $('#extra').textContent = extra;
  document.querySelectorAll('.side > *').forEach((el) => { el.style.animation = 'none'; el.offsetWidth; el.style.animation = ''; });
  mv.cameraOrbit = orbit(TABS[i].view);
  mv.cameraTarget = 'auto auto auto';
}

/* ---------- switching cars: old one slides out, new one slides in ---------- */
function showCar(i, { scroll = false } = {}) {
  i = (i + cars.length) % cars.length;
  if (busy || (i === carIndex && !firstLoad)) { if (scroll) scrollTo({ top: 0, behavior: 'smooth' }); return; }
  busy = true;
  carIndex = i;
  car = cars[i];
  if (scroll) scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  viewer.classList.remove('in');
  viewer.classList.add('out');
  $('#carLoading').classList.add('on');
  lock('load');
  renderCar();
  setEngine(false, true);
  if (!firstLoad) fetchCar(mv, glbOf(car)); // don't wait for the old car to slide out
  setTimeout(() => { mv.poster = poster(car); mv.src = glbOf(car); }, reduceMotion || firstLoad ? 0 : 420);
}

/* ---------- cinematic camera: from the driver's seat out to the full car, one full turn ---------- */
const FOV = 22;
const LIMITS = { min: 'auto 35deg 45%', max: 'auto 92deg 108%' }; // hard stop for zoom in / out
let tour = null; // running animation frame id
let inside = false;
const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10); // smootherstep: very gentle start and finish
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const lerp = (a, b, t) => a + (b - a) * t;

// which way the nose points, as a unit vector on the ground (x, z)
function nose() {
  const s = (box.axis === 'x' ? 1 : -1) * car.side;
  return box.axis === 'x' ? { x: s, z: 0 } : { x: 0, z: s };
}
const leftOf = (n) => ({ x: n.z, z: -n.x }); // driver's side (left-hand drive)
const thetaOf = (d) => (Math.atan2(d.x, d.z) * 180) / Math.PI;
// where the driver's eyes are: front row, left seat, about two thirds up
function cabinPoint() {
  const { size, center, axis } = box;
  const n = nose(), l = leftOf(n);
  const len = axis === 'x' ? size.x : size.z, wid = axis === 'x' ? size.z : size.x;
  return {
    x: center.x + n.x * len * 0.02 + l.x * wid * 0.17,
    y: center.y - size.y / 2 + size.y * 0.72,
    z: center.z + n.z * len * 0.02 + l.z * wid * 0.17,
  };
}
// the four seats: where a person's eyes are in each, and where the circle sits to move there (the headrest)
let seatKey = 'driver';
function seatPoints() {
  const { size, center, axis } = box;
  const n = nose(), l = leftOf(n);
  const len = axis === 'x' ? size.x : size.z, wid = axis === 'x' ? size.z : size.x;
  const eyeY = center.y - size.y / 2 + size.y * 0.72;
  const at = (fwd, side) => ({ x: center.x + n.x * len * fwd + l.x * wid * side, y: eyeY, z: center.z + n.z * len * fwd + l.z * wid * side });
  return [
    { key: 'driver', eye: at(0.02, 0.17) },
    { key: 'passenger', eye: at(0.02, -0.17) },
    { key: 'rearL', eye: at(-0.24, 0.18) },
    { key: 'rearR', eye: at(-0.24, -0.18) },
  ].map((q) => ({ ...q, head: { ...q.eye, y: eyeY - size.y * 0.1 } }));
}
// a camera distance that is "inside" whatever units the model uses (some cars are in centimetres)
const tiny = () => Math.max(box.size.x, box.size.z) * 0.004;
const forwardTheta = () => { const n = nose(); return thetaOf({ x: -n.x, z: -n.z }); };
function looseLimits() {
  mv.minCameraOrbit = 'auto 0deg 0m';
  mv.maxCameraOrbit = 'auto 180deg auto';
  mv.minFieldOfView = '10deg';
  mv.maxFieldOfView = '90deg';
}
function normalLimits() {
  mv.minCameraOrbit = LIMITS.min;
  mv.maxCameraOrbit = LIMITS.max;
}
function stopTour() {
  if (tour) cancelAnimationFrame(tour);
  tour = null;
  document.body.classList.remove('touring');
  unlock('tour');
}

// where the camera ends up: the current tab's view, read back from model-viewer in metres
function endPose() {
  mv.cameraTarget = 'auto auto auto';
  mv.cameraOrbit = orbit(TABS[tabIndex].view);
  mv.fieldOfView = `${FOV}deg`;
  mv.jumpCameraToGoal();
  const o = mv.getCameraOrbit();
  const t = mv.getCameraTarget();
  return { theta: (o.theta * 180) / Math.PI, phi: (o.phi * 180) / Math.PI, r: o.radius, x: t.x, y: t.y, z: t.z };
}

function playTour(ms = 6500) {
  if (!box) return; // the user asked for this film, so it plays even with reduced motion on
  stopTour();
  exitInside(false);
  normalLimits();
  const end = endPose();
  const cab = cabinPoint();
  looseLimits();
  document.body.classList.add('touring');
  lock('tour');
  const t0 = performance.now();
  const startTheta = forwardTheta(); // sitting in the driver's seat, looking out of the windscreen
  const sweep = ((((end.theta - startTheta) % 360) + 360) % 360) + 360; // a full turn, landing on the tab's view
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    const turn = ease(t); // one full turn round the car, starting from looking out of the windscreen
    const out = ease(Math.min(1, Math.max(0, (t - 0.18) / 0.72))); // stay inside a moment, then pull out
    const r = tiny() * (end.r / tiny()) ** out;
    mv.cameraTarget = `${lerp(cab.x, end.x, out)}m ${lerp(cab.y, end.y, out)}m ${lerp(cab.z, end.z, out)}m`;
    mv.cameraOrbit = `${startTheta + sweep * turn}deg ${lerp(88, end.phi, out)}deg ${r}m`;
    mv.fieldOfView = `${lerp(62, FOV, out)}deg`;
    mv.jumpCameraToGoal();
    if (t < 1) { tour = requestAnimationFrame(step); return; }
    stopTour();
    normalLimits();
    setTab(tabIndex);
  };
  tour = requestAnimationFrame(step);
}

/* ---------- look inside: stand in the cabin and drag to look around ---------- */
function enterInside() {
  if (!box) return;
  stopTour();
  inside = true;
  document.body.classList.add('inside');
  looseLimits();
  const c = cabinPoint();
  mv.cameraTarget = `${c.x}m ${c.y}m ${c.z}m`;
  mv.cameraOrbit = `${forwardTheta()}deg 88deg ${tiny()}m`;
  mv.fieldOfView = '70deg';
}
function exitInside(goBack = true) {
  if (!inside) return;
  inside = false;
  document.body.classList.remove('inside');
  mv.fieldOfView = `${FOV}deg`;
  if (goBack) { setTimeout(normalLimits, 900); setTab(tabIndex); }
}

/* ---------- zoom ---------- */
// zoom is measured against the tab's normal framing and kept between 60% and 135% of it
const ZOOM_MIN = 0.6, ZOOM_MAX = 1.12; // zooming out only goes a little past the normal view
let zoomLevel = 1;
function zoomBy(f) {
  if (locks.size) return;
  if (inside || ride) { const fov = mv.getFieldOfView(); mv.fieldOfView = `${Math.min(85, Math.max(35, fov * f))}deg`; return; }
  stopTour();
  zoomLevel = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoomLevel * f));
  const o = mv.getCameraOrbit();
  mv.cameraOrbit = `${o.theta}rad ${o.phi}rad ${Math.round(TABS[tabIndex].view.zoom * zoomLevel * 100)}%`;
}

mv.addEventListener('load', () => {
  const size = mv.getDimensions();
  const center = mv.getBoundingBoxCenter();
  box = { size, center, axis: size.x > size.z ? 'x' : 'z' };
  try { parts = setupParts(mv, { coach: !!car?.coach, coachFront: !!car?.coachFront, sideTrunk: !!car?.sideTrunk }); } catch (err) { parts = null; console.warn('parts', err); }
  if (car?.tint) tintGlass(mv, car.tint);
  syncPartButtons();
  buildDots();
  setTimeout(() => addPlates(mv, parts, car.id).catch((err) => console.warn('plates', err)), 60);
  ride = null;
  rideP = -1;
  rideDone = scrollY > 40; // a new car loaded further down the page waits outside until you are back at the top
  document.body.classList.remove('riding');
  stopTour();
  if (inside) exitInside(false);
  normalLimits();
  const wasFirst = firstLoad;
  if (!reduceMotion && !wasFirst) {
    // a new car arrives at a three-quarter angle and swings round to the side view
    mv.cameraOrbit = orbit({ turn: 25, tilt: 80, zoom: 0.9 });
    mv.jumpCameraToGoal();
  }
  setTab(tabIndex);
  if (reduceMotion) mv.jumpCameraToGoal();
  viewer.classList.remove('out');
  requestAnimationFrame(() => viewer.classList.add('in'));
  $('#carLoading').classList.remove('on');
  busy = false;
  unlock('load');
  if (wasFirst) {
    firstLoad = false;
    // no opening film: the page opens straight on the car
    endIntro();
  }
  requestAnimationFrame(onScroll);
  setTimeout(warmNext, 900);
});

/* ---------- get the other cars ready while this one is on show ---------- */
const net = navigator.connection;
const small = matchMedia('(max-width: 860px)').matches || (navigator.deviceMemory || 8) < 4;
mv.constructor.modelCacheSize = small ? 3 : cars.length;
const quiet = async () => { while (busy || locks.size || rideP > 0.02 || document.hidden) await new Promise((ok) => setTimeout(ok, 250)); };
function warmNext() {
  if (net?.saveData || /2g/.test(net?.effectiveType || '')) return;
  const n = cars.length;
  // the next car first, then the one before, then further out (phones only keep the neighbours)
  const order = [1, -1, 2, 3, 4, 5, 6, 7, 8].slice(0, small ? 1 : n - 1).map((d) => glbOf(cars[(carIndex + d + n) % n]));
  warmCars(mv, [...new Set(order)], quiet);
}
mv.addEventListener('progress', (e) => {
  const p = e.detail.totalProgress;
  if (firstLoad) introBar.style.transform = `scaleX(${0.1 + p * 0.85})`;
  $('#carLoading span').style.transform = `scaleX(${p})`;
});
mv.addEventListener('error', () => { busy = false; unlock('load'); endIntro(); $('#carLoading').classList.remove('on'); });
mv.addEventListener('camera-change', (e) => {
  if (e.detail.source !== 'user-interaction') return;
  document.body.classList.add('touched');
  if (tour) { stopTour(); normalLimits(); }
});
$('#tourBtn').addEventListener('click', () => playTour());
let spin = null;
$('.stage').addEventListener('wheel', (e) => {
  // a sideways two-finger swipe on a touchpad (or shift + wheel) spins the car round
  const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2 || (e.shiftKey && !e.ctrlKey);
  if (sideways && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    if (locks.size || (ride && rideP > 0.02)) return;
    stopTour();
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    const now = performance.now();
    if (!spin || now - spin.t > 300) { const o = mv.getCameraOrbit(); spin = { theta: o.theta, phi: o.phi, r: o.radius }; }
    spin.theta -= dx * 0.006; spin.t = now;
    mv.cameraOrbit = `${spin.theta}rad ${spin.phi}rad ${spin.r}m`;
    document.body.classList.add('touched');
    return;
  }
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  zoomBy(e.deltaY > 0 ? 1.08 : 0.93);
}, { passive: false });
// with a mouse, an up/down drag on the car slides the page (like a finger on a phone); left/right still spins the car
{
  const stage = $('.stage');
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    drag = e.pointerType === 'mouse' && e.button === 0 ? { x: e.clientX, y: e.clientY, mode: '' } : null;
  }, true);
  stage.addEventListener('pointermove', (e) => {
    if (!drag || !(e.buttons & 1)) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.mode) {
      if (Math.hypot(dx, dy) < 6) return;
      const inside = ride && rideP > 0.02; // inside the car a drag looks around
      drag.mode = Math.abs(dy) > Math.abs(dx) * 1.2 && !inside && !document.fullscreenElement ? 'page' : 'car';
      if (drag.mode === 'page') document.body.classList.add('page-drag');
    }
    if (drag.mode !== 'page') return;
    e.stopPropagation(); // the car stays still while the page slides
    if (!locks.size) scrollBy({ top: -dy, behavior: 'instant' });
    drag.x = e.clientX; drag.y = e.clientY;
  }, true);
  const end = () => { drag = null; document.body.classList.remove('page-drag'); };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', end);
}
$('#zoomIn').addEventListener('click', () => zoomBy(0.82));
$('#zoomOut').addEventListener('click', () => zoomBy(1.22));
$('#fullBtn').addEventListener('click', () => {
  const stage = $('.stage');
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.({ navigationUI: 'hide' });
});

/* ---------- doors, hood (kapot) and trunk (bagaj) ---------- */
const partBtns = [...document.querySelectorAll('[data-part]')];
function syncPartButtons() {
  partBtns.forEach((b) => { b.hidden = !parts?.has(b.dataset.part); b.setAttribute('aria-pressed', 'false'); });
}
function lookAtPart(key) {
  if (!box || ride) return;
  stopTour();
  if (inside) exitInside(false);
  const n = nose(), l = leftOf(n);
  const dir = key === 'hood' ? { x: n.x + l.x * 0.7, z: n.z + l.z * 0.7 }
    : key === 'trunk' ? { x: -n.x + l.x * 0.7, z: -n.z + l.z * 0.7 }
    : { x: l.x + n.x * 0.6, z: l.z + n.z * 0.6 };
  const r = mv.getCameraOrbit().radius;
  mv.cameraTarget = 'auto auto auto';
  mv.cameraOrbit = `${thetaOf(dir)}deg ${key === 'doors' ? 76 : 62}deg ${r}m`;
}
partBtns.forEach((b) => b.addEventListener('click', () => {
  const key = b.dataset.part;
  const open = b.getAttribute('aria-pressed') !== 'true';
  b.setAttribute('aria-pressed', String(open));
  lookAtPart(key);
  animatePart(parts, key, open ? 1 : 0, key === 'doors' ? 1200 : 1000);
  lockFor('part', key === 'doors' ? 1300 : 1100);
}));

/* ---------- hold-to-open dots: one appears when the mouse comes near a door, the hood or the trunk ---------- */
const DOT_NAMES = { FL: 'front door', FR: 'front door', RL: 'rear door', RR: 'rear door', hood: 'hood', trunk: 'trunk' };
let dots = [];
function buildDots() {
  viewer.querySelectorAll('.hs').forEach((d) => d.remove());
  dots = [];
  for (const { key } of parts?.list() || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hs';
    b.dataset.key = key;
    b.innerHTML = `<span class="hs-ring"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="hs-track" cx="22" cy="22" r="19"/><circle class="hs-fill" cx="22" cy="22" r="19" pathLength="100"/></svg><span class="hs-core"></span></span><span class="hs-tip"><kbd>Hold</kbd><span></span></span>`;
    viewer.appendChild(b);
    dots.push(b);
    labelDot(b);
  }
}
function labelDot(b) {
  const txt = `${parts.get(b.dataset.key) > 0.5 ? 'Close' : 'Open'} ${DOT_NAMES[b.dataset.key]}`;
  b.querySelector('.hs-tip span').textContent = txt;
  b.setAttribute('aria-label', txt);
}
function toggleDot(b) {
  const key = b.dataset.key;
  animatePart(parts, key, parts.get(key) > 0.5 ? 0 : 1, key === 'hood' || key === 'trunk' ? 1000 : 900);
  lockFor('part', 1050);
  b.classList.add('done');
  setTimeout(() => { b.classList.remove('done'); labelDot(b); }, 520);
}
// no buttons on the car: near a door, the hood or the trunk the mouse itself turns into a circle;
// press and hold, the circle fills, and the part opens (or closes)
const cur = document.createElement('div');
cur.className = 'part-cursor';
cur.setAttribute('aria-hidden', 'true');
cur.innerHTML = '<span class="pc-dot"></span>';
document.body.appendChild(cur);
let nearDot = null;
const mvInput = () => mv.shadowRoot?.querySelector('.userInput');
function setNear(d) {
  const el = mvInput();
  if (el) el.style.cursor = d ? 'none' : (mv.cameraControls ? 'grab' : ''); // model-viewer sets its own hand cursor
  if (d === nearDot) return;
  nearDot = d;
  document.body.classList.toggle('part-near', !!d);
}
$('.stage').addEventListener('pointermove', (e) => {
  cur.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
  if (e.pointerType !== 'mouse' || locks.size) { setNear(null); return; }
  if (ride) { setNear(seated() ? nearestSeat(e) : null); return; }
  let best = null, bestD = 70;
  for (const d of dots) {
    if (!d.classList.contains('vis')) continue;
    const r = d.getBoundingClientRect();
    const dist = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    if (dist < bestD) { bestD = dist; best = d; }
  }
  setNear(best);
});
$('.stage').addEventListener('pointerleave', () => setNear(null));
// in the car: the other seats work like the doors; the circle appears on a seat, one press moves you there
const seated = () => ride && rideP >= 0.93 && box;
const seatTargets = new Map();
function nearestSeat(e) {
  const all = seatPoints().filter((q) => q.key !== seatKey);
  const r = mv.getBoundingClientRect();
  let best = null, bestD = 90;
  projectPoints(mv, all.map((q) => q.head)).forEach((s, i) => {
    if (!s.visible) return;
    const dist = Math.hypot(e.clientX - (r.left + s.x * r.width), e.clientY - (r.top + s.y * r.height));
    if (dist < bestD) { bestD = dist; best = all[i].key; }
  });
  if (!best) return null;
  if (!seatTargets.has(best)) seatTargets.set(best, { seat: best });
  return seatTargets.get(best);
}
function goSeat(key) {
  const q = seatPoints().find((s) => s.key === key);
  if (!q || !ride) return;
  seatKey = key;
  ride[3] = { ...ride[3], t: q.eye }; // scrolling keeps you in this seat
  const o = mv.getCameraOrbit();
  mv.cameraTarget = `${q.eye.x}m ${q.eye.y}m ${q.eye.z}m`;
  mv.cameraOrbit = `${forwardTheta()}deg ${(o.phi * 180) / Math.PI}deg ${tiny()}m`; // sit down facing forward
  lockFor('seat', 1400);
}
// one press on the circle opens (or closes) the part
$('.stage').addEventListener('pointerdown', (e) => {
  if (!nearDot || e.button !== 0 || locks.size) return;
  e.stopPropagation(); // don't spin the car
  e.preventDefault();
  if (nearDot.seat) goSeat(nearDot.seat);
  else toggleDot(nearDot);
  cur.classList.remove('pop'); void cur.offsetWidth; cur.classList.add('pop');
  setTimeout(() => cur.classList.remove('pop'), 400);
  setNear(null);
}, true);
// keep every dot pinned to its part as the camera moves
(function pinDots() {
  requestAnimationFrame(pinDots);
  if (!dots.length || !parts?.screen || document.hidden) return;
  const r = { width: mv.clientWidth, height: mv.clientHeight }; // layout pixels (the page may be zoomed)
  for (const s of parts.screen()) {
    const d = dots.find((x) => x.dataset.key === s.key);
    if (!d) continue;
    d.style.transform = `translate(${s.x * r.width - 22}px, ${s.y * r.height - 22}px)`;
    d.classList.toggle('vis', s.visible && !ride);
  }
})();
viewer.addEventListener('keydown', (e) => {
  const b = e.target.closest?.('.hs');
  if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleDot(b); }
});

/* ---------- scroll ride: the doors open and the camera climbs into the driver's seat ---------- */
const rideWrap = $('#heroScroll');
const rideOK = () => matchMedia('(min-width: 861px)').matches; // scroll-driven, so it only moves when the visitor scrolls
let ride = null;
let rideP = -1;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const angTo = (a, b) => a + ((((b - a) % 360) + 540) % 360) - 180; // b, moved to the turn nearest a
function mixPose(a, b, t) {
  const th = angTo(a.th, b.th);
  return {
    t: { x: lerp(a.t.x, b.t.x, t), y: lerp(a.t.y, b.t.y, t), z: lerp(a.t.z, b.t.z, t) },
    th: lerp(a.th, th, t), ph: lerp(a.ph, b.ph, t),
    r: a.r * (b.r / a.r) ** t, // even speed from far away to inside
    fov: lerp(a.fov, b.fov, t),
  };
}
// doors glide towards where the scroll says they should be, so wheel steps never make them jump
let driverDoor = null;
const doorGoal = {};
let doorT = performance.now();
(function smoothDoors(now) {
  requestAnimationFrame(smoothDoors);
  const dt = Math.min(0.1, ((now || performance.now()) - doorT) / 1000);
  doorT = now || performance.now();
  if (!ride || !parts?.has('doors')) return;
  const k = 1 - Math.exp(-dt / 0.22);
  for (const [key, goal] of Object.entries(doorGoal)) {
    const cur = parts.get(key);
    if (Math.abs(goal - cur) > 0.0005) parts.set(key, cur + (goal - cur) * k);
  }
})();
let rideDone = false;
function startRide() {
  driverDoor = null;
  seatKey = 'driver';
  for (const key in doorGoal) delete doorGoal[key];
  stopTour();
  if (inside) exitInside(false);
  const o = mv.getCameraOrbit(), tg = mv.getCameraTarget();
  const from = { t: { x: tg.x, y: tg.y, z: tg.z }, th: (o.theta * 180) / Math.PI, ph: (o.phi * 180) / Math.PI, r: o.radius, fov: mv.getFieldOfView() };
  const n = nose(), l = leftOf(n), seat = cabinPoint(), c = box.center;
  const wid = box.axis === 'x' ? box.size.z : box.size.x;
  ride = [
    from,
    { t: { x: c.x, y: c.y, z: c.z }, th: thetaOf({ x: l.x + n.x * 0.9, z: l.z + n.z * 0.9 }), ph: 72, r: from.r * 0.95, fov: 24 },
    { t: seat, th: thetaOf({ x: l.x + n.x * 0.3, z: l.z + n.z * 0.3 }), ph: 80, r: wid * 1.15, fov: 42 }, // just outside the open front door
    { t: seat, th: forwardTheta(), ph: 87, r: tiny(), fov: 72 },
  ];
  looseLimits();
  mv.interpolationDecay = 260; // the camera trails the scroll a little, so the ride stays smooth
  document.body.classList.add('riding');
}
function endRide() {
  ride = null;
  mv.interpolationDecay = 170;
  document.body.classList.remove('in-car');
  mv.exposure = 1.1;
  unlock('ride');
  document.body.classList.remove('riding');
  $('#sceneCap').innerHTML = '';
  const doorsOn = $('#doorsBtn').getAttribute('aria-pressed') === 'true';
  if (parts?.has('doors')) animatePart(parts, 'doors', doorsOn ? 1 : 0, 700);
  mv.fieldOfView = `${FOV}deg`;
  setTab(tabIndex);
  setTimeout(() => { if (!ride && !inside && !tour) normalLimits(); }, 900);
}
const CAPS = [
  [0.04, ''],
  [0.36, '360°<small>keep scrolling</small>'],
  [0.58, () => (parts?.has('doors') ? 'Doors open<small>keep scrolling</small>' : 'Walk up to it<small>keep scrolling</small>')],
  [0.76, 'Step in<small>keep scrolling</small>'],
  [0.93, 'Take a seat'],
  [1.01, "Driver's seat<small>drag to look around · scroll up to step out</small>"],
];
function onScroll() {
  if (!box || busy || !rideOK()) return;
  const box2 = rideWrap.getBoundingClientRect();
  const span = box2.height - innerHeight; // on-screen pixels, so page zoom does not matter
  if (span <= 0) return;
  const p = clamp01(-box2.top / span);
  // scrolled on past the showroom: put the car back exactly as it was; coming back up, it stays that way
  // until the visitor is back at the very top, and the ride can play again
  if (-box2.top > span + innerHeight * 0.2) {
    if (!locks.has('ride')) { if (ride) endRide(); rideDone = true; }
    return;
  }
  if (p < 0.01) rideDone = false;
  if (rideDone) return;
  if (Math.abs(p - rideP) < 0.0005) return;
  const prev = rideP;
  rideP = p;
  $('#rideBar').style.transform = `scaleY(${p})`;
  if (p < 0.01) { if (ride) endRide(); return; }
  if (!ride) startRide();
  document.body.classList.toggle('in-car', p > 0.72); // the big model name only belongs outside the car
  // cabins are dark under a roof: lift the exposure as the camera goes in, like a phone camera would
  mv.exposure = 1.1 + 0.55 * Math.min(1, Math.max(0, (p - 0.6) / 0.3));
  if (p < 0.93) lock('ride');
  else if (prev < 0.93) settleRide(); // hold everything until the camera is really in the seat
  const [P0, P1, P2, P3] = ride;
  const spun = { ...P0, th: P0.th + 360 };
  const q = p < 0.36 ? { ...P0, th: P0.th + 360 * ease(p / 0.36), ph: lerp(P0.ph, 74, Math.sin((Math.PI * p) / 0.36) * 0.6) } // one slow full turn
    : p < 0.56 ? mixPose(spun, P1, ease((p - 0.36) / 0.2)) // swing to the driver's side while all doors open
    : p < 0.74 ? mixPose(P1, P2, ease((p - 0.56) / 0.18)) // walk up to the open door
    : p < 0.93 ? mixPose(P2, P3, soft((p - 0.74) / 0.19)) // glide in through the door, onto the seat
    : P3;
  mv.cameraTarget = `${q.t.x}m ${q.t.y}m ${q.t.z}m`;
  if (p < 0.93 || prev < 0.93) mv.cameraOrbit = `${q.th}deg ${q.ph}deg ${q.r}m`;
  mv.fieldOfView = `${q.fov}deg`;
  if (parts?.has('doors')) {
    // the three other doors open while the camera swings round; the driver's door opens slowly
    // as you walk up to it and slide onto the seat
    if (!driverDoor && p > 0.4) {
      // the front door on the seat's side (the side the camera walks up to)
      const l = leftOf(nose());
      const side = parts.list().find((d) => (d.key === 'FL' || d.key === 'FR') && d.normal.x * l.x + d.normal.z * l.z > 0);
      driverDoor = side?.key || ['FL', 'FR'].filter((k) => parts.has(k)).sort((a, b) => parts.distance(a) - parts.distance(b))[0] || 'FL';
    }
    for (const k of ['FL', 'FR', 'RL', 'RR']) {
      if (!parts.has(k)) continue;
      doorGoal[k] = k === driverDoor ? ease(clamp01((p - 0.46) / 0.22)) : ease(clamp01((p - 0.38) / 0.2));
    }
  }
  const cap = CAPS.find(([at]) => p < at)[1];
  const html = typeof cap === 'function' ? cap() : cap;
  if ($('#sceneCap').innerHTML !== html) $('#sceneCap').innerHTML = html;
}
// the ride is finished only once the camera has actually arrived in the seat and the doors are open
let settleId = 0;
function settleRide() {
  lock('ride');
  const id = ++settleId, t0 = performance.now();
  (function check() {
    if (id !== settleId || !ride) return;
    const P3 = ride[3], o = mv.getCameraOrbit(), t = mv.getCameraTarget();
    const d = Math.hypot(t.x - P3.t.x, t.y - P3.t.y, t.z - P3.t.z) / Math.max(box.size.x, box.size.z);
    const doorsDone = ['FL', 'FR', 'RL', 'RR'].every((k) => !parts?.has(k) || Math.abs(parts.get(k) - (doorGoal[k] ?? 0)) < 0.02);
    const there = d < 0.004 && Math.abs(o.radius - P3.r) < P3.r * 0.2 + tiny() && doorsDone;
    if ((there && performance.now() - t0 > 500) || performance.now() - t0 > 4000) unlock('ride');
    else requestAnimationFrame(check);
  })();
}
// while the ride is still playing, the page can't scroll on past it into the next section
function rideEndY() {
  const b = rideWrap.getBoundingClientRect();
  return scrollY + b.top + b.height - innerHeight;
}
const rideBusy = () => rideOK() && ride && locks.has('ride');
addEventListener('scroll', () => {
  if (rideBusy()) { const end = rideEndY(); if (scrollY > end + 1) scrollTo({ top: end, behavior: 'instant' }); }
}, { passive: true });
addEventListener('wheel', (e) => {
  if (e.deltaY > 0 && rideBusy() && scrollY >= rideEndY() - 2) e.preventDefault();
}, { passive: false });
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });
addEventListener('resize', () => { rideP = -1; requestAnimationFrame(onScroll); });

// the big model name slides the other way to the mouse, so it feels like it sits far behind the car
{
  const markEl = $('#mark');
  let goal = 0, now = 0, raf = 0;
  const step = () => {
    now += (goal - now) * 0.08;
    markEl.style.setProperty('--mx', `${now.toFixed(1)}px`);
    raf = Math.abs(goal - now) > 0.3 ? requestAnimationFrame(step) : 0;
  };
  $('.stage').addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || reduceMotion) return;
    goal = -(e.clientX / innerWidth - 0.5) * Math.min(260, innerWidth * 0.16);
    if (!raf) raf = requestAnimationFrame(step);
  });
  $('.stage').addEventListener('pointerleave', () => { goal = 0; if (!raf) raf = requestAnimationFrame(step); });
}

/* ---------- start engine: head, tail and running lights on (no sound) ---------- */
const engineBtn = $('#engineBtn');
var fadeTimer; // var: setEngine may run before this line
function setEngine(on, quick = false) {
  const engineBtn = $('#engineBtn'); // may run before the line above, while the first car loads
  const wasOn = engineBtn.getAttribute('aria-pressed') === 'true';
  engineBtn.setAttribute('aria-pressed', String(on));
  engineBtn.querySelector('span').textContent = on ? 'Stop engine' : 'Start engine';
  if (document.body.classList.contains('engine-on') !== on) { // the page fades to black, or back to white
    document.body.classList.add('fading');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => document.body.classList.remove('fading'), 1200);
    document.querySelector('meta[name="theme-color"]').content = on ? '#000000' : '#eceef1';
  }
  document.body.classList.toggle('engine-on', on);
  if (on) {
    lightsOn(mv, parts);
  } else {
    if (wasOn) lightsOff(mv, quick);
  }
}
engineBtn.addEventListener('click', () => setEngine(engineBtn.getAttribute('aria-pressed') !== 'true'));
document.addEventListener('visibilitychange', () => { if (document.hidden) setEngine(false); });

$('#carPrev').addEventListener('click', () => showCar(carIndex - 1));
$('#carNextBtn').addEventListener('click', () => showCar(carIndex + 1));
addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, [role="tab"]')) return;
  if (scrollY > innerHeight * 0.6) return;
  if (e.key === 'ArrowRight') showCar(carIndex + 1);
  if (e.key === 'ArrowLeft') showCar(carIndex - 1);
});

/* ---------- side tabs ---------- */
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b && ride) scrollTo({ top: 0, behavior: 'smooth' }); // leave the ride first, then the tab's view
  if (b) setTab(+b.dataset.tab);
});
$('#tabs').addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const n = TABS.length;
  const next = (tabIndex + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + n) % n;
  setTab(next);
  $(`[data-tab="${next}"]`).focus();
});

const infoBtn = $('#infoBtn');
infoBtn.addEventListener('click', () => {
  const open = infoBtn.getAttribute('aria-expanded') !== 'true';
  infoBtn.setAttribute('aria-expanded', String(open));
  $('#about').hidden = !open;
});

const specs = $('#specs');
const step = () => (specs.querySelector('.spec')?.offsetWidth || 260) + 14;
$('#prev').addEventListener('click', () => specs.scrollBy({ left: -step() }));
$('#next').addEventListener('click', () => specs.scrollBy({ left: step() }));

/* ---------- the collection ---------- */
const brands = ['All', ...new Set(cars.map((c) => c.make.split('-')[0]))];
let brand = 'All';
$('#chips').innerHTML = brands.map((b) => `<button class="chip${b === 'All' ? ' on' : ''}" type="button" aria-pressed="${b === 'All'}" data-brand="${esc(b)}">${esc(b)}</button>`).join('');
function renderGrid() {
  const list = cars.filter((c) => brand === 'All' || c.make.startsWith(brand));
  $('#grid').innerHTML = list.map((c, i) => {
    const hp = c.specs.find((s) => s.icon === 'power');
    const sprint = c.specs.find((s) => s.icon === 'speed');
    return `<article class="card${c.id === car.id ? ' current' : ''}" data-car="${c.id}" style="--d:${i * 70}ms">
      <button class="card-hit" type="button" data-show="${c.id}" aria-label="View the ${esc(c.make)} ${esc(c.model)} in 3D"></button>
      <div class="card-art"><span class="card-mark" aria-hidden="true" style="--n:${Math.max(3, c.mark.length)}">${esc(c.mark)}</span><img src="${poster(c)}" alt="" loading="lazy" onerror="this.remove()" /></div>
      <div class="card-body">
        <p class="card-make">${esc(c.make)} · ${c.year}</p>
        <h3>${esc(c.model)}</h3>
        <ul class="card-stats"><li><b>${hp.value}</b> hp</li><li><b>${sprint.value}</b> s 0–100</li><li>${esc(c.specs[3].value)}</li></ul>
        <div class="card-foot"><span class="price"><small>from</small>${money(c.price)}</span><span class="card-go">View in 3D <span aria-hidden="true">→</span></span></div>
      </div>
    </article>`;
  }).join('');
}
$('#chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-brand]');
  if (!b) return;
  brand = b.dataset.brand;
  document.querySelectorAll('.chip').forEach((c) => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
  renderGrid();
});
$('#grid').addEventListener('click', (e) => {
  const b = e.target.closest('[data-show]');
  if (b) showCar(cars.findIndex((c) => c.id === b.dataset.show), { scroll: true });
});

/* ---------- test drive form (demo: nothing is sent) ---------- */
$('#fCar').innerHTML = cars.map((c) => `<option value="${c.id}">${esc(c.make)} ${esc(c.model)} (${c.year})</option>`).join('');
const day = $('#fDay');
const today = new Date();
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
day.min = iso(new Date(today.getTime() + 864e5));
day.value = day.min;
$('#slots').innerHTML = ['10:00', '11:30', '13:00', '14:30', '16:00', '17:30', '19:00']
  .map((t, i) => `<label class="slot"><input type="radio" name="time" value="${t}"${i === 1 ? ' checked' : ''} /><span>${t}</span></label>`).join('');
$('#driveForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  const bad = [...f.querySelectorAll('[required]')].find((el) => !el.value.trim());
  f.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  const note = $('#formNote');
  if (bad) { bad.setAttribute('aria-invalid', 'true'); bad.focus(); note.textContent = 'Please fill in every field.'; note.className = 'form-note err'; return; }
  const c = cars.find((x) => x.id === f.car.value);
  const when = new Date(f.day.value + 'T00:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  note.textContent = `Done, ${f.name.value.trim().split(' ')[0]}! The ${c.make} ${c.model} is yours on ${when} at ${f.time.value}. (Demo: nothing was sent.)`;
  note.className = 'form-note ok';
  f.classList.add('sent');
});
$('#fCar').addEventListener('change', (e) => showCar(cars.findIndex((c) => c.id === e.target.value)));

/* ---------- sliding dark pill in the top menu ---------- */
const pills = $('#pills');
const glider = pills.querySelector('.pill-glider');
function moveGlider() {
  const on = pills.querySelector('.pill.on');
  if (!on) return;
  glider.style.width = on.offsetWidth + 'px';
  glider.style.transform = `translateX(${on.offsetLeft}px)`;
}
function setPill(a) {
  pills.querySelectorAll('.pill').forEach((p) => { p.classList.toggle('on', p === a); p.toggleAttribute('aria-current', p === a); });
  moveGlider();
}
// follow the section on screen
const sections = [...pills.querySelectorAll('.pill')].map((a) => [a, a.getAttribute('href') === '#top' ? $('#heroScroll') : document.querySelector(a.getAttribute('href'))]);
const spy = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { const hit = sections.find(([, s]) => s === en.target); if (hit) setPill(hit[0]); }
}, { rootMargin: '-45% 0px -50% 0px' });
sections.forEach(([, s]) => s && spy.observe(s));
addEventListener('resize', moveGlider);
document.fonts?.ready.then(moveGlider);

/* ---------- reveal on scroll ---------- */
const reveal = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { en.target.classList.add('seen'); reveal.unobserve(en.target); }
}, { threshold: 0.15 });
function watchReveals() { document.querySelectorAll('.bottom, .collection, .drive, .card').forEach((el) => reveal.observe(el)); }

renderGrid();
watchReveals();
$('#chips').addEventListener('click', () => watchReveals());
showCar(0);
moveGlider();
