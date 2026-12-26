import { defineConfig } from 'vite';
export default defineConfig({ root: 'dev', base: './', publicDir: false, worker: { format: 'es' }, build: { outDir: '../dist/renderer/lab', emptyOutDir: true, target: 'esnext', rollupOptions: { input: ['dev/index.html', 'dev/speed.html'] } } });
