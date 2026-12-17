import { defineConfig } from 'vite';
import { writeFileSync, mkdirSync } from 'node:fs';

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
  build: { rolldownOptions: { input: { main: 'index.html', legal: 'legal.html' } } },
});
