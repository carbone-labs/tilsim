import { defineConfig } from 'vite';
export default defineConfig({ root: 'dev', base: './', publicDir: false, build: { outDir: '../dist/renderer/lab', emptyOutDir: true, target: 'esnext' } });
