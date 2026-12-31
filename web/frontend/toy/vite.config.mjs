import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

export default defineConfig({
  root: 'toy',
  define: { __TOY_SELECTIVE_INK__: 'true' },
  base: './',
  publicDir: false,
  plugins: [react(), {
    name: 'toy-credits',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'assets/canvas-confetti-LICENSE.txt',
        source: readFileSync('node_modules/canvas-confetti/LICENSE', 'utf8') });
      this.emitFile({ type: 'asset', fileName: 'assets/name-engine-LICENSE.txt',
        source: readFileSync('node_modules/@noble/hashes/LICENSE', 'utf8') + '\n' +
          readFileSync('node_modules/mersenne-twister/src/mersenne-twister.js', 'utf8').split('var MersenneTwister =')[0] });
    },
  }],
  server: { host: '127.0.0.1', fs: { allow: ['../../..'] } },
  build: { outDir: '../dist-toy', emptyOutDir: true },
});
