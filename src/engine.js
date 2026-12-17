// "Start engine": a synthesised starter and idle (no audio files) and every head, tail and
// running light of the car glowing. Lights are found by their mesh names; front ones glow
// white, rear ones red, depending on which end of the car they sit at.
import { Box3, Color, Vector3 } from 'three';

const LIGHT = /head ?light|headlamp|tail ?light|taillamp|rear ?light|brake ?light|stop ?light|runninglight|running_light|drl|reverselight|lightemissive|light_geo|lights?_|_lights?|lamp|signal|indicator|highbeam|lowbeam|blinker|glass[LRC]?(?:HL|TL)_/i; // glassLTL_ = a game rip's tail-lamp lens
// housings, frames and trim inside a lamp assembly stay as they are; only the emitters and lenses light up
const TRIM = /black|plastic(?!ridges)|frame|chrome|housing|screw|paint|rubber|carbon|metal|body_|bumper|bamper|_mount|bracket/i;
const NOT = /interior|int_|cabin|dash|roof ?light|dome|reading|switch|button|lightbar_int|plate|license|licence|shadow/i;

const sceneOf = (mv) => {
  const sym = Object.getOwnPropertySymbols(mv).find((s) => s.description === 'scene');
  return sym ? mv[sym] : null;
};

let lit = []; // [mesh, original material]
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
    const c = new Box3().setFromObject(m).getCenter(new Vector3());
    const along = ((c[L] - center[L]) / half) * front; // +1 = nose, -1 = tail
    if (Math.abs(along) < 0.55) continue; // lamps sit at the ends, not the middle of the car
    const rear = along < 0;
    const old = m.material;
    const mat = old.clone();
    const glass = mat.transparent || mat.opacity < 1 || /glass|lens/i.test(m.name + mat.name);
    mat.emissive = new Color(rear ? 0xff1a0a : 0xfff4e6);
    mat.emissiveIntensity = rear ? (glass ? 3 : 4.5) : (glass ? 2.2 : 3.2);
    if (mat.emissiveMap === undefined) mat.emissiveMap = null;
    if (glass) { mat.opacity = Math.max(mat.opacity, 0.55); }
    if (rear) { mat.color = new Color(0x8a0505); mat.map = null; if (glass) { mat.opacity = 0.9; mat.transmission = 0; } mat.emissive = new Color(0xe00000); mat.emissiveIntensity = glass ? 1.3 : 1.8; } // brighter washes out to pink under the tone mapping // tail lamps read red even where the lens texture is pale
    m.material = mat;
    lit.push([m, old]);
  }
  scene.queueRender?.();
  return lit.length;
}

export function lightsOff(mv) {
  for (const [m, old] of lit) { m.material.dispose?.(); m.material = old; }
  lit = [];
  sceneOf(mv)?.queueRender?.();
}

// ---------- sound ----------
let ctx = null, idle = null;

function noiseBuffer(ac, seconds) {
  const b = ac.createBuffer(1, ac.sampleRate * seconds, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// cylinders: 6 / 8 / 12 change the firing frequency; a bigger engine sounds deeper
export function engineStart({ cylinders = 8, volume = 0.6 } = {}) {
  engineStop(true);
  ctx ||= new (window.AudioContext || window.webkitAudioContext)();
  const ac = ctx;
  ac.resume?.();
  const t = ac.currentTime;
  const out = ac.createGain();
  out.gain.value = 0;
  out.connect(ac.destination);

  // starter motor: a fast whirring for a moment
  const starter = ac.createOscillator();
  starter.type = 'sawtooth';
  starter.frequency.setValueAtTime(140, t);
  starter.frequency.linearRampToValueAtTime(220, t + 0.7);
  const sg = ac.createGain();
  sg.gain.setValueAtTime(0, t);
  sg.gain.linearRampToValueAtTime(0.08 * volume, t + 0.05);
  sg.gain.setValueAtTime(0.08 * volume, t + 0.6);
  sg.gain.linearRampToValueAtTime(0, t + 0.8);
  const sf = ac.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 900; sf.Q.value = 1.2;
  starter.connect(sf).connect(sg).connect(ac.destination);
  starter.start(t); starter.stop(t + 0.85);

  // the engine: firing pulses (a low sawtooth and a square an octave up) through a low-pass,
  // with a rev flare when it catches, settling to idle
  const fire = (rpm) => (rpm / 60) * (cylinders / 2);
  const idleRpm = cylinders >= 12 ? 650 : cylinders >= 8 ? 720 : 800;
  const osc1 = ac.createOscillator(); osc1.type = 'sawtooth';
  const osc2 = ac.createOscillator(); osc2.type = 'square';
  const sub = ac.createOscillator(); sub.type = 'sine';
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6;
  const g1 = ac.createGain(); g1.gain.value = 0.5;
  const g2 = ac.createGain(); g2.gain.value = 0.18;
  const g3 = ac.createGain(); g3.gain.value = 0.6;
  // a little unevenness so it rumbles instead of humming
  const wob = ac.createOscillator(); wob.frequency.value = 7.5;
  const wobG = ac.createGain(); wobG.gain.value = 1.6;
  wob.connect(wobG); wobG.connect(osc1.frequency); wobG.connect(osc2.frequency);
  const nz = ac.createBufferSource(); nz.buffer = noiseBuffer(ac, 2); nz.loop = true;
  const nf = ac.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 380;
  const ng = ac.createGain(); ng.gain.value = 0.16;
  nz.connect(nf).connect(ng).connect(out);
  osc1.connect(g1).connect(f); osc2.connect(g2).connect(f); sub.connect(g3).connect(out);
  f.connect(out);

  const at = t + 0.7; // catches
  const setRpm = (rpm, when, ramp) => {
    for (const [o, k] of [[osc1, 1], [osc2, 2], [sub, 0.5]]) {
      o.frequency.cancelScheduledValues(when);
      ramp ? o.frequency.exponentialRampToValueAtTime(fire(rpm) * k, when) : o.frequency.setValueAtTime(fire(rpm) * k, when);
    }
    f.frequency[ramp ? 'exponentialRampToValueAtTime' : 'setValueAtTime'](180 + rpm * 0.32, when);
  };
  setRpm(300, t, false);
  setRpm(2600, at + 0.35, true); // the blip
  setRpm(idleRpm, at + 1.6, true);
  out.gain.setValueAtTime(0, at - 0.05);
  out.gain.linearRampToValueAtTime(0.55 * volume, at + 0.2);
  out.gain.linearRampToValueAtTime(0.3 * volume, at + 1.8);
  for (const o of [osc1, osc2, sub, wob, nz]) o.start(t);
  idle = { out, nodes: [osc1, osc2, sub, wob, nz] };
}

export function engineStop(quick = false) {
  if (!idle || !ctx) return;
  const { out, nodes } = idle;
  idle = null;
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.linearRampToValueAtTime(0, t + (quick ? 0.08 : 0.9));
  for (const n of nodes) { try { n.stop(t + (quick ? 0.1 : 1)); } catch {} }
}
