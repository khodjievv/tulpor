import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const RX = /(door|dver|hood|bonnet|kapot|trunk|boot|tailgate|bagaj|liftgate|hatch|kryshka)/i;
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const nodes = doc.getRoot().listNodes();
  const hits = nodes.filter((n) => RX.test(n.getName()) || RX.test(n.getMesh()?.getName() || ''));
  console.log('==', f.split('/').pop(), 'nodes', nodes.length, 'parts', hits.length);
  console.log('  ', hits.slice(0, 30).map((n) => `${n.getName()}${n.getMesh() ? '' : '(grp)'}[${n.listChildren().length}]`).join(' | '));
}
