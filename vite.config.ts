/**
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { iwsdkDev } from '@iwsdk/vite-plugin-dev';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';

/**
 * Phase 21: saves the play log's rows (`?debug=log`, src/debug/playLog.js) in
 * `devlog/playlogs/<run>.f32`, with the column names in `<run>.cols`. Dev
 * server only: a built game has no such address.
 */
function playLog(): Plugin {
  return {
    name: 'play-log',
    configureServer(server) {
      server.middlewares.use('/__playlog', (req, res) => {
        const q = new URL(req.url ?? '', 'http://x').searchParams;
        const run = q.get('run') ?? '';
        if (req.method !== 'POST' || !/^\d{8}-\d{6}$/.test(run)) { res.statusCode = 400; res.end(); return; }
        const chunks: Buffer[] = [];
        let size = 0;
        req.on('data', (c: Buffer) => { size += c.length; if (size < 4_000_000) chunks.push(c); });
        req.on('end', () => {
          try {
            mkdirSync('devlog/playlogs', { recursive: true });
            const cols = q.get('cols');
            if (cols && /^[A-Za-z,]+$/.test(cols)) writeFileSync(`devlog/playlogs/${run}.cols`, cols);
            appendFileSync(`devlog/playlogs/${run}.f32`, Buffer.concat(chunks));
            res.statusCode = 204;
          } catch { res.statusCode = 500; }
          res.end();
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [iwsdkDev(), playLog()],
  server: { host: '0.0.0.0', port: 8081, open: false },
  build: {
    outDir: 'dist',
    sourcemap: process.env.NODE_ENV !== 'production',
    target: 'esnext',
    rollupOptions: { input: './index.html' },
  },
  esbuild: { target: 'esnext' },
  optimizeDeps: {
    exclude: ['@babylonjs/havok'],
    esbuildOptions: { target: 'esnext' },
  },
  publicDir: 'public',
  base: './',
});
