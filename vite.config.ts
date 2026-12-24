import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/renderer',
  publicDir: '../../public',
  base: './',
  build: { outDir: '../../dist/renderer', emptyOutDir: true, target: 'esnext', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
});
