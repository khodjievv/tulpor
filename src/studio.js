// What makes the cars look photographed instead of drawn:
//  1. a real photo studio around the car (big softboxes, dark gaps, a floor), mirrored in the paint and chrome
//  2. shade in every gap and corner, worked out in advance for each car by tools/shade.mjs
//  3. metal flakes in the paint, and sharper textures and edges
import { BackSide, BufferAttribute, CubeCamera, HalfFloatType, LinearSRGBColorSpace, Mesh, NoToneMapping, RGBAFormat, Scene, ShaderMaterial, SphereGeometry, Vector2, Vector4, WebGLCubeRenderTarget } from 'three';
import { inner } from './night.js';

/* ---------- 1. the studio ---------- */
const rooms = {};
export function studioLight(mv, L) { // L: the axis the car points along, 'x' or 'z'
  const scene = inner(mv, 'scene');
  if (!rooms[L]) {
    const gl = inner(mv, 'renderer').threeRenderer;
    const mat = new ShaderMaterial({
      side: BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 d;
        float band(float x, float a, float b, float s) { return smoothstep(a - s, a + s, x) * (1. - smoothstep(b - s, b + s, x)); }
        void main() {
          vec3 n = normalize(d);
          float l = ${L === 'x' ? 'n.x' : 'n.z'}, w = ${L === 'x' ? 'n.z' : 'n.x'};
          // walls: light grey, darker towards the ceiling; the floor is pale near the car and falls off
          vec3 c = mix(vec3(.24, .245, .26), vec3(.13, .133, .145), smoothstep(-.02, .75, n.y));
          if (n.y < 0.) c = mix(vec3(.16, .16, .165), vec3(.46, .46, .46), smoothstep(0., -.7, n.y));
          c *= 1. - .45 * band(n.y, -.035, .05, .03);            // dark line at the horizon: gives metal its edge
          if (n.y > .02) {
            vec2 p = vec2(l, w) / n.y * 3.;
            c += vec3(1., .985, .96) * 2.3 * band(p.x, -6., 6., .5) * band(abs(p.y), 0., .8, .1);   // the long box overhead
            c += vec3(.97, .985, 1.) * 5. * band(p.x, -6.5, 6.5, .6) * band(abs(p.y), 2.9, 3.5, .1); // one over each shoulder
          }
          if (abs(w) > .02) {
            vec2 q = vec2(l, n.y) / abs(w) * 6.;
            float s = w > 0. ? 1. : .72;                              // one side a little stronger, like a key light
            c += vec3(.98, .99, 1.) * s * (.3 + 2.1 * smoothstep(1.2, 3.2, q.y)) * band(q.x, -8., 8., 2.4) * band(q.y, 1.5, 3.5, .22);
          }
          if (abs(l) > .02) {
            vec2 r = vec2(w, n.y) / abs(l) * 6.;
            c += vec3(1.) * 1.35 * band(abs(r.x), .5, 3.1, .35) * band(r.y, 1., 2.7, .3);
          }
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const room = new Scene(), ball = new Mesh(new SphereGeometry(10, 64, 40), mat);
    room.add(ball);
    const target = new WebGLCubeRenderTarget(512, { generateMipmaps: false, type: HalfFloatType, format: RGBAFormat, colorSpace: LinearSRGBColorSpace });
    const tone = gl.toneMapping, out = gl.outputColorSpace;
    gl.toneMapping = NoToneMapping; gl.outputColorSpace = LinearSRGBColorSpace;
    new CubeCamera(0.1, 100, target).update(gl, room);
    gl.toneMapping = tone; gl.outputColorSpace = out;
    ball.geometry.dispose(); mat.dispose();
    rooms[L] = target.texture;
  }
  scene.environment = rooms[L];
  scene.environmentIntensity = 1;
  scene.queueRender();
}

/* ---------- 2. shade in the gaps ---------- */
const files = {};
export const fetchShade = (id) => (files[id] ||= fetch(`/shade/${id}.bin?v=${__SHADES__}`).then(async (r) => {
  if (!r.ok) throw new Error(r.status);
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}).catch((err) => { delete files[id]; console.warn('shade', id, err); return null; }));

// a work lamp under the hood and one in the trunk: they come up as the lid opens
const lamps = { value: [new Vector4(), new Vector4()] }, lampOn = { value: new Vector2() };
export function lidLamp(key, t, at, wide) {
  const i = key === 'hood' ? 0 : 1;
  lamps.value[i].set(at.x, at.y + wide * 0.35, at.z, wide * 2.6);
  lampOn.value.setComponent(i, Math.min(1, t * 1.6));
}
export const lampsOff = () => lampOn.value.set(0, 0);

// teach a material to read the shade, and paint to glitter
function patch(m, flakes) {
  if (m.userData.studio || !m.isMeshStandardMaterial) return;
  m.userData.studio = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uLamp = lamps; s.uniforms.uLampOn = lampOn;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade; varying vec3 vSpot;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vSpot = (modelMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vShade; varying vec3 vSpot; uniform vec4 uLamp[2]; uniform vec2 uLampOn;
        vec3 speck(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx) - .5; }`)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        ${flakes ? `{ // tiny metal flakes under the lacquer; they melt together when you step back
          vec3 cell = vSpot * ${flakes.size.toFixed(1)};
          float near = 1. - smoothstep(.35, 1.4, length(fwidth(cell)));
          if (near > 0.) normal = normalize(normal + speck(floor(cell)) * ${flakes.amount.toFixed(3)} * near);
        }` : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        {
          float open = 1. - clamp(vShade, 0., 1.);
          float ao = mix(.13, 1., pow(open, 1.25));
          reflectedLight.indirectDiffuse *= ao;
          float facing = saturate(dot(geometryNormal, geometryViewDir));
          float spec = mix(saturate(pow(facing + ao, exp2(-16. * material.roughness - 1.)) - 1. + ao), ao, .5);
          reflectedLight.indirectSpecular *= spec;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= spec;
          #endif
          #ifdef USE_SHEEN
            sheenSpecularIndirect *= ao;
          #endif
          for (int i = 0; i < 2; i++) {
            float on = i == 0 ? uLampOn.x : uLampOn.y;
            if (on <= 0.) continue;
            vec3 to = uLamp[i].xyz - vSpot; float far = length(to) / uLamp[i].w;
            if (far >= 1.) continue;
            vec3 l = normalize((viewMatrix * vec4(to, 0.)).xyz);
            on *= pow(1. - far * far, 1.5) * smoothstep(.08, .4, vShade); // the inside only, not the paint around it
            float lit = .3 + .7 * saturate(dot(geometryNormal, l));
            reflectedLight.directDiffuse += on * lit * (diffuseColor.rgb * .85 + .03);
            reflectedLight.directSpecular += on * .35 * pow(saturate(dot(geometryNormal, normalize(l + geometryViewDir))), 30.);
          }
        }`);
  };
  m.customProgramCacheKey = () => 'studio' + (flakes ? flakes.size + '/' + flakes.amount : '');
  m.needsUpdate = true;
}

// the car's meshes in the order the file lists them (model-viewer adds nameless shadow planes of its own)
function shapesOf(root) {
  const seen = new Set(), list = [];
  root.traverse((o) => {
    if (!o.isMesh || o.material?.isShaderMaterial || !o.geometry?.attributes?.position || o.userData.noHit) return;
    if (!seen.has(o.geometry)) { seen.add(o.geometry); list.push(o.geometry); }
  });
  return list;
}
export async function addShade(mv, id, geometries, alive) {
  const data = await fetchShade(id);
  if (!data || !alive()) return;
  const head = new Uint32Array(data.buffer, 0, 1)[0], counts = new Uint32Array(data.buffer, 4, head);
  // model-viewer adds a shape or two of its own: walk both lists together and skip what the file does not know
  const match = [];
  for (const g of geometries) if (match.length < head && g.attributes.position.count === counts[match.length]) match.push(g);
  if (match.length !== head) { console.warn('shade: the shapes do not match', id, match.length, head); return; }
  let at = 4 + head * 4;
  for (const [i, g] of match.entries()) {
    if (!g.attributes.shade) g.setAttribute('shade', new BufferAttribute(data.slice(at, at + counts[i]), 1, true));
    at += counts[i];
  }
  inner(mv, 'scene').queueRender();
}

/* ---------- 3. surfaces ---------- */
export function dressCar(mv, { flakes, paints = [], unit = 1 }) {
  const scene = inner(mv, 'scene'), gl = inner(mv, 'renderer').threeRenderer;
  const best = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const skin = new Set(paints.map((p) => p.m));
  scene.target.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m?.isMeshStandardMaterial) return;
    for (const v of Object.values(m)) if (v?.isTexture && v.anisotropy < best) { v.anisotropy = best; v.needsUpdate = true; }
    patch(m, flakes && skin.has(m) ? { size: flakes.size / unit, amount: flakes.amount } : null);
  });
}
export const carShapes = (mv) => shapesOf(inner(mv, 'scene').target);

// sharper edges: the car is drawn with more pixels than the screen has, as many as this machine can handle.
// Phones and small laptops start lower; a machine that still cannot keep up goes down a level by itself (see easeMotion).
const CAPS = [3.2e6, 2e6, 1.3e6, 0.8e6, 0.5e6]; // pixels drawn per frame, at most
const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
const phone = matchMedia('(pointer: coarse)').matches;
let level = weak ? 2 : phone ? 1 : 0;
let busyCpu = false; // the processor, not the graphics chip, is what holds this machine back
export const lean = () => level > 0 || busyCpu;
export function singleGlass(mv) { // two-sided glass is otherwise drawn twice
  inner(mv, 'scene').model?.traverse((o) => { if (o.isMesh && o.material.transparent) o.material.forceSinglePass = true; });
}
export function sharpen() {
  const real = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio') || Object.getOwnPropertyDescriptor(Window.prototype, 'devicePixelRatio');
  if (!real?.get || !real.configurable) return;
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get() {
    // the page is zoomed out on smaller screens, so an element's own pixels are smaller than the screen's
    const d = real.get.call(window), z = +document.documentElement.style.getPropertyValue('--z') || 1;
    const most = z * Math.sqrt(CAPS[level] / Math.max(1, innerWidth * innerHeight));
    const want = z * (d >= 2 ? d : level < 2 ? Math.min(2, d * 1.5) : d);
    return Math.min(want, Math.max(0.5, level || d < 2 ? most : want));
  } });
}

// while the car moves it is drawn a little smaller (fast), and at full sharpness again the moment it stops.
// Here too: the frame times of a moving car are measured, and a machine that stays slow gets a lower level for good.
export function easeMotion(mv) {
  const r = inner(mv, 'renderer');
  if (!r?.updateRendererScale || r.__eased) return;
  r.__eased = true;
  // on a new pixel ratio model-viewer measures the element on the screen, which is wrong while the page is zoomed
  // or the car slides in (the car ended up small, in a corner): only the canvas has to change
  const size = r.updateRendererSize.bind(r);
  r.updateRendererSize = () => { const d = window.devicePixelRatio; if (d !== r.dpr) { r.dpr = d; r.width = -1; } size(); };
  const own = r.updateRendererScale.bind(r);
  let times = [], tried = null, rest = performance.now() + 2500; // the first moments are busy with loading
  r.updateRendererScale = (delta) => {
    own(delta); if (r.scaleStep < 1) r.scaleStep = 1;
    const now = performance.now();
    if (now < rest || delta > 4000 || document.hidden) return;
    times.push(delta);
    if (times.length < (delta > 120 ? 5 : 24)) return;
    const mid = times.sort((a, b) => a - b)[times.length >> 1];
    times = [];
    if (tried && mid > tried.mid * 0.88) { // fewer pixels did not help: the processor is the slow one, so keep the sharp picture
      level = tried.from; tried = null; rest = now + 20000; busyCpu = true; singleGlass(mv);
    } else {
      tried = null;
      if (mid < 30 || level >= CAPS.length - 1) return;
      tried = { mid, from: level };
      level = Math.min(CAPS.length - 1, level + (mid > 120 ? 4 : mid > 60 ? 2 : 1));
      rest = now + 700;
    }
    inner(mv, 'scene').queueRender(); // the renderer reads the new pixel ratio on its next frame
  };
}
