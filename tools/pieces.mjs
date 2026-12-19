// Forza-style cars (FBX): one mesh per material, but the doors, bonnet and boot are loose pieces inside those meshes.
// Every loose piece that lies completely inside a part's box moves into door_fl / door_fr / hood / trunk; nothing is cut.
// Also: centimetres -> metres, one mesh per material and part, the textures' hidden shading baked in, real materials.
//   node tools/pieces.mjs in.glb out.glb '{"scale":100,"door":[y0,y1,z0,z1],"hood":[x,y0,y1,z0,z1],"trunk":[...],"raw":"Paint"}'
// Boxes are in metres with the nose at +z; "door" is mirrored to both sides. "raw": meshes whose panels touch (split by shared vertices only)
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat } from '@gltf-transform/extensions';
import sharp from 'sharp';
const [, , src, dst, cfgJson] = process.argv;
const cfg = { scale: 1, doorX: 0.55, cardX: 0.66, lens: [1.4, -1.85], ...JSON.parse(cfgJson) };
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const inp = await io.read(src);
const out = new Document(); out.createBuffer();
const coat = out.createExtension(KHRMaterialsClearcoat);
const scene = out.createScene('car');
const short = (s) => s.replace(/^b:(Body_lodA)?(Kit1_)?/i, '').replace(/^red_glass$/, 'RED_GLASS').replace(/Ferrari_[A-Za-z0-9]+_20\d\d_?/, '').replace(/_Material$/, '').replace(/[^A-Za-z0-9_]/g, '_');

/* materials */
const texOf = new Map();
async function bake(t, mode) { // alpha holds ambient shading, not transparency
  const key = t.getName() + mode; if (texOf.has(key)) return texOf.get(key);
  const { data, info } = await sharp(Buffer.from(t.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const n = info.width * info.height, rgb = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) {
    const a = mode === 'ao' ? 0.35 + 0.65 * (data[i * 4 + 3] / 255) : 1;
    if (mode === 'mr') { // wheels, tyres and discs share one sheet: dark = rubber, lighter = metal
      const l = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]), metal = l > 60;
      rgb[i * 3] = 0; rgb[i * 3 + 1] = metal ? 78 : 190; rgb[i * 3 + 2] = metal ? 225 : 0;
    } else for (let c = 0; c < 3; c++) rgb[i * 3 + c] = data[i * 4 + c] * a;
  }
  const img = await sharp(rgb, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
  const o = out.createTexture(short(t.getName().replace(/\.png$/, '')) + mode).setImage(img).setMimeType('image/png');
  texOf.set(key, o); return o;
}
const mats = new Map();
async function material(m) {
  if (mats.has(m)) return mats.get(m);
  if (cfg.mats) return own(m);
  const n = short(m.getName()), c = m.getBaseColorFactor(), map = m.getBaseColorTexture();
  const o = out.createMaterial(n).setDoubleSided(true).setMetallicFactor(0).setRoughnessFactor(0.6).setBaseColorFactor([c[0], c[1], c[2], 1]);
  if (map) { o.setBaseColorTexture(await bake(map, /AOSO/.test(map.getName()) ? 'ao' : '')); o.setBaseColorFactor([1, 1, 1, 1]); }
  if (m.getNormalTexture()) o.setNormalTexture(await bake(m.getNormalTexture(), 'n'));
  if (/^Paint/.test(n)) {
    const p = cfg.paint || c; const light = Math.min(p[0], p[1], p[2]) > 0.6;
    o.setBaseColorFactor([p[0], p[1], p[2], 1]).setMetallicFactor(light ? 0.3 : 0.97).setRoughnessFactor(0.36)
      .setExtension('KHR_materials_clearcoat', coat.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0));
  } else if (/^Window/.test(n)) o.setBaseColorFactor([0.02, 0.025, 0.03, 0.3]).setRoughnessFactor(0.03).setAlphaMode('BLEND').setBaseColorTexture(null);
  else if (/RED_GLASS/.test(n)) o.setBaseColorFactor([0.42, 0.004, 0.006, 0.62]).setRoughnessFactor(0.05).setAlphaMode('BLEND');
  else if (/CHROME/.test(n)) o.setBaseColorFactor([0.3, 0.3, 0.31, 1]).setMetallicFactor(1).setRoughnessFactor(0.22);
  else if (/Wheel|^wheel$|Combined1_Src4SG5/.test(n) && map) o.setMetallicRoughnessTexture(await bake(map, 'mr')).setMetallicFactor(1).setRoughnessFactor(1);
  else if (/Light/.test(n)) o.setRoughnessFactor(0.22).setMetallicFactor(0.25);
  else if (/Carbon/.test(n)) o.setRoughnessFactor(0.3).setMetallicFactor(0.2);
  else if (/Call?iper/i.test(n)) { o.setRoughnessFactor(0.3); if (!map) o.setBaseColorFactor(cfg.calliper || [0.5, 0.01, 0.01, 1]); }
  else if (/Coloured|Grille/.test(n)) o.setRoughnessFactor(0.45);
  else if (/Badge/.test(n)) o.setRoughnessFactor(0.3).setMetallicFactor(0.3);
  else if (/Interior|SeatBelt/.test(n)) { o.setRoughnessFactor(0.7); if (/ColourZone/.test(n) && cfg.leather) o.setBaseColorFactor([...cfg.leather, 1]); }
  mats.set(m, o); return o;
}
// "mats": {"name regex": [r,g,b,a,metal,rough,coat]} replaces a material's look (r = null keeps its colour); others stay as they came
async function own(m) {
  const n = m.getName().replace(/Material #/, 'm').replace(/ \| tinted/, '').trim(), c = m.getBaseColorFactor();
  const tint = cfg.tint?.[short(n)];
  const hit = Object.entries(cfg.mats).find(([k]) => new RegExp('^(' + k + ')$', 'i').test(n));
  const o = out.createMaterial(short(n)).setDoubleSided(true).setAlphaMode(m.getAlphaMode()).setAlphaCutoff(m.getAlphaCutoff()).setBaseColorFactor(c).setMetallicFactor(m.getMetallicFactor()).setRoughnessFactor(m.getRoughnessFactor());
  const copy = (t) => t && (texOf.get(t) || (texOf.set(t, out.createTexture(short(t.getName() || 'tex')).setImage(t.getImage()).setMimeType(t.getMimeType())), texOf.get(t)));
  o.setBaseColorTexture(copy(m.getBaseColorTexture())).setNormalTexture(copy(m.getNormalTexture())).setMetallicRoughnessTexture(copy(m.getMetallicRoughnessTexture()));
  if (hit) {
    const [r, g, b, a, metal, rough, cl] = hit[1];
    if (r !== null) o.setBaseColorFactor([r, g, b, a]).setBaseColorTexture(null).setAlphaMode(a < 1 ? 'BLEND' : 'OPAQUE');
    o.setMetallicFactor(metal).setRoughnessFactor(rough).setMetallicRoughnessTexture(null);
    if (cl) o.setExtension('KHR_materials_clearcoat', coat.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0));
  }
  if (cfg.opaque && (cfg.opaque === true || new RegExp(cfg.opaque).test(n)) && !(hit && hit[1][0] !== null)) o.setAlphaMode('OPAQUE').setBaseColorFactor([...o.getBaseColorFactor().slice(0, 3), 1]);
  for (const [k, f] of Object.entries(cfg.tex || {})) if (new RegExp('^(' + k + ')$', 'i').test(n)) { // a picture from another file
    if (!texOf.has(f)) texOf.set(f, out.createTexture(f.replace(/.*\//, '')).setImage(await sharp(f).resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).removeAlpha().png().toBuffer()).setMimeType('image/png'));
    o.setBaseColorTexture(texOf.get(f)).setBaseColorFactor([1, 1, 1, 1]);
  }
  if (tint) o.setBaseColorFactor([...tint, 1]);
  mats.set(m, o); return o;
}
let lensMat = null, hideMat = null;
const lens = () => (lensMat ||= out.createMaterial('clearcover').setDoubleSided(true).setAlphaMode('BLEND').setBaseColorFactor([0.5, 0.52, 0.55, 0.08]).setMetallicFactor(0).setRoughnessFactor(0.02));

/* pieces */
const within = (b, x0, x1, y0, y1, z0, z1) => b.lo[0] >= x0 && b.hi[0] <= x1 && b.lo[1] >= y0 && b.hi[1] <= y1 && b.lo[2] >= z0 && b.hi[2] <= z1;
const tally = {};
// "panel": [x, z0, z1, top]: the size of the front door's own panel. Hinges, locks and seals that stick out of it stay on the body
function loose(b, name, mesh) {
  if (!cfg.panel || !name.startsWith('door_f')) return false;
  const [x, z0, z1, top] = cfg.panel, far = Math.max(b.hi[0], -b.lo[0]);
  if (far > 1 || /^(Window|Interior)/.test(mesh) || (b.hi[1] - b.lo[1] > 0.25 && b.hi[2] - b.lo[2] > 0.4)) return false; // the mirror, the glass, the lining, the skin
  if (b.lo[2] < z0 - 0.015 || b.hi[2] > z1 + 0.015) return true;
  if (/^Coloured/.test(mesh) && far < x) return true;
  return !!top && b.lo[1] > top - 0.05 && b.t < 360 && far < 0.84 && !/^Window/.test(mesh);
}
function partOf(b, mesh, mat) {
  for (const [k, rx] of Object.entries(cfg.whole || {})) if (new RegExp(rx).test(mesh)) return k;
  if (cfg.spare && !/^light|VPLEP0447|VPLWY|^Ant|^Camera/.test(mesh) && b.hi[2] < cfg.spare && b.lo[1] > 0.38 && Math.max(-b.lo[0], b.hi[0]) < 0.5) return 'trunk'; // the spare wheel rides on the tailgate
  if (cfg.fixed && new RegExp(cfg.fixed).test(mesh + ' ' + mat)) return 'body';
  if (/wheel|calliper|polySurface/i.test(mesh + mat)) return 'body';
  if (cfg.wheel && [b.lo, b.hi].every((p) => [b.lo, b.hi].every((q) => Math.hypot(p[2] - cfg.wheel[0], q[1] - cfg.wheel[1]) < cfg.wheel[2]))) return 'body'; // bits of the rear wheel
  const inside = /^Interior|^SeatBelt|^Engine|ManufacturerPlate/.test(mesh);
  for (const [s, name, box] of [[1, 'door_fl', cfg.door], [-1, 'door_fr', cfg.door], [1, 'door_rl', cfg.rdoor], [-1, 'door_rr', cfg.rdoor]]) {
    if (!box) continue;
    if ( /^SeatBelt|^Light|^Engine|ManufacturerPlate/.test(mesh)) break;
    const [y0, y1, z0, z1] = box, x0 = s > 0 ? cfg.doorX : -1.3, x1 = s > 0 ? 1.3 : -cfg.doorX;
    if (within(b, x0, x1, y0, y1, z0, z1) && (!inside || Math.abs(b.lo[0] + b.hi[0]) / 2 >= cfg.cardX) && !(cfg.sill && b.hi[1] < cfg.sill) && !loose(b, name, mesh)) return name;
  }
  // "lining": the frame and mat under the hood, known by mesh and number of triangles; left behind they would cover the engine
  if (b.lo[2] > 0.8 && b.lo[1] > cfg.hood?.[1] - 0.1 && Math.abs(b.lo[0] + b.hi[0]) < 0.4 && Object.entries(cfg.lining || {}).some(([k, sizes]) => new RegExp(k).test(mesh) && sizes.includes(b.t / 3))) return 'hood';
  for (const name of ['hood', 'trunk']) {
    if (!cfg[name]) continue;
    if (cfg.stay && new RegExp(cfg.stay).test(mesh)) continue; // lies over the opening but does not belong to the lid
    if (name === 'trunk' && cfg.stayX && /^Paint/.test(mesh) && Math.max(b.lo[0], -b.hi[0]) > cfg.stayX) continue;
    const [x, y0, y1, z0, z1] = cfg[name];
    const ok = cfg[name + 'Mesh'] ? new RegExp(cfg[name + 'Mesh']).test(mesh + ' ' + mat) : name === 'hood' ? /^(body:)?Paint|^body|^Badge/.test(mesh) : !inside;
    const w = /^Paint/.test(mesh) ? x : cfg[name + 'X'] || x; // lamps beside the lid stay on the body
    if (ok && within(b, -w, w, y0, y1, z0, z1)) return name;
  }
  return 'body';
}
const buckets = new Map(); // part|mesh|material -> { pos, nor, uv }
for (const node of inp.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const M = node.getWorldMatrix().map((v, i) => (i % 4 === 3 ? v : v * (i < 15 ? cfg.scale : 1)));
  if (cfg.nose) { // turn the car so its nose points to +z ("nose": the way it points now, [x, z])
    const l = Math.hypot(...cfg.nose), c = cfg.nose[1] / l, sn = cfg.nose[0] / l;
    for (let k = 0; k < 16; k += 4) { const x = M[k], z = M[k + 2]; M[k] = c * x - sn * z; M[k + 2] = sn * x + c * z; }
  }
  if (cfg.move) for (let a = 0; a < 3; a++) M[12 + a] += cfg.move[a];
  const det = M[0] * (M[5] * M[10] - M[9] * M[6]) - M[4] * (M[1] * M[10] - M[9] * M[2]) + M[8] * (M[1] * M[6] - M[5] * M[2]);
  let mname = node.getName().replace(/^body:/, '').replace(/^b:(Body_lodA)?(Kit1_)?/i, ''); if (/^polySurface/.test(mname)) mname = 'polySurface'; if (new RegExp(cfg.skip || 'ManufacturerPlate').test(mname)) continue;
  const was = mname;
  for (const [k, v] of Object.entries(cfg.rename || {})) if (new RegExp('^(' + k + ')$').test(was)) mname = v;
  for (const prim of mesh.listPrimitives()) {
    const P = prim.getAttribute('POSITION'), N = prim.getAttribute('NORMAL'), T = prim.getAttribute('TEXCOORD_0');
    const n = P.getCount(), I = prim.getIndices()?.getArray() || Uint32Array.from({ length: n }, (_, i) => i);
    const W = new Float64Array(n * 3), v = [0, 0, 0], key = new Map(), weld = new Int32Array(n);
    const raw = cfg.raw && new RegExp(cfg.raw).test(mname + ' ' + (prim.getMaterial()?.getName() || ''));
    for (let i = 0; i < n; i++) {
      P.getElement(i, v);
      for (let r = 0; r < 3; r++) W[i * 3 + r] = M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r];
      if (raw && cfg.key !== 'uv') { weld[i] = i; continue; }
      const k = v.map((x) => x.toPrecision(5)).join() + (raw && T ? T.getElement(i, []).map((x) => x.toFixed(4)).join() : ''); if (!key.has(k)) key.set(k, i); weld[i] = key.get(k);
    }
    const par = Int32Array.from({ length: n }, (_, i) => i);
    const find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
    for (let i = 0; i < I.length; i += 3) { const a = find(weld[I[i]]); par[find(weld[I[i + 1]])] = a; par[find(weld[I[i + 2]])] = a; }
    const box = new Map();
    for (let i = 0; i < I.length; i++) { const r = find(weld[I[i]]); let b = box.get(r); if (!b) box.set(r, b = { t: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); b.t++; for (let a = 0; a < 3; a++) { const q = W[I[i] * 3 + a]; if (q < b.lo[a]) b.lo[a] = q; if (q > b.hi[a]) b.hi[a] = q; } }
    const mat = prim.getMaterial(), tt = mat.getBaseColorTextureInfo()?.getExtension('KHR_texture_transform') || mat.getNormalTextureInfo()?.getExtension('KHR_texture_transform'), [tox, toy] = tt?.getOffset() || [0, 0], [tsx, tsy] = tt?.getScale() || [1, 1], mn = short(mat.getName());
    for (const b of box.values()) {
      b.part = partOf(b, mname, mn);
      b.lens = !cfg.mats && /^Window/.test(mn) && (b.lo[2] > cfg.lens[0] || b.hi[2] < cfg.lens[1]) && Math.max(Math.abs(b.lo[0]), Math.abs(b.hi[0])) > 0.46;
      if (b.part !== 'body') { const q = (tally[b.part] ||= {}); q[mname] = (q[mname] || 0) + b.t / 3; }
      if (process.env.PART && b.part === process.env.PART) console.log('  +', mname, mn, b.t / 3, b.lo.map((x) => x.toFixed(2)).join(), '->', b.hi.map((x) => x.toFixed(2)).join());
      if (process.env.LIST && b.part === 'body' && b.t > +process.env.LIST * 3) console.log(mname, mn, b.t / 3, b.lo.map((x) => x.toFixed(2)).join(), '->', b.hi.map((x) => x.toFixed(2)).join());
    }
    const outMat = await material(mat);
    // "seats": {"box":[x,y0,y1,z0,z1],"mat":"regex","look":[r,g,b,metal,rough],"fl":...}: pieces in that box become leather
    const hide = cfg.seats && new RegExp(cfg.seats.mat).test(mn) ? (hideMat ||= out.createMaterial('Leather').setDoubleSided(true).setBaseColorFactor([...cfg.seats.look.slice(0, 3), 1]).setMetallicFactor(cfg.seats.look[3]).setRoughnessFactor(cfg.seats.look[4])) : null;
    if (hide) { const [x, y0, y1, z0, z1] = cfg.seats.box; for (const b of box.values()) b.hide = within(b, -x, x, y0, y1, z0, z1) && !(cfg.seats.not && new RegExp(cfg.seats.not).test(mname)); }
    for (let i = 0; i < I.length; i += 3) {
      const b = box.get(find(weld[I[i]]));
      const m = b.lens ? lens() : b.hide ? hide : outMat;
      let card = cfg.card && b.part === 'body' && new RegExp(cfg.card[0]).test(mname);
      if (cfg.wall && new RegExp(cfg.wall.mat).test(mn) && b.part === 'body') { // the door lining is one with the cabin tub: what stands in the doorway goes with the doors
        const { x, y, z } = cfg.wall; card = [0, 1, 2].every((k) => { const q = I[i + k] * 3; return Math.abs(W[q]) > x && W[q] * W[I[i] * 3] > 0 && W[q + 1] > y[0] && W[q + 1] < y[1] && W[q + 2] > z[0] && W[q + 2] < z[1]; });
      } // one inner panel along both doors: parted at the middle post
      if (card) {
        const s = W[I[i] * 3] > 0 ? 'l' : 'r', mid = cfg.wall ? cfg.wall.mid : cfg.card[1];
        for (const [part, sign] of [['door_f' + s, 1], ['door_r' + s, -1]]) {
          const pts = [0, 1, 2].map((k) => { const q = I[i + k]; N.getElement(q, v); const w = [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2]), l = Math.hypot(...w) || 1; return [W[q * 3], W[q * 3 + 1], W[q * 3 + 2], ...w.map((x) => x / l)]; });
          if (det < 0) pts.reverse();
          const D = pts.map((p) => (p[2] - mid) * sign), poly = [];
          for (let k = 0; k < 3; k++) { const j = (k + 1) % 3; if (D[k] >= 0) poly.push(pts[k]); if (D[k] >= 0 !== D[j] >= 0) { const t = D[k] / (D[k] - D[j]); poly.push(pts[k].map((x, e) => x + (pts[j][e] - x) * t)); } }
          if (poly.length < 3) continue;
          const id = part + '|card|' + m.getName(); let o = buckets.get(id); if (!o) buckets.set(id, o = { part, name: 'card', m, pos: [], nor: [], uv: [], idx: [], seen: new Map() });
          const at = o.pos.length / 3; for (const p of poly) { o.pos.push(p[0], p[1], p[2]); o.nor.push(p[3], p[4], p[5]); o.uv.push(0, 0); }
          for (let k = 1; k < poly.length - 1; k++) o.idx.push(at, at + k, at + k + 1);
        }
        continue;
      }
      const label = mname === 'polySurface' || cfg.merge ? mn : mname.replace(/_Geo.*$/, '_Geo');
      const id = b.part + '|' + (b.lens ? 'cover' : label) + '|' + m.getName();
      let o = buckets.get(id); if (!o) buckets.set(id, o = { part: b.part, name: b.lens ? 'cover' : label, m, pos: [], nor: [], uv: [], idx: [], seen: new Map() });
      const tri = det < 0 ? [I[i], I[i + 2], I[i + 1]] : [I[i], I[i + 1], I[i + 2]];
      for (const q of tri) {
        const sk = node.getName() + '/' + q; let at = o.seen.get(sk);
        if (at === undefined) {
          at = o.pos.length / 3; o.seen.set(sk, at);
          o.pos.push(W[q * 3], W[q * 3 + 1], W[q * 3 + 2]);
          N ? N.getElement(q, v) : v.splice(0, 3, 0, 1, 0);
          const w = [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2]), l = (Math.hypot(...w) || 1);
          o.nor.push(w[0] / l, w[1] / l, w[2] / l);
          if (T) { const t = T.getElement(q, []); o.uv.push(t[0] * tsx + tox, t[1] * tsy + toy); } else o.uv.push(0, 0);
        }
        o.idx.push(at);
      }
    }
  }
}
const groups = {};
for (const o of buckets.values()) {
  const g = (groups[o.part] ||= (() => { const x = out.createNode(o.part); scene.addChild(x); return x; })());
  const buf = out.getRoot().listBuffers()[0];
  const acc = (type, arr) => out.createAccessor().setType(type).setArray(arr).setBuffer(buf);
  const prim = out.createPrimitive().setMaterial(o.m).setIndices(acc('SCALAR', new Uint32Array(o.idx))).setAttribute('POSITION', acc('VEC3', new Float32Array(o.pos))).setAttribute('NORMAL', acc('VEC3', new Float32Array(o.nor))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(o.uv)));
  const name = `${o.name}_${o.part === 'body' ? 'b' : o.part === 'hood' || o.part === 'trunk' ? o.part : o.part.slice(5)}${o.m.getName() === 'RED_GLASS' ? '_red' : ''}`;
  g.addChild(out.createNode(name).setMesh(out.createMesh(name).addPrimitive(prim)));
}
await io.write(dst, out);
console.log(dst, JSON.stringify(tally));
