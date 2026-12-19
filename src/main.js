import { makePaint } from './paint.js';
import { makePlan } from './plan.js';
import '@google/model-viewer';
import { cars, BRANDS, TABS } from './cars.js';
import details from './details.json'; // where each car's numbered points go (made by tools/points.html)
import { FINISHES, applyFinish } from './finish.js';
import { morphCard } from './morph-card.js';
import { setupParts, animatePart, projectPoints } from './parts.js';
import { addPlates } from './plates.js';
import { lightsOn, lightsOff, tintGlass } from './engine.js';
import { touchUp } from './touch-up.js';
import { inner } from './night.js';
import { letters, rush } from './lettering.js';
import { joinMeshes } from './batch.js';
import { fetchCar, warmCars } from './warm.js';
import { studioLight, fetchShade, addShade, dressCar, carShapes, sharpen, easeMotion, lidLamp, lampsOff } from './studio.js';
sharpen();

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
const poster = (c) => `/posters/${c.id}.webp?v=5`;
const glbOf = (c) => `${c.glb}?v=${__MODELS__[c.id] || 0}`; // the number changes with the file, so browsers can keep it for good

const small = matchMedia('(max-width: 860px)').matches; // phones
const light = small || (navigator.deviceMemory || 8) < 4;
let carIndex = 0;
let car = cars[0];
let tabIndex = 0;
let box = null; // model size, worked out after it loads
let firstLoad = true;
let busy = false;
let toTop = false; // a car picked further down the page: the page is on its way up
let parts = null; // doors, hood and trunk of the current car (when the model has them as separate pieces)

/* ---------- mouse lock: while the camera or the car is animating, dragging and zooming are off ---------- */
const locks = new Set();
const lockTimers = {};
function applyLock() {
  const on = locks.size > 0;
  mv.cameraControls = !on;
  // a press that is still held when the lock comes would be remembered for good and block every later drag
  if (on) inner(mv, 'controls')?.pointers.splice(0);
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
  letters($('#mark'), car.mark);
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

  planFor(car);
}

const planFor = makePlan(cars, { picture: poster, show: (id) => showCar(cars.findIndex((c) => c.id === id), { scroll: true }) });

$('#tabs').innerHTML = TABS.map((t, i) =>
  `<button class="tab" type="button" role="tab" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${i}">${t.name}</button>`).join('');

/* ---------- camera for a tab ---------- */
const sideTurn = () => (box?.axis === 'x' ? 0 : 90) + (car.side < 0 ? 180 : 0);
const orbit = (v) => `${sideTurn() + v.turn * car.front}deg ${v.tilt}deg ${Math.round(v.zoom * 100)}%`;

// phones show the car small, so it must stand in the same place every time: tall or low, the wheels are on one line
function restTarget() {
  if (!box || !small) return 'auto auto auto';
  const { size, center } = box;
  return `auto ${(center.y - size.y / 2 + Math.max(size.x, size.z) * 0.175).toFixed(4)}m auto`;
}

function setTab(i) {
  tabIndex = i;
  zoomLevel = 1;
  lockFor('glide', 1300);
  if (pointsOn) closePoints(false);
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
  mv.cameraTarget = restTarget();
}

/* ---------- the showroom takes the colour of the car ---------- */
const paint = makePaint($('#paint'));
let colourTimer, poured = Promise.resolve(), pending = null;
const pageColour = () => car.page || '#eceef1';
function colourPage(source) {
  const b = document.body, hex = car.page;
  const [r, g, bl] = hex ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [255, 255, 255];
  const light = r * 0.299 + g * 0.587 + bl * 0.114 > 150;
  poured = paint.pour(hex, source);
  b.classList.add('fading', 'pouring');
  clearTimeout(colourTimer);
  colourTimer = setTimeout(() => b.classList.remove('fading', 'pouring'), 1700);
  if (hex) b.style.setProperty('--car', hex);
  b.classList.toggle('tint', !!hex);
  b.classList.toggle('tint-light', !!hex && light);
  document.querySelector('meta[name="theme-color"]').content = pageColour();
}
// full screen shows only the stage, so the paint moves in with it
document.addEventListener('fullscreenchange', () => (document.fullscreenElement?.matches('.stage') ? document.fullscreenElement : $('.hero')).prepend($('#paint')));

/* ---------- switching cars: old one slides out, new one slides in ---------- */
function showCar(i, { scroll = false, from = null } = {}) {
  i = (i + cars.length) % cars.length;
  if (busy) pending = i === carIndex ? null : { i, from }; // pressed while another car is still loading: it comes next
  if (busy || (i === carIndex && !firstLoad)) { if (scroll) scrollTo({ top: 0, behavior: small ? 'instant' : 'smooth' }); return; }
  busy = true;
  carIndex = i;
  car = cars[i];
  toTop = scroll;
  // phones go straight up: the long ride past every card was slow and the colour had already finished pouring
  if (scroll) scrollTo({ top: 0, behavior: small ? 'instant' : reduceMotion ? 'auto' : 'smooth' });
  viewer.classList.remove('in');
  viewer.classList.add('out');
  $('#carLoading').classList.add('on');
  lock('load');
  renderCar();
  setEngine(false, true);
  if (!firstLoad) colourPage(from);
  if (!car.still) fetchShade(car.id);
  const url = glbOf(car), mine = car;
  if (small && !firstLoad) { // a phone cannot unpack a car and pour paint at once: download now, unpack when the wave is nearly done
    fetch(url).then((r) => r.arrayBuffer()).catch(() => {});
    poured.then(() => { if (car === mine) mv.src = url; });
    return;
  }
  if (!firstLoad) fetchCar(mv, url); // don't wait for the old car to slide out
  if (firstLoad) mv.poster = poster(car); // later cars have none: it showed the car smaller for a moment
  setTimeout(() => { mv.src = url; }, reduceMotion || firstLoad ? 0 : 420);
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
const leftOf = (n) => (car.rhd ? { x: -n.z, z: n.x } : { x: n.z, z: -n.x }); // the driver's side
const thetaOf = (d) => (Math.atan2(d.x, d.z) * 180) / Math.PI;
// where the driver's eyes are: front row, left seat, about two thirds up
function cabinPoint() {
  const { size, center, axis } = box;
  const n = nose(), l = leftOf(n);
  const len = axis === 'x' ? size.x : size.z, wid = axis === 'x' ? size.z : size.x, f = 0.02 + (car.seat || 0);
  return {
    x: center.x + n.x * len * f + l.x * wid * 0.17,
    y: center.y - size.y / 2 + size.y * 0.72,
    z: center.z + n.z * len * f + l.z * wid * 0.17,
  };
}
// the four seats: where a person's eyes are in each, and where the circle sits to move there (the headrest)
let seatKey = 'driver';
function seatPoints() {
  const { size, center, axis } = box;
  const n = nose(), l = leftOf(n);
  const len = axis === 'x' ? size.x : size.z, wid = axis === 'x' ? size.z : size.x;
  const eyeY = center.y - size.y / 2 + size.y * 0.72;
  const back = car.seat || 0;
  const at = (fwd, side) => ({ x: center.x + n.x * len * fwd + l.x * wid * side, y: eyeY, z: center.z + n.z * len * fwd + l.z * wid * side });
  return [
    { key: 'driver', eye: at(0.02 + back, 0.17) },
    { key: 'passenger', eye: at(0.02 + back, -0.17) },
    ...(+car.specs[0].value > 2 ? [{ key: 'rearL', eye: at(-0.2, 0.18) }, { key: 'rearR', eye: at(-0.2, -0.18) }] : []),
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
  if (tour) { cancelAnimationFrame(tour); document.body.classList.remove('in-car'); }
  tour = null;
  document.body.classList.remove('touring');
  unlock('tour');
}

// where the camera ends up: the current tab's view, read back from model-viewer in metres
function endPose() {
  mv.cameraTarget = restTarget();
  mv.cameraOrbit = orbit(TABS[tabIndex].view);
  mv.fieldOfView = `${FOV}deg`;
  mv.jumpCameraToGoal();
  const o = mv.getCameraOrbit();
  const t = mv.getCameraTarget();
  return { theta: (o.theta * 180) / Math.PI, phi: (o.phi * 180) / Math.PI, r: o.radius, x: t.x, y: t.y, z: t.z };
}

function playTour(ms = 6500) {
  if (!box || ride) return; // the user asked for this film, so it plays even with reduced motion on
  closePoints(false);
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
    document.body.classList.toggle('in-car', out < 0.93); // the page's text only belongs outside the car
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
  easeMotion(mv);
  studioLight(mv, box.axis);
  let shaded = null;
  lampsOff();
  const shapes = car.still ? null : carShapes(mv); // before the doors are regrouped
  // a 'still' car is shown exactly as its author made it: nothing opens and nothing is changed
  if (car.still) parts = null;
  else try { parts = setupParts(mv, { coach: !!car?.coach, coachFront: !!car?.coachFront, sideTrunk: car?.sideTrunk, also: car?.also, onLid: lidLamp }); } catch (err) { parts = null; console.warn('parts', err); }
  const paints = car.finish ? applyFinish(mv, car.finish, car.colour) : [];
  if (car?.tint) tintGlass(mv, car.tint);
  if (shapes) {
    const mine = car;
    touchUp(mv, car.id, nose(), leftOf(nose()));
    dressCar(mv, { flakes: FINISHES[car.finish]?.flakes, paints, unit: Math.max(size.x, size.z) / 5 });
    shaded = addShade(mv, car.id, shapes, () => car === mine);
  }
  syncPartButtons();
  buildDots();
  buildPoints();
  engineBtn.hidden = !!car.still;
  document.body.classList.toggle('no-ride', !!car.still);
  if (!car.still) {
    const mine = car, shown = inner(mv, 'scene').model;
    const here = () => car === mine && inner(mv, 'scene').model === shown;
    setTimeout(async () => {
      await addPlates(mv, parts, mine.id).catch((err) => console.warn('plates', err));
      await shaded;
      if (here() && !/nojoin/.test(location.search)) joinMeshes(mv, mine.id, here, calm).catch((err) => console.warn('join', err));
    }, 60);
  }
  cancelAnimationFrame(film); film = 0;
  ride = null;
  rideP = 0;
  unlock('ride');
  mv.exposure = 1.1;
  if (scrollY - rideTop() < rideSpan() + 4) scrollTo({ top: 0, behavior: 'instant' }); // still in the showroom: every car starts from the top
  fitShowroom();
  if (toTop && scrollY > 2) scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); // the line above may have stopped it
  document.body.classList.remove('riding', 'in-car');
  stopTour();
  if (inside) exitInside(false);
  normalLimits();
  const wasFirst = firstLoad;
  if (!reduceMotion && !wasFirst && !small) {
    // a new car arrives at a three-quarter angle and swings round to the side view
    mv.cameraOrbit = orbit({ turn: 25, tilt: 80, zoom: 0.9 });
    mv.jumpCameraToGoal();
  }
  setTab(tabIndex);
  if (reduceMotion || small) mv.jumpCameraToGoal(); // a phone gets the car in its place at once, with no slow zoom
  viewer.classList.remove('out');
  if (!firstLoad) rush();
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
  setTimeout(warmNext, small ? 2500 : 900);
  if (pending) { const p = pending; pending = null; if (p.i !== carIndex) setTimeout(() => showCar(p.i, { from: p.from }), 350); }
});

/* ---------- get the other cars ready while this one is on show ---------- */
const net = navigator.connection;
mv.constructor.modelCacheSize = light ? 3 : 6;
// small jobs on the car on show wait for a moment when nobody is turning it and its film is not playing
let scrolled = 0;
addEventListener('scroll', () => { scrolled = performance.now(); }, { passive: true });
const calm = async () => { while (busy || locks.size || film || drag || performance.now() - scrolled < 400 || document.hidden) await new Promise((ok) => setTimeout(ok, 120)); };
const quiet = async () => { while (busy || locks.size || rideP > 0.02 || document.hidden) await new Promise((ok) => setTimeout(ok, 250)); };
function warmNext() {
  if (net?.saveData || /2g/.test(net?.effectiveType || '')) return;
  const n = cars.length;
  // the next car first, then the one before, then further out (phones only keep the neighbours)
  const order = [1, -1, 2, 3].slice(0, light ? 1 : 4).map((d) => cars[(carIndex + d + n) % n]).map((c) => (c.still || fetchShade(c.id), glbOf(c)));
  warmCars(mv, [...new Set(order)], quiet);
}
mv.addEventListener('progress', (e) => {
  const p = e.detail.totalProgress;
  if (firstLoad) introBar.style.transform = `scaleX(${0.1 + p * 0.85})`;
  $('#carLoading span').style.transform = `scaleX(${p})`;
});
mv.addEventListener('error', () => { busy = false; pending = null; unlock('load'); endIntro(); $('#carLoading').classList.remove('on'); });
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
// Drag with the mouse anywhere in the showroom, on the car, the background or the texts. One hold does both at once:
// left/right spins the car, up/down slides the page (like a finger on a phone). In the cabin, and in the close-ups,
// a drag looks around in every direction. A press without moving, next to a door, opens that door.
const inCabin = () => ride && rideP > 0.02;
let drag = null;
{
  const PULL = 26; // how far up or down the hand goes before the page comes along, so a spin does not shake it
  $('.stage').addEventListener('pointerdown', (e) => {
    drag = null;
    if (e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest?.('button, a, input, select, textarea, .pt-bar')) return;
    if (locks.size === 1 && locks.has('glide')) unlock('glide'); // the car is only settling: the hand takes over
    drag = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false, page: false, orbit: null, near: locks.size ? null : nearDot };
    e.stopPropagation(); // the same hand for every car: model-viewer does not see the mouse
    e.preventDefault(); // no text selection, no dragged pictures
    document.activeElement?.blur?.();
  }, true);
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerType !== 'mouse') return;
    if (!(e.buttons & 1)) { end(); return; }
    if (!drag.on) {
      if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
      drag.on = true;
      document.body.classList.add('car-drag');
      setNear(null);
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    if (locks.size === 1 && locks.has('glide')) unlock('glide');
    if (locks.size) { drag.orbit = null; drag.y0 = e.clientY; drag.page = false; return; } // wait for the film or the new car, then carry on
    const cabin = inCabin(), close = cabin || pointsOn || inside;
    let tilt = dy;
    if (!close && !document.fullscreenElement) {
      if (!drag.page && Math.abs(e.clientY - drag.y0) > PULL) drag.page = true;
      tilt = 0;
      if (drag.page) {
        if (dy < 0 || scrollY > 0) scrollBy({ top: -dy, behavior: 'instant' });
        else tilt = dy; // the page is at its top already: the car tilts instead
      }
    }
    if (drag.cabin !== cabin) { drag.cabin = cabin; drag.orbit = null; }
    if (!dx && !tilt) return;
    stopTour();
    const o = (drag.orbit ||= mv.getCameraOrbit()), k = (2 * Math.PI * (close && !(pointsOn && !spots()[pointAt]?.in) ? 0.6 : 1.25)) / mv.clientHeight;
    o.theta -= dx * k;
    o.phi = close ? Math.min(2.5, Math.max(0.4, o.phi - tilt * k)) : Math.min(1.6, Math.max(0.62, o.phi - tilt * k));
    mv.cameraOrbit = `${o.theta}rad ${o.phi}rad ${o.radius}m`;
    document.body.classList.add('touched');
  }, true);
  const end = () => { drag = null; document.body.classList.remove('car-drag'); };
  addEventListener('pointerup', (e) => {
    const d = drag;
    end();
    if (d?.near && !d.on && e.button === 0) pressNear(d.near);
  }, true);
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
  closePoints(false);
  stopTour();
  if (inside) exitInside(false);
  const n = nose(), l = leftOf(n);
  const dir = key === 'hood' ? { x: n.x + l.x * 0.7, z: n.z + l.z * 0.7 }
    : key === 'trunk' ? { x: -n.x + l.x * 0.7, z: -n.z + l.z * 0.7 }
    : { x: l.x + n.x * 0.6, z: l.z + n.z * 0.6 };
  const r = mv.getCameraOrbit().radius;
  mv.cameraTarget = restTarget();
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
  if (e.pointerType !== 'mouse' || locks.size || pointsOn || drag?.on) { setNear(null); return; }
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
const seated = () => ride && rideP >= 1 && !film && box;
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
  const o = mv.getCameraOrbit();
  mv.cameraTarget = `${q.eye.x}m ${q.eye.y}m ${q.eye.z}m`;
  mv.cameraOrbit = `${forwardTheta()}deg ${(o.phi * 180) / Math.PI}deg ${tiny()}m`; // sit down facing forward
  lockFor('seat', 1400);
}
// one press on the circle opens (or closes) the part; called when the button is let go without dragging
function pressNear(target) {
  if (locks.size) return;
  if (target.seat) goSeat(target.seat);
  else toggleDot(target);
  cur.classList.remove('pop'); void cur.offsetWidth; cur.classList.add('pop');
  setTimeout(() => cur.classList.remove('pop'), 400);
  setNear(null);
}
// keep every dot pinned to its part as the camera moves
(function pinDots() {
  requestAnimationFrame(pinDots);
  if (!document.hidden && box) pinPoints();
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

/* ---------- the film into the car: one scroll down plays it, one scroll up plays it backwards ---------- */
// It runs on its own clock, so it is equally smooth with any mouse or touchpad. The camera flies one
// unbroken curve: round the nose, along the driver's side, through the open door, onto the seat.
const rideWrap = $('#heroScroll');
const rideOK = () => matchMedia('(min-width: 861px)').matches && !car.still;
const FILM_IN = 4600, FILM_OUT = 3000;
let ride = null; // { keys, doors }: the curve of this ride
let rideP = 0; // where on the curve the camera is: 0 = outside, 1 = in the seat
let film = 0; // running animation frame id
const seen = new Set(); // cars whose film has played: it runs once per car, after that the page simply slides
// the showroom is taller than the screen only while its film is still to come; afterwards that extra length goes away
function fitShowroom() {
  const open = rideOK() && (!!ride || !seen.has(car.id));
  if (rideWrap.classList.contains('flat') === !open) return;
  const before = rideWrap.getBoundingClientRect().height, below = scrollY - rideTop() > 2;
  rideWrap.classList.toggle('flat', !open);
  if (below) scrollBy({ top: rideWrap.getBoundingClientRect().height - before, behavior: 'instant' }); // what is on screen stays put
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const DOORS = ['FL', 'FR', 'RL', 'RR'];

// a smooth curve through keys at uneven times: no stop at any key, gentle at both ends
function curve(keys, pick) {
  const n = keys.length, v = keys.map(pick), t = keys.map((k) => k.t);
  const m = v.map((_, i) => (i === 0 || i === n - 1 ? 0 : ((v[i + 1] - v[i]) / (t[i + 1] - t[i]) * (t[i] - t[i - 1]) + (v[i] - v[i - 1]) / (t[i] - t[i - 1]) * (t[i + 1] - t[i])) / (t[i + 1] - t[i - 1])));
  return (p) => {
    let i = 0;
    while (i < n - 2 && p > t[i + 1]) i++;
    const h = t[i + 1] - t[i], s = clamp01((p - t[i]) / h), s2 = s * s, s3 = s2 * s;
    return v[i] * (2 * s3 - 3 * s2 + 1) + m[i] * h * (s3 - 2 * s2 + s) + v[i + 1] * (3 * s2 - 2 * s3) + m[i + 1] * h * (s3 - s2);
  };
}
const DEG = Math.PI / 180;
// the camera as an eye and the way it looks (th, ph: model-viewer's angles, pointing from the target back to the eye)
function camPose() {
  const o = mv.getCameraOrbit(), g = mv.getCameraTarget();
  const s = Math.sin(o.phi);
  return { x: g.x + o.radius * s * Math.sin(o.theta), y: g.y + o.radius * Math.cos(o.phi), z: g.z + o.radius * s * Math.cos(o.theta), th: o.theta / DEG, ph: o.phi / DEG, r: o.radius, fov: mv.getFieldOfView() };
}
function setCam(q) {
  const s = Math.sin(q.ph * DEG);
  mv.cameraTarget = `${q.x - q.r * s * Math.sin(q.th * DEG)}m ${q.y - q.r * Math.cos(q.ph * DEG)}m ${q.z - q.r * s * Math.cos(q.th * DEG)}m`;
  mv.cameraOrbit = `${q.th}deg ${q.ph}deg ${q.r}m`;
  mv.fieldOfView = `${q.fov}deg`;
  mv.jumpCameraToGoal();
}
function startRide() {
  closePoints(false);
  stopTour();
  if (inside) exitInside(false);
  seatKey = 'driver';
  const from = camPose();
  const n = nose(), l = leftOf(n), seat = cabinPoint(), c = box.center;
  const len = box.axis === 'x' ? box.size.x : box.size.z, wid = box.axis === 'x' ? box.size.z : box.size.x;
  const floorY = c.y - box.size.y / 2;
  const pos = (f, s, h) => ({ x: c.x + n.x * len * f + l.x * wid * s, y: floorY + box.size.y * h, z: c.z + n.z * len * f + l.z * wid * s });
  const add = (p, f, s, y = 0) => ({ x: p.x + n.x * len * f + l.x * wid * s, y: p.y + box.size.y * y, z: p.z + n.z * len * f + l.z * wid * s });
  // which side the picture shows now: the camera goes round the nose only when the driver's door is on the far side
  const side = (from.x - c.x) * l.x + (from.z - c.z) * l.z;
  const fwd = (from.x - c.x) * n.x + (from.z - c.z) * n.z;
  const keys = [{ t: 0, eye: from, look: mv.getCameraTarget(), fov: from.fov }];
  if (side < wid * 0.6) {
    if (fwd < len * 0.7) keys.push({ t: 0.2, eye: pos(1.12, -1.35, 0.95), look: pos(0.06, 0, 0.45), fov: 27 });
    keys.push({ t: 0.4, eye: pos(1.12, 0.85, 0.86), look: pos(0.08, 0.1, 0.48), fov: 33 });
  } else keys.push({ t: 0.36, eye: pos(0.62, 1.75, 0.9), look: pos(0.05, 0.1, 0.5), fov: 33 });
  const coach = car.coachFront ? 1 : -1; // go in on the open side of the door
  keys.push(
    { t: 0.64, eye: add(seat, 0.04 * coach + 0.03, 1.12, 0.06), look: add(seat, 0.05, -0.05, -0.04), fov: 50 },
    { t: 0.83, eye: add(seat, 0.02 * coach, 0.42, 0.02), look: add(seat, 0.26, -0.12, -0.1), fov: 62 },
    { t: 1, eye: seat, look: add(seat, 0.5, 0, -0.06), fov: 72 },
  );
  let th0 = from.th;
  for (const k of keys) {
    const d = { x: k.eye.x - k.look.x, y: k.eye.y - k.look.y, z: k.eye.z - k.look.z }, r = Math.hypot(d.x, d.y, d.z);
    const th = k.t === 0 ? from.th : k.t === 1 ? forwardTheta() : Math.atan2(d.x, d.z) / DEG;
    k.th = th0 = th0 + ((((th - th0) % 360) + 540) % 360) - 180; // the short way round
    k.ph = k.t === 0 ? from.ph : k.t === 1 ? 87 : Math.acos(d.y / r) / DEG;
    k.lr = Math.log(k.t === 0 ? from.r : k.t === 1 ? tiny() : Math.min(r, from.r));
  }
  const f = Object.fromEntries([['x', (k) => k.eye.x], ['y', (k) => k.eye.y], ['z', (k) => k.eye.z], ['th', (k) => k.th], ['ph', (k) => k.ph], ['lr', (k) => k.lr], ['fov', (k) => k.fov]].map(([name, pick]) => [name, curve(keys, pick)]));
  // the front door on the seat's side opens a moment before the others
  const front = parts?.has('doors') ? parts.list().find((d) => (d.key === 'FL' || d.key === 'FR') && d.normal.x * l.x + d.normal.z * l.z > 0)?.key : null;
  ride = {
    pose: (p) => ({ x: f.x(p), y: f.y(p), z: f.z(p), th: f.th(p), ph: f.ph(p), r: Math.exp(f.lr(p)), fov: f.fov(p) }),
    doors: DOORS.filter((k) => parts?.has(k)).map((k) => ({ k, was: parts.get(k), from: k === front ? 0.28 : 0.36, to: k === front ? 0.62 : 0.72 })),
  };
  looseLimits();
  document.body.classList.add('riding');
}
function setRide(p, off, w) {
  rideP = p;
  const q = ride.pose(p);
  if (off && w > 0) for (const k in off) q[k] += off[k] * w;
  setCam(q);
  for (const d of ride.doors) parts.set(d.k, lerp(d.was, 1, soft(clamp01((p - d.from) / (d.to - d.from)))));
  document.body.classList.toggle('in-car', p > 0.3); // the page's text only belongs outside the car
  // cabins are dark under a roof: lift the exposure as the camera goes in, like a phone camera would
  mv.exposure = 1.1 + (0.55 + (car.cabinLight || 0)) * soft(clamp01((p - 0.6) / 0.35));
}
function playFilm(to) {
  cancelAnimationFrame(film);
  seen.add(car.id);
  if (!ride) { if (!to) return; startRide(); }
  lock('ride');
  holdY = rideTop() + rideSpan() / 2; // the showroom is pinned here, so this does not show on screen
  scrollTo({ top: holdY, behavior: 'instant' });
  const p0 = rideP, t0 = performance.now(), ms = (to ? FILM_IN : FILM_OUT) * Math.max(0.25, Math.abs(to - p0));
  // leaving: start from wherever the visitor is sitting and looking
  const a = camPose(), b = ride.pose(p0);
  const off = p0 === 1 ? { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z, th: ((((a.th - b.th) % 360) + 540) % 360) - 180, ph: a.ph - b.ph, fov: a.fov - b.fov } : null;
  const step = (now) => {
    const t = clamp01((now - t0) / ms);
    const e = t * t * (3 - 2 * t); // one gentle start, one gentle finish, no stops on the way
    setRide(lerp(p0, to, e), off, 1 - soft(clamp01(t / 0.45)));
    if (t < 1) { film = requestAnimationFrame(step); return; }
    film = 0;
    if (to) unlock('ride');
    else { endRide(); scrollTo({ top: 0, behavior: 'instant' }); fitShowroom(); }
  };
  film = requestAnimationFrame(step);
}
function endRide() {
  cancelAnimationFrame(film); film = 0;
  const doors = ride?.doors || [];
  const far = rideP > 0.02;
  ride = null;
  rideP = 0;
  document.body.classList.remove('in-car', 'riding');
  mv.exposure = 1.1;
  unlock('ride');
  if (far) for (const d of doors) animatePart(parts, d.k, d.was, 700);
  mv.fieldOfView = `${FOV}deg`;
  setTab(tabIndex);
  setTimeout(() => { if (!ride && !inside && !tour && !pointsOn) normalLimits(); }, 900);
}
let holdY = 0, skipRide = 0;
if (import.meta.env.DEV) window.__film = { start: startRide, set: setRide, end: endRide, show: showCar, paint, parts: () => parts }; // for checking every car
const rideTop = () => scrollY + rideWrap.getBoundingClientRect().top;
const rideSpan = () => rideWrap.getBoundingClientRect().height - innerHeight; // on-screen pixels, so page zoom does not matter
function onScroll() {
  if (!box || busy || !rideOK()) return;
  const span = rideSpan(), y = scrollY - rideTop();
  if (span <= 0) return;
  if (film) { if (Math.abs(scrollY - holdY) > 1) scrollTo({ top: holdY, behavior: 'instant' }); return; } // the page waits for the film
  if (y < 2) { if (ride) playFilm(0); else fitShowroom(); return; }
  // scrolled on past the showroom: put the car back exactly as it was
  if (y > span + innerHeight * 0.2) { if (ride) { endRide(); fitShowroom(); } return; }
  if (performance.now() < skipRide || y > span) return;
  if (!ride) { if (!seen.has(car.id) && !away) playFilm(1); } // first time down: into the car
  else if (y < span * 0.3) playFilm(0); // back up: out again
}
// coming back up from further down the page never starts the film: only a slide down from the top does
let away = false;
addEventListener('scroll', () => { const y = scrollY - rideTop(); if (y > rideSpan() + 2) away = true; else if (y < 2) away = false; }, { passive: true });
// a link in the menu goes straight to its section, without the film
document.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) { skipRide = performance.now() + 1600; away = true; } });
addEventListener('wheel', (e) => { if (film && !e.ctrlKey) e.preventDefault(); }, { passive: false });
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true });

/* ---------- numbered points: press a number and the camera goes close to that part ---------- */
const POINTS = [
  ['Paint', () => FINISHES[car.finish]?.name || 'Original finish'],
  ['Headlight', () => 'Lens and lamp'],
  ['Wheel', () => 'Rim, tyre and brake'],
  ['Nose', () => 'Grille and badge'],
  ['Cabin', () => 'Dashboard and trim'],
  ['Rear light', () => 'Lens and rear body'],
];
let pointsOn = false, pointAt = -1;
let pins = [];
const spots = () => details[car.id] || [];
const thOf = (q) => Math.atan2(q.d[0], q.d[2]) / DEG;
function buildPoints() {
  pins.forEach((b) => b.remove());
  pins = spots().map((q, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pt'; b.textContent = i + 1;
    b.setAttribute('aria-label', `${i + 1}: ${POINTS[i][0]}`);
    b.addEventListener('click', () => goPoint(i));
    viewer.appendChild(b);
    return b;
  });
  $('#pointsBtn').hidden = !pins.length;
}
function pinPoints() {
  if (!pointsOn || !box) return;
  const list = spots(), cam = camPose();
  projectPoints(mv, list.map((q) => ({ x: q.p[0], y: q.p[1], z: q.p[2] }))).forEach((s, i) => {
    const { p, d } = list[i];
    const facing = list[i].in ? pointAt !== i : d[0] * (cam.x - p[0]) + d[1] * (cam.y - p[1]) + d[2] * (cam.z - p[2]) > 0;
    pins[i].classList.toggle('vis', s.visible && facing);
    pins[i].style.transform = `translate(${s.x * mv.clientWidth}px, ${s.y * mv.clientHeight}px)`;
  });
}
function setPointText(i) {
  $('#ptTitle').textContent = i < 0 ? 'Pick a number' : `${i + 1}. ${POINTS[i][0]}`;
  $('#ptSub').textContent = i < 0 ? 'or use the arrows' : POINTS[i][1]();
  pins.forEach((b, j) => b.classList.toggle('on', j === i));
}
function openPoints() {
  if (!box || ride || busy) return;
  stopTour();
  if (inside) exitInside(false);
  pointsOn = true; pointAt = -1;
  document.body.classList.add('points-on');
  $('#pointsBtn').setAttribute('aria-pressed', 'true');
  setPointText(-1);
  looseLimits();
  mv.interpolationDecay = 260; // an unhurried flight
}
function goPoint(i) {
  const list = spots();
  pointAt = i = (i + list.length) % list.length;
  const q = list[i];
  document.body.classList.add('close-up');
  setPointText(i);
  lockFor('point', 1300);
  mv.cameraTarget = `${q.p[0]}m ${q.p[1]}m ${q.p[2]}m`;
  mv.cameraOrbit = `${thOf(q)}deg ${Math.acos(q.d[1]) / DEG}deg ${q.r}m`;
  mv.fieldOfView = q.in ? '62deg' : '30deg';
  mv.exposure = q.in ? 1.55 + (car.cabinLight || 0) : 1.1;
}
function closePoints(goBack = true) {
  if (!pointsOn) return;
  pointsOn = false; pointAt = -1;
  document.body.classList.remove('points-on', 'close-up');
  $('#pointsBtn').setAttribute('aria-pressed', 'false');
  mv.exposure = 1.1;
  mv.fieldOfView = `${FOV}deg`;
  if (goBack) setTab(tabIndex);
  setTimeout(() => { if (!ride && !inside && !tour && !pointsOn) { mv.interpolationDecay = 170; normalLimits(); } }, 1200);
}
$('#pointsBtn').addEventListener('click', () => (pointsOn ? closePoints() : openPoints()));
$('#ptPrev').addEventListener('click', () => goPoint(pointAt < 0 ? spots().length - 1 : pointAt - 1));
$('#ptNext').addEventListener('click', () => goPoint(pointAt + 1));
$('#ptClose').addEventListener('click', () => closePoints());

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
    if (e.pointerType !== 'mouse') return;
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
  engineBtn.querySelector('span').innerHTML = on ? 'Stop<i> engine</i>' : 'Start<i> engine</i>';
  if (document.body.classList.contains('engine-on') !== on) { // the page fades to black, or back to white
    document.body.classList.add('fading');
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(() => document.body.classList.remove('fading'), 1200);
    document.querySelector('meta[name="theme-color"]').content = on ? '#000000' : pageColour();
  }
  document.body.classList.toggle('engine-on', on);
  if (on) {
    lightsOn(mv, parts, car.id);
  } else {
    if (wasOn) lightsOff(mv, quick);
  }
}
engineBtn.addEventListener('click', () => setEngine(engineBtn.getAttribute('aria-pressed') !== 'true'));
$('.tools').addEventListener('click', (e) => { if (e.target.closest('.tool')) navigator.vibrate?.(12); }); // a light tick under the finger (Android)
document.addEventListener('visibilitychange', () => { if (document.hidden) setEngine(false); });

$('#carPrev').addEventListener('click', (e) => showCar(carIndex - 1, { from: e.currentTarget }));
$('#carNextBtn').addEventListener('click', (e) => showCar(carIndex + 1, { from: e.currentTarget }));
addEventListener('keydown', (e) => {
  if (e.target.closest('input, select, textarea, [role="tab"]')) return;
  if (scrollY > innerHeight * 0.6) return;
  if (e.key === 'ArrowRight') showCar(carIndex + 1, { from: $('#carNextBtn') });
  if (e.key === 'ArrowLeft') showCar(carIndex - 1, { from: $('#carPrev') });
});

/* ---------- side tabs ---------- */
$('#tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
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

/* ---------- the collection: one section per brand, one morph card per car ---------- */
const brandList = BRANDS.map((b) => ({ ...b, cars: cars.filter((c) => b.test.test(c.make)) })).filter((b) => b.cars.length);
const logoVar = (b) => `style="--logo:url('/logos/${b.logo}.svg')"`;
$('#chips').innerHTML = '<button class="chip on" type="button" aria-pressed="true" data-brand="">All</button>'
  + brandList.map((b) => `<button class="chip" type="button" aria-pressed="false" data-brand="${b.logo}"><i aria-hidden="true" ${logoVar(b)}></i>${esc(b.name)}</button>`).join('');
const SHOTS = ['with its lights on', 'headlight', 'wheel', 'cabin', 'rear light'];
for (const b of brandList) {
  const sec = document.createElement('section');
  sec.className = 'brand';
  sec.dataset.brand = b.logo;
  sec.setAttribute('aria-label', b.name);
  sec.innerHTML = `<header class="brand-head"><span class="brand-logo" aria-hidden="true" ${logoVar(b)}></span><div><h3>${esc(b.name)}</h3><p>${esc(b.line)}</p></div><span class="brand-count">${b.cars.length} ${b.cars.length > 1 ? 'cars' : 'car'}</span></header><div class="grid"></div>`;
  for (const c of b.cars) {
    const spec = (icon) => c.specs.find((s) => s.icon === icon);
    sec.lastChild.append(morphCard({
      title: c.model,
      author: `${c.make} · ${c.year}`,
      synopsis: c.about,
      stats: [
        { value: `${spec('power').value} hp`, label: 'Power' },
        { value: `${spec('speed').value} s`, label: '0–100 km/h' },
        { value: money(c.price), label: 'From' },
        { value: spec('drive').value, label: 'Drive', restOnly: true },
      ],
      scenes: SHOTS.map((t, i) => ({ src: `/cards/${c.id}-${i}.webp?v=5`, alt: `${c.make} ${c.model}, ${t}` })),
      resumeLabel: 'View in 3D',
      onResume: () => showCar(cars.indexOf(c), { scroll: true }),
      onWarm: () => { if (!net?.saveData && !small) fetchCar(mv, glbOf(c)); },
    }));
  }
  $('#brands').append(sec);
}
$('#chips').addEventListener('click', (e) => {
  const b = e.target.closest('[data-brand]');
  if (!b) return;
  document.querySelectorAll('.chip').forEach((c) => { const on = c === b; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
  document.querySelectorAll('.brand').forEach((sec) => { sec.hidden = !!b.dataset.brand && sec.dataset.brand !== b.dataset.brand; });
});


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
}, { rootMargin: '0px 0px -15% 0px' }); // not a share of the section: the collection is far taller than a phone, so 15% of it never fits
function watchReveals() { document.querySelectorAll('.bottom, .collection, .drive').forEach((el) => reveal.observe(el)); }

watchReveals();
showCar(0);
moveGlider();
