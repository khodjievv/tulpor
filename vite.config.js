import { defineConfig } from 'vite';
import { writeFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// a short fingerprint of every model, so browsers can keep a car for good and still notice a new version
const models = Object.fromEntries(readdirSync('public/models').map((f) => [f.replace('.glb', ''), createHash('md5').update(readFileSync(`public/models/${f}`)).digest('hex').slice(0, 8)]));

// Dev-only helper: tools/posters.html renders each car and sends a picture here,
// which we save to public/posters/<id>.webp for the collection cards.
const posterSaver = {
  name: 'poster-saver',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__poster', (req, res) => {
      const id = new URL(req.url, 'http://x').searchParams.get('id') || '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(id)) { res.statusCode = 400; return res.end('bad'); }
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        mkdirSync('public/posters', { recursive: true });
        writeFileSync(`public/posters/${id}.webp`, Buffer.concat(chunks));
        res.end('ok');
      });
    });
  },
};

export default defineConfig({
  plugins: [posterSaver],
  define: { __MODELS__: JSON.stringify(models) },
  build: { rolldownOptions: { input: { main: 'index.html', legal: 'legal.html' } } },
});
