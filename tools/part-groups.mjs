// Prints which nodes parts.js would treat as FL/FR/RL/RR doors, hood and trunk.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const DOOR = /(?:^|[^a-z])(?:door|doorpanel|doorglass)[^a-z]{0,2}(?:[a-z]+_)?(fl|fr|rl|rr|bl|br)(?:[^a-z]|$)/i;
const DOOR0 = /(?:^|[^a-z])(fl|fr|rl|rr)_door(?:panel|glass)?(?:[^a-z]|$)/i; // side first: G-class_FL_door
const DOOR3 = /door(?:card)?(l|r)(f|r)(?![a-z])/i; // Forza style: boneDoorLF, doorCardRF
const DOOR4 = /door(fr|front|rear|re|bk|back)?_?(left|right)/i; // DoorFrLeft, DoorRearRight
const DOOR5 = /door_(front|rear)_?(left|right)(?![a-z])/i; // Forza: Animate_Door_FrontLeft
const HOOD = /(hood|bonnet|kapot)/i;
const TRUNK = /(tailgate|trunk|(?:^|[^a-z])boot(?:[^a-z]|$)|liftgate|bagaj)/i;
const keyOf = (n) => { const d = n.match(DOOR) || n.match(DOOR0); if (d) return { fl: 'FL', fr: 'FR', rl: 'RL', rr: 'RR', bl: 'RL', br: 'RR' }[d[1].toLowerCase()]; const d3 = n.match(DOOR3); if (d3) return (d3[2].toLowerCase() === 'f' ? 'F' : 'R') + d3[1].toUpperCase(); const d4 = n.match(DOOR4); if (d4 && d4[1]) return (/^(fr|front)$/i.test(d4[1]) ? 'F' : 'R') + (d4[2].toLowerCase() === 'left' ? 'L' : 'R'); if (/door_?back|doorback/i.test(n)) return 'trunk';  if (/^(trigger|target)_/i.test(n)) return null; const d7 = n.match(/^(left|right)[ _]door[ _]pivot/i); if (d7) return 'F' + (d7[1][0].toLowerCase() === 'l' ? 'L' : 'R'); const d6 = n.match(/^Door([LR])[A-Z]/); if (d6) return 'F' + d6[1]; const d5 = n.match(DOOR5); if (d5) return (d5[1].toLowerCase() === 'front' ? 'F' : 'R') + (d5[2].toLowerCase() === 'left' ? 'L' : 'R');  if (HOOD.test(n)) return 'hood'; if (TRUNK.test(n)) return 'trunk'; return null; };
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  const parent = new Map();
  for (const n of doc.getRoot().listNodes()) for (const c of n.listChildren()) parent.set(c, n);
  const g = {};
  for (const n of doc.getRoot().listNodes()) {
    const k = keyOf(n.getName()); if (!k) continue;
    let top = true; for (let p = parent.get(n); p; p = parent.get(p)) if (keyOf(p.getName()) === k) { top = false; break; }
    if (top) (g[k] ||= []).push(n.getName());
  }
  console.log('==', f.split('/').pop());
  for (const k of ['FL', 'FR', 'RL', 'RR', 'hood', 'trunk']) console.log('  ', k.padEnd(5), (g[k] || []).length, (g[k] || []).slice(0, 4).join(' ; '));
}
