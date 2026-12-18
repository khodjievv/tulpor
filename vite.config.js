import { defineConfig } from 'vite';
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// a short fingerprint of every model, so browsers can keep a car for good and still notice a new version
const models = Object.fromEntries(readdirSync('public/models').map((f) => [f.replace('.glb', ''), createHash('md5').update(readFileSync(`public/models/${f}`)).digest('hex').slice(0, 8)]));
const shades = createHash('md5').update(Buffer.concat(readdirSync('public/shade').map((f) => readFileSync('public/shade/' + f)))).digest('hex').slice(0, 8);

// Dev-only helper: tools/posters.html renders each car and sends a picture here,
// which we save to public/posters/<id>.webp for the collection cards.
const posterSaver = {
  name: 'poster-saver',
  apply: 'serve',
  configureServer(server) {
    // tools/points.html sends where each car's six numbered points go
    server.middlewares.use('/__details', (req, res) => {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => { const d = JSON.parse(Buffer.concat(chunks)); writeFileSync('src/details.json', '{\n' + Object.entries(d).map(([k, q]) => `  "${k}": ${JSON.stringify(q)}`).join(',\n') + '\n}\n'); res.end('ok'); });
    });
    server.middlewares.use('/__poster', (req, res) => {
      const q = new URL(req.url, 'http://x').searchParams, id = q.get('id') || '', dir = { cards: 'public/cards', check: 'models-src/check' }[q.get('dir')] || 'public/posters'; // check: pictures only for looking at
      if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(id)) { res.statusCode = 400; return res.end('bad'); }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        mkdirSync(dir, { recursive: true });
        writeFileSync(`${dir}/${id}.webp`, Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({
  plugins: [posterSaver],
  define: { __MODELS__: JSON.stringify(models), __SHADES__: JSON.stringify(shades) },
  build: { rolldownOptions: { input: { main: 'index.html', legal: 'legal.html' } } },
});
