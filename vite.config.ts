/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, basename } from 'node:path';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Dev server only: serves ./data at /__testdata/ for the "Load test job" button.
// It is never part of the built site.
function testDataPlugin(): Plugin {
  const dataDir = resolve(import.meta.dirname, 'data');
  return {
    name: 'oakmont-test-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__testdata/', (req, res) => {
        const name = decodeURIComponent((req.url ?? '/').split('?')[0].replace(/^\//, ''));
        if (!existsSync(dataDir)) {
          res.statusCode = 404;
          res.end('No ./data folder');
          return;
        }
        if (name === '' || name === 'index.json') {
          const files = readdirSync(dataDir).filter((f) => /\.(json|pdf)$/i.test(f));
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(files));
          return;
        }
        const file = resolve(dataDir, basename(name));
        if (!existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }
        res.setHeader('Content-Type', file.endsWith('.pdf') ? 'application/pdf' : 'application/json');
        createReadStream(file).pipe(res);
      });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the site from a sub-path. "./" works for any sub-path.
  base: process.env.VITE_BASE_PATH || './',
  plugins: [react(), testDataPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    sourcemap: false,
    chunkSizeWarningLimit: 2500,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
