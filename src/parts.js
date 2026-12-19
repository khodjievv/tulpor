// Opens and closes a car's doors, hood (kapot) and trunk (bagaj).
// model-viewer has no public API for moving parts, so we reach its three.js scene and put each
// part on a hinge we work out from the part's own bounding box.
import { Box3, DoubleSide, FrontSide, Vector3, Object3D, Quaternion } from 'three';

const lerpN = (a, b, t) => a + (b - a) * t;
const sceneOf = (mv) => {
  const sym = Object.getOwnPropertySymbols(mv).find((s) => s.description === 'scene');
  return sym ? mv[sym] : null;
};

const DOOR = /(?:^|[^a-z])(?:door|doorpanel|doorglass)[^a-z]{0,2}(?:[a-z]+_)?(fl|fr|rl|rr|bl|br)(?:[^a-z]|$)/i;
const DOOR0 = /(?:^|[^a-z])(fl|fr|rl|rr)_door(?:panel|glass)?(?:[^a-z]|$)/i; // side first: G-class_FL_door
const DOOR3 = /door(?:card)?(l|r)(f|r)(?![a-z])/i; // Forza style: boneDoorLF, doorCardRF
const DOOR4 = /door(fr|front|rear|re|bk|back)?_?(left|right)/i; // DoorFrLeft, DoorRearRight
const DOOR5 = /door_(front|rear)_?(left|right)(?![a-z])/i; // Forza: Animate_Door_FrontLeft
const DOOR2 = /(?:^|[^a-z])(?:door|doorpanel|doorglass)_(l|r)(?:[^a-z]|$)/i; // two-door cars
const HOOD = /(hood|bonnet|kapot)/i;
const TRUNK = /(tailgate|trunk|(?:^|[^a-z])boot(?:[^a-z]|$)|liftgate|bagaj)/i;

export function keyOf(name) {
  if (/(trunk|boot|hood|bonnet|engine)_?(bay|floor|carpet)|^trunk\d+_b$/i.test(name)) return null; // what is under a lid stays in the car
  if (/^(trigger|target)_/i.test(name)) return null; // empty helper nodes in game rips
  const d7 = name.match(/^(left|right)[ _]door[ _]pivot/i); if (d7) return 'F' + (d7[1][0].toLowerCase() === 'l' ? 'L' : 'R'); const d6 = name.match(/^Door([LR])[A-Z]/); if (d6) return 'F' + d6[1]; const d5 = name.match(DOOR5);
  if (d5) return (d5[1].toLowerCase() === 'front' ? 'F' : 'R') + (d5[2].toLowerCase() === 'left' ? 'L' : 'R');
  const d = name.match(DOOR) || name.match(DOOR0);
  if (d) return { fl: 'FL', fr: 'FR', rl: 'RL', rr: 'RR', bl: 'RL', br: 'RR' }[d[1].toLowerCase()];
const d3 = name.match(DOOR3);
  if (d3) return (d3[2].toLowerCase() === 'f' ? 'F' : 'R') + d3[1].toUpperCase();
  const d4 = name.match(DOOR4);
  if (d4 && d4[1]) return (/^(fr|front)$/i.test(d4[1]) ? 'F' : 'R') + (d4[2].toLowerCase() === 'left' ? 'L' : 'R');
  if (/door_?back|doorback/i.test(name)) return 'trunk';
  const d2 = name.match(DOOR2);
  if (d2) return d2[1].toLowerCase() === 'l' ? 'FL' : 'FR';
  if (HOOD.test(name)) return 'hood';
  if (TRUNK.test(name)) return 'trunk';
  return null;
}

export function setupParts(mv, opts = {}) {
  const scene = sceneOf(mv);
  const root = scene?.target;
  if (!root) return null;
  root.updateMatrixWorld(true);

  // top-most objects whose name says which part they belong to
  const groups = {};
  root.traverse((o) => {
    if (o === root) return;
    const k = opts.also?.[o.name] || keyOf(o.name || '');
    if (!k) return;
    for (let p = o.parent; p && p !== root; p = p.parent) if (keyOf(p.name || '') === k) return;
    (groups[k] ||= []).push(o);
  });
  if (!Object.keys(groups).length) return { has: () => false, set() {}, get: () => 0, list: () => [] };

  // car frame in the model root's space
  const carBox = new Box3().setFromObject(root);
  const toLocal = (v) => root.worldToLocal(v.clone());
  const cMin = toLocal(carBox.min), cMax = toLocal(carBox.max);
  const size = new Vector3().subVectors(cMax, cMin).set(Math.abs(cMax.x - cMin.x), Math.abs(cMax.y - cMin.y), Math.abs(cMax.z - cMin.z));
  const center = new Vector3().addVectors(cMin, cMax).multiplyScalar(0.5);
  const L = size.x > size.z ? 'x' : 'z'; // along the car
  const W = L === 'x' ? 'z' : 'x'; // across the car

  const boxOf = (objs) => {
    const b = new Box3();
    for (const o of objs) b.union(new Box3().setFromObject(o));
    const a = toLocal(b.min), c = toLocal(b.max);
    return { min: new Vector3(Math.min(a.x, c.x), Math.min(a.y, c.y), Math.min(a.z, c.z)), max: new Vector3(Math.max(a.x, c.x), Math.max(a.y, c.y), Math.max(a.z, c.z)) };
  };
  const mid = (b) => new Vector3().addVectors(b.min, b.max).multiplyScalar(0.5);

  // which way is the nose: the hood sits in front, the trunk behind
  // some models copy a left door to the right side under the same name: sort door pieces by where they really are
  const MIRROR = { FL: 'FR', FR: 'FL', RL: 'RR', RR: 'RL' };
  const sideOf = (o) => Math.sign(mid(boxOf([o]))[W] - center[W]) || 1;
  for (const k of ['FL', 'FR', 'RL', 'RR']) {
    const objs = groups[k];
    if (!objs || objs.length < 2) continue;
    const sides = objs.map(sideOf);
    const main = sides.filter((v) => v > 0).length >= sides.filter((v) => v < 0).length ? 1 : -1;
    const stray = objs.filter((o, i) => sides[i] !== main);
    if (!stray.length) continue;
    groups[k] = objs.filter((o, i) => sides[i] === main);
    (groups[MIRROR[k]] ||= []).push(...stray);
  }

  let front = 1;
  if (groups.hood) front = Math.sign(mid(boxOf(groups.hood))[L] - center[L]) || 1;
  else if (groups.trunk) front = -Math.sign(mid(boxOf(groups.trunk))[L] - center[L]) || 1;

  // a side-hinged tailgate (G-Class) carries the spare wheel bolted to it
  const sideTrunk = !!(opts.sideTrunk && groups.trunk);
  let lidBox = null;
  if (sideTrunk) {
    const lid = boxOf(groups.trunk);
    lidBox = lid;
    if (opts.sideTrunk === 'right') { // the spare wheel belongs to this gate: take the hinge from its widest panel, not from the wheel
      let best = 0;
      for (const top of groups.trunk) top.traverse((o) => {
        if (!o.isMesh) return;
        const b = boxOf([o]), area = (b.max[W] - b.min[W]) * (b.max.y - b.min.y);
        if (area > best) { best = area; lidBox = b; }
      });
    }
    const taken = new Set();
    for (const objs of Object.values(groups)) for (const o of objs) o.traverse((c) => taken.add(c));
    const back = front > 0 ? lid.min[L] : lid.max[L];
    const eps = size[L] * 0.01;
    root.traverse((o) => {
      if (!o.isMesh || taken.has(o)) return;
      for (let p = o.parent; p; p = p.parent) if (taken.has(p)) return;
      const b = boxOf([o]);
      const out = front > 0 ? b.min[L] < back - eps && b.max[L] < lid.max[L] : b.max[L] > back + eps && b.min[L] > lid.min[L];
      if (!out || b.min.y < lid.min.y - eps || b.max.y > lid.max.y + eps || b.min[W] < lid.min[W] - eps || b.max[W] > lid.max[W] + eps) return;
      groups.trunk.push(o);
      o.traverse((c) => taken.add(c));
    });
  }
  // which way across the car is its right-hand side
  const rightSign = (L === 'x' ? front : -front) * (opts.sideTrunk === 'right' ? -1 : 1); // 'right': a Defender's gate hinges on the right, seen from behind

  const parts = {}, lids = new Map();
  for (const [k, objs] of Object.entries(groups)) {
    const b = boxOf(objs);
    const m = mid(b);
    const hinge = new Vector3();
    const axis = new Vector3();
    let max;
    if (k === 'hood') { // hinged at the windscreen end, swings up
      hinge[L] = front > 0 ? b.min[L] : b.max[L];
      hinge.y = b.max.y; hinge[W] = m[W];
      axis[W] = 1; max = 50;
    } else if (k === 'trunk' && sideTrunk) { // hinged down its left-hand edge (seen from behind), where the model has its hinges; the handle is on the right
      // on the gate's own outer face, not out at the spare wheel
      hinge[L] = front > 0 ? lidBox.min[L] : lidBox.max[L];
      hinge.y = m.y; hinge[W] = rightSign > 0 ? lidBox.min[W] : lidBox.max[W];
      axis.y = 1; max = 94; // just past square: any further and the spare wheel would hit the corner of the car
    } else if (k === 'trunk') { // hinged along the roof end, swings up
      hinge[L] = front > 0 ? b.max[L] : b.min[L];
      hinge.y = b.max.y; hinge[W] = m[W];
      axis[W] = 1; max = 70;
    } else { // doors hinge at their front edge, on the outside (coach doors at the back edge)
      const out = Math.sign(m[W] - center[W]) || 1;
      const back = (opts.coach && k[0] === 'R') || (opts.coachFront && k[0] === 'F');
      hinge[L] = (front > 0) !== back ? b.max[L] : b.min[L];
      hinge.y = m.y; hinge[W] = out > 0 ? b.max[W] : b.min[W];
      axis.y = 1; max = 62;
    }
    // pick the turning direction that moves the part outward / upward
    const test = (sign) => {
      const q = new Quaternion().setFromAxisAngle(axis, (sign * 20 * Math.PI) / 180);
      const p = m.clone().sub(hinge).applyQuaternion(q).add(hinge);
      if (k === 'trunk' && sideTrunk) return (p[L] - m[L]) * -front;
      return k === 'hood' || k === 'trunk' ? p.y - m.y : Math.abs(p[W] - center[W]) - Math.abs(m[W] - center[W]);
    };
    const sign = test(1) >= test(-1) ? 1 : -1;

    // the hinge lives inside the car's own hierarchy, so it goes away with the car when the next one loads
    const parent = objs[0].parent || root;
    const pivot = new Object3D();
    pivot.name = `hinge-${k}`;
    parent.add(pivot);
    pivot.position.copy(parent.worldToLocal(root.localToWorld(hinge.clone())));
    const rootQ = root.getWorldQuaternion(new Quaternion());
    const parentQ = parent.getWorldQuaternion(new Quaternion());
    const localAxis = axis.clone().applyQuaternion(parentQ.invert().multiply(rootQ)).normalize();
    pivot.updateMatrixWorld(true);
    for (const o of objs) pivot.attach(o);
    // where the interaction dot sits (on the closed part) and which way it faces
    const anchor = m.clone();
    const normal = new Vector3();
    if (k === 'hood') { anchor.y = b.max.y; normal.y = 1; }
    else if (k === 'trunk') { anchor[L] = front > 0 ? b.min[L] : b.max[L]; anchor.y = lerpN(b.min.y, b.max.y, 0.62); normal[L] = -front; }
    else { const out = Math.sign(m[W] - center[W]) || 1; anchor[W] = out > 0 ? b.max[W] : b.min[W]; anchor.y = lerpN(b.min.y, b.max.y, 0.6); normal[W] = out; }
    // a lid is seen from below when it is open: some models have nothing there, and the lid looked like loose pieces
    if (k === 'hood' || k === 'trunk') for (const top of objs) top.traverse((o) => {
      const m0 = o.material;
      if (!o.isMesh || Array.isArray(m0) || m0.side !== FrontSide || m0.transparent) return;
      const m1 = lids.get(m0) || m0.clone();
      m1.side = DoubleSide; lids.set(m0, m1); o.material = m1;
    });
    const under = new Vector3(m.x, b.max.y, m.z), wide = (b.max[W] - b.min[W]) / 2;
    parts[k] = { under, wide, pivot, axis: localAxis, max: (sign * max * Math.PI) / 180, value: 0, anchor, normal };
  }

  const render = () => { root.updateMatrixWorld(true); scene.queueRender?.(); };
  const api = {
    front, L, W,
    // where each part's dot lands on the canvas (0..1) and whether it faces the camera
    screen() {
      const cam = scene.getCamera();
      cam.updateMatrixWorld();
      root.updateMatrixWorld(true);
      const eye = cam.getWorldPosition(new Vector3());
      return Object.entries(parts).map(([key, q]) => {
        const w = root.localToWorld(q.anchor.clone());
        const n = q.normal.clone().transformDirection(root.matrixWorld);
        const facing = n.dot(eye.clone().sub(w)) > 0;
        const s = w.clone().project(cam);
        return { key, x: (s.x + 1) / 2, y: (1 - s.y) / 2, visible: facing && s.z < 1 && Math.abs(s.x) < 1 && Math.abs(s.y) < 1 };
      });
    },
    // how far a part's dot is from the camera right now
    distance(key) {
      const q = parts[key];
      if (!q) return Infinity;
      root.updateMatrixWorld(true);
      return root.localToWorld(q.anchor.clone()).distanceTo(scene.getCamera().getWorldPosition(new Vector3()));
    },
    list: () => Object.entries(parts).map(([key, q]) => ({ key, anchor: q.anchor, normal: q.normal })),
    has: (k) => (k === 'doors' ? ['FL', 'FR', 'RL', 'RR'].some((d) => parts[d]) : !!parts[k]),
    get: (k) => (k === 'doors' ? Math.max(0, ...['FL', 'FR', 'RL', 'RR'].map((d) => parts[d]?.value || 0)) : parts[k]?.value || 0),
    // t: 0 closed .. 1 fully open
    set(k, t) {
      const keys = k === 'doors' ? ['FL', 'FR', 'RL', 'RR'] : [k];
      for (const key of keys) {
        const p = parts[key];
        if (!p) continue;
        p.value = t;
        p.pivot.quaternion.setFromAxisAngle(p.axis, p.max * t);
        if (key === 'hood' || key === 'trunk') opts.onLid?.(key, t, root.localToWorld(p.under.clone()), p.wide * root.getWorldScale(new Vector3()).x);
      }
      render();
    },
  };
  return api;
}

// smooth open / close
// where points given in the model's own coordinates land on the canvas (0..1), and whether they are in view
export function projectPoints(mv, pts) {
  const scene = sceneOf(mv);
  if (!scene?.target) return pts.map(() => ({ x: 0, y: 0, visible: false }));
  const cam = scene.getCamera();
  cam.updateMatrixWorld();
  scene.target.updateMatrixWorld(true);
  return pts.map((pt) => {
    const s = scene.target.localToWorld(new Vector3(pt.x, pt.y, pt.z)).project(cam);
    return { x: (s.x + 1) / 2, y: (1 - s.y) / 2, visible: s.z < 1 && s.z > -1 && Math.abs(s.x) < 0.95 && Math.abs(s.y) < 0.95 };
  });
}

export function animatePart(api, key, to, ms = 1100) {
  if (!api?.has(key)) return;
  const from = api.get(key);
  const t0 = performance.now();
  const ease = (t) => 1 - (1 - t) ** 3;
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    api.set(key, from + (to - from) * ease(t));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
