// The showroom at night: the day studio light goes out, long softboxes come up over the car,
// and a dim floor appears under it so it stands on something instead of floating in black.
import {
  BackSide, CanvasTexture, CircleGeometry, CubeCamera, HalfFloatType, LinearSRGBColorSpace, Mesh, MeshBasicMaterial,
  NoToneMapping, RGBAFormat, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace, WebGLCubeRenderTarget,
} from 'three';

export function inner(mv, name) { // model-viewer keeps its three.js scene and renderer behind symbols
  for (let o = mv; o; o = Object.getPrototypeOf(o)) {
    const s = Object.getOwnPropertySymbols(o).find((x) => x.description === name);
    if (s) return mv[s];
  }
  return null;
}

const envs = {};
function nightEnv(mv, L) {
  if (envs[L]) return envs[L];
  const gl = inner(mv, 'renderer').threeRenderer;
  // the light a car sees in every direction, written as a formula (l = along the car, w = across it)
  const mat = new ShaderMaterial({
    side: BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d;
      float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
      void main() {
        vec3 n = normalize(d);
        float l = ${L === 'x' ? 'n.x' : 'n.z'}, w = ${L === 'x' ? 'n.z' : 'n.x'};
        vec3 c = mix(vec3(.030, .032, .038), vec3(.06, .063, .072), smoothstep(-.35, .25, n.y)) * (1. - .55 * smoothstep(.3, 1., n.y));
        if (n.y > .02) { // two long softboxes over the shoulders of the car
          vec2 p = vec2(l, abs(w)) / n.y * 3.;
          c += vec3(1., .98, .95) * 11. * band(p.x, -5.5, 5.5, .7) * band(p.y, 1.5, 2.5, .22);
        }
        if (abs(w) > .02) { // a big dim panel down each side: this is what shows the paint colour
          vec2 q = vec2(l, n.y) / abs(w) * 6.;
          c += vec3(.93, .96, 1.) * (.16 + .75 * smoothstep(.8, 3., q.y)) * band(q.x, -9., 9., 3.) * band(q.y, .3, 3.5, .5);
        }
        if (abs(l) > .02) { // softer panels ahead and behind, for the nose and the tail
          vec2 r = vec2(w, n.y) / abs(l) * 6.;
          c += vec3(.95, .97, 1.) * .6 * band(r.x, -3.4, 3.4, 1.2) * band(r.y, .7, 2.8, .7);
        }
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const room = new Scene();
  const ball = new Mesh(new SphereGeometry(10, 48, 32), mat);
  room.add(ball);
  const target = new WebGLCubeRenderTarget(256, { generateMipmaps: false, type: HalfFloatType, format: RGBAFormat, colorSpace: LinearSRGBColorSpace });
  const tone = gl.toneMapping, out = gl.outputColorSpace;
  gl.toneMapping = NoToneMapping; gl.outputColorSpace = LinearSRGBColorSpace;
  new CubeCamera(0.1, 100, target).update(gl, room);
  gl.toneMapping = tone; gl.outputColorSpace = out;
  ball.geometry.dispose(); mat.dispose();
  return (envs[L] = target.texture);
}

let floor = null;
function floorMesh() {
  if (floor) return floor;
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (let i = 0; i <= 12; i++) { const t = i / 12; r.addColorStop(t, `rgba(74,77,86,${(0.95 * (1 - t) ** 2.2).toFixed(3)})`); }
  g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  const map = new CanvasTexture(c); map.colorSpace = SRGBColorSpace;
  floor = new Mesh(new CircleGeometry(1, 64), new MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 }));
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -10;
  floor.userData.noHit = true;
  return floor;
}

let day = null; // the daytime light, kept to go back to
let run = 0;
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// frame: { L, size, center, bottom } of the car. lamps(k) sets how bright its lamps are, 0..1
export function nightOn(mv, frame, lamps) {
  const scene = inner(mv, 'scene');
  const me = ++run;
  const env = nightEnv(mv, frame.L);
  if (!Object.values(envs).includes(scene.environment)) day = scene.environment;
  const f = floorMesh();
  scene.target.add(f);
  f.position.copy(scene.target.worldToLocal(frame.center.clone().setY(frame.bottom - frame.size.y * 0.002)));
  f.scale.setScalar(frame.size[frame.L] * 1.05);
  const t0 = performance.now();
  const step = () => {
    if (me !== run) return;
    const t = performance.now() - t0;
    if (t < 420) scene.environmentIntensity = 1 - 0.97 * smooth(t / 420);
    else { scene.environment = env; scene.environmentIntensity = 0.03 + 0.97 * smooth((t - 420) / 800); }
    f.material.opacity = smooth((t - 420) / 800);
    lamps(smooth((t - 380) / 260));
    scene.queueRender();
    if (t < 1240) requestAnimationFrame(step);
  };
  step();
}

export function nightOff(mv, lamps, done, quick = false) {
  const scene = inner(mv, 'scene');
  const me = ++run;
  const finish = () => {
    if (day) scene.environment = day;
    scene.environmentIntensity = 1;
    floor?.removeFromParent();
    done();
    scene.queueRender();
  };
  if (quick || !day) return finish();
  const t0 = performance.now();
  const from = scene.environmentIntensity, lit = floor?.material.opacity || 0;
  const step = () => {
    if (me !== run) return;
    const t = performance.now() - t0;
    lamps(1 - smooth(t / 240));
    if (floor) floor.material.opacity = lit * (1 - smooth(t / 420));
    if (t < 420) scene.environmentIntensity = from * (1 - 0.97 * smooth(t / 420));
    else { scene.environment = day; scene.environmentIntensity = 0.03 + 0.97 * smooth((t - 420) / 700); }
    scene.queueRender();
    if (t < 1120) requestAnimationFrame(step); else finish();
  };
  step();
}
