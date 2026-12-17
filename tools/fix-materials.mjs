// Makes the car materials look real: see-through windows, clear-coated paint, chrome that shines,
// matte tyres. Usage: node tools/fix-materials.mjs in.glb out.glb [--fbx]
// --fbx: the model came through FBX2glTF, which gives every material 40% metal; we undo that.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsClearcoat } from '@gltf-transform/extensions';

const [inp, out, flag] = process.argv.slice(2);
const fromFbx = flag === '--fbx';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(inp);
const clearcoat = doc.createExtension(KHRMaterialsClearcoat);
const drop = ['KHR_materials_transmission', 'KHR_materials_volume'];

const LENS = /(l_glass|headl|fara|lens|tail|stop|red_glass|etk800_glass|lamp|light|reflector|drl|sig)/;
const WINDOW = /(window|vehglass|glass|steklo)/;
const PAINT = /(paint|carpaint|coloured_material|firenze|redmain|kuzov)/;
const CHROME = /(chrome|mirror|metal|rim|disk|disc|rotor|wheel)/;
const TYRE = /(tire|tyre|rubber)/;
const SOFT = /(interior|leather|seat|carpet|plastic|torped|int_|fabric|cloth|dash|wood|carbon|grill|grille)/;

const log = [];
for (const m of doc.getRoot().listMaterials()) {
  const n = m.getName().toLowerCase();
  const c = m.getBaseColorFactor();
  if (WINDOW.test(n) && !LENS.test(n) && !/surr|trim|frame/.test(n)) {
    for (const e of m.listExtensions()) if (drop.includes(e.extensionName)) m.setExtension(e.extensionName, null);
    m.setAlphaMode('BLEND').setDoubleSided(true)
      .setBaseColorTexture(null).setBaseColorFactor([0.02, 0.025, 0.03, 0.24])
      .setMetallicFactor(0).setRoughnessFactor(0.03).setMetallicRoughnessTexture(null);
    log.push('window ' + m.getName());
  } else if (LENS.test(n) && (WINDOW.test(n) || c[3] < 1)) {
    for (const e of m.listExtensions()) if (drop.includes(e.extensionName)) m.setExtension(e.extensionName, null);
    m.setAlphaMode('BLEND').setMetallicFactor(0).setRoughnessFactor(0.05)
      .setBaseColorFactor([c[0], c[1], c[2], Math.min(c[3], c[0] > 0.1 ? 0.75 : 0.25)]);
    log.push('lens ' + m.getName());
  } else if (PAINT.test(n)) {
    m.setMetallicFactor(0.55).setRoughnessFactor(0.22)
      .setExtension('KHR_materials_clearcoat', clearcoat.createClearcoat().setClearcoatFactor(1).setClearcoatRoughnessFactor(0.04));
    log.push('paint ' + m.getName());
  } else if (TYRE.test(n)) {
    m.setMetallicFactor(0).setRoughnessFactor(0.88);
  } else if (fromFbx && CHROME.test(n)) {
    m.setMetallicFactor(1).setRoughnessFactor(Math.min(m.getRoughnessFactor(), 0.18));
  } else if (fromFbx || SOFT.test(n)) {
    if (fromFbx) m.setMetallicFactor(0);
    if (SOFT.test(n)) m.setRoughnessFactor(Math.max(m.getRoughnessFactor(), 0.45));
  }
}
await io.write(out, doc);
console.log(out, '|', log.join(', '));
