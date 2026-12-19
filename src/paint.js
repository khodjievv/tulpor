// The showroom takes the colour of the car: liquid paint pours out of the arrow you press,
// throws drops ahead of itself, catches the light, then settles into a softly lit studio.
// The last frame is kept as a picture, so a new pour can start on top of one that is still running.
const VERT = 'attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }';
const FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 size, from;      // pixels; where the paint comes out
uniform vec3 paint;
uniform float t, reach, seed, plain; // t 0..1; reach = distance to the far corner; plain 1 = white page, no studio light
uniform sampler2D old;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p){ float s = 0., a = .55; for (int i = 0; i < 3; i++) { s += a * noise(p); p = p * 2.03 + 17.; a *= .45; } return s; }
float join(float a, float b, float k){ float h = clamp(.5 + .5 * (a - b) / k, 0., 1.); return mix(b, a, h) + k * h * (1. - h); }

// how deep a point is inside the paint (below 0: not reached yet)
float depth(vec2 p, vec2 o, float R){
  vec2 q = p - o;
  vec2 bend = vec2(fbm(p * 1.7 + seed + t * .9), fbm(p * 1.7 - seed - t * .7)) - .5;
  float lobes = (fbm(p * 2.4 + bend * 1.6 + seed) - .5) * .62 * smoothstep(0., .35, R);
  float s = R - length(q) + lobes;
  for (int i = 0; i < 9; i++) { // drops thrown ahead of the wave, swallowed again as it catches up
    float f = float(i), h = hash(vec2(f, seed)), g = hash(vec2(seed, f + 3.));
    float a = (f + h) * .698;
    float d = reach * (.22 + .72 * g);
    float life = smoothstep(d - .42, d - .12, R);
    vec2 c = o + vec2(cos(a), sin(a)) * mix(d - .34, d, life);
    s = join(s, (.02 + .055 * h) * life - length(p - c) - (1. - smoothstep(0., .3, life)) * .6, .07);
  }
  return s;
}
float relief(vec2 p, float s, float calm){ // the surface: a fat rounded lip, ripples behind it
  float body = 1. - exp(-max(s, 0.) * 26.);
  float lip = .75 * exp(-pow((s - .075) / .06, 2.));
  float wave = sin(s * 24. - t * 9.) * exp(-s * 2.4) * .16 * step(0., s);
  return (body + lip + wave + fbm(p * 3.2 + seed + t) * .55 * body) * .05 * (1. - calm);
}
vec3 studio(vec2 uv){ // what stays: the paint colour with a soft light behind the car; the edges are the exact page colour
  vec2 q = (uv - vec2(.5, .53)) / vec2(.5, .47);
  float l = pow(clamp(1. - dot(q, q), 0., 1.), 1.5);
  float lum = dot(paint, vec3(.3, .59, .11));
  vec3 lit = mix(paint, vec3(1.), mix(.38, .45, lum)) + paint * .12;
  return mix(paint, min(lit, 1.), l * (1. - plain));
}
void main(){
  float unit = min(size.x, size.y);
  vec2 uv = gl_FragCoord.xy / size, p = gl_FragCoord.xy / unit, o = from / unit;
  vec3 rest = studio(uv), col = rest;
  if (t < 1.) {
    float go = t < .5 ? 2. * t * t : 1. - pow(-2. * t + 2., 2.) / 2.;
    float R = -.06 + go * (reach + .5);
    float calm = smoothstep(.62, 1., t);
    float px = 1.3 / unit, s = depth(p, o, R);
    vec3 under = texture2D(old, uv).rgb;
    under *= 1. - .34 * exp(-max(-s, 0.) * 17.);          // shadow the wave throws on the old colour
    float h = relief(p, s, calm);
    vec3 n = normalize(vec3(-dFdx(h) * unit * .004, -dFdy(h) * unit * .004, .0052));
    vec3 key = normalize(vec3(-.45, .75, .62));
    n = normalize(mix(vec3(0., 0., 1.), n, smoothstep(px, px * 7., s)));  // keeps the very edge smooth
    float diff = dot(n, key) - key.z;
    float shine = pow(max(dot(reflect(-key, n), vec3(0., 0., 1.)), 0.), 34.);
    float strip = smoothstep(.55, .78, n.y) * smoothstep(.98, .82, n.y);  // a long studio lamp mirrored in the lip
    float rim = pow(1. - n.z, 2.2);
    float flake = step(.988, hash(floor(gl_FragCoord.xy / 1.5))) * exp(-max(s, 0.) * 4.5);
    vec3 wet = rest * (1. + diff * .75) + (shine * .85 + strip * .45 + flake * .34) * (1. - calm)
             + mix(paint, vec3(1.), .5) * rim * .35 * (1. - calm);
    col = mix(under, wet, smoothstep(-px, px, s));
  }
  col += (hash(gl_FragCoord.xy) - .5) / 255.;               // no bands in the soft light
  gl_FragColor = vec4(col, 1.);
}`;

const POUR = 2100; // ms
const handheld = matchMedia('(max-width: 860px), (pointer: coarse)').matches;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function makePaint(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) { canvas.remove(); return { pour: () => Promise.resolve() }; } // the plain colour fade still runs
  let u, tex, raf = 0, t0 = 0, held = null, far = [];
  const now = { paint: [1, 1, 1], plain: 1, from: [0, 0], reach: 1, seed: 1, t: 1 };

  function setup() {
    gl.getExtension('OES_standard_derivatives');
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s));
      gl.attachShader(prog, s);
    }
    gl.bindAttribLocation(prog, 0, 'a'); gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [['MIN_FILTER', 'LINEAR'], ['MAG_FILTER', 'LINEAR'], ['WRAP_S', 'CLAMP_TO_EDGE'], ['WRAP_T', 'CLAMP_TO_EDGE']])
      gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl[v]);
    u = Object.fromEntries(['size', 'from', 'paint', 't', 'reach', 'seed', 'plain'].map((k) => [k, gl.getUniformLocation(prog, k)]));
  }
  function fit() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const k = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2.6e6 / (r.width * r.height))); // keep big screens light
    const q = now.t < 1 ? (handheld ? 0.5 : 0.72) : 1; // a moving wave needs fewer pixels than the still picture after it
    const w = Math.round(r.width * k * q), h = Math.round(r.height * k * q);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function draw() {
    if (gl.isContextLost()) return;
    const W = canvas.width, H = canvas.height, unit = Math.min(W, H);
    const [x, y] = [now.from[0] * W, now.from[1] * H];
    now.reach = Math.hypot(Math.max(x, W - x), Math.max(y, H - y)) / unit;
    gl.viewport(0, 0, W, H);
    gl.uniform2f(u.size, W, H); gl.uniform2f(u.from, x, y);
    gl.uniform3fv(u.paint, now.paint);
    gl.uniform1f(u.t, now.t); gl.uniform1f(u.reach, now.reach); gl.uniform1f(u.seed, now.seed); gl.uniform1f(u.plain, now.plain);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function tick(time) {
    // counted in frames that were really drawn: when the phone is busy the wave waits instead of skipping ahead
    const dt = t0 ? Math.min(time - t0, 40) : 16;
    t0 = time;
    now.t = held ?? Math.min(1, now.t + dt / (handheld ? 1700 : POUR));
    if (now.t > 0.82) { far.forEach((ok) => ok()); far = []; }
    fit(); draw();
    raf = now.t < 1 && held === null ? requestAnimationFrame(tick) : 0;
  }

  setup(); fit(); draw();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => { setup(); now.t = 1; draw(); });
  new ResizeObserver(() => { fit(); draw(); }).observe(canvas);

  return {
    // hex: the new colour, or null for the white page. source: the element the paint pours out of
    pour(hex, source) {
      draw(); // the picture as it is right now becomes the old background
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, canvas.width, canvas.height, 0);
      const c = canvas.getBoundingClientRect(), s = source?.getBoundingClientRect();
      const clamp = (v) => Math.min(1, Math.max(0, v));
      now.from = s?.width ? [clamp((s.left + s.width / 2 - c.left) / c.width), clamp(1 - (s.top + s.height / 2 - c.top) / c.height)] : [0.5, 0];
      now.paint = rgb(hex || '#ffffff'); now.plain = hex ? 0 : 1;
      now.seed = 1 + Math.random() * 40;
      now.t = 0; t0 = 0;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(tick);
      return new Promise((ok) => { far.push(ok); setTimeout(ok, 4000); }); // when the wave has nearly covered the screen
    },
    hold(t) { held = t; t0 = 0; cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }, // stop at one moment, to check it
  };
}
