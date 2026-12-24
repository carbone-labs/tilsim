import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    outDir: 'dist/main', emptyOutDir: true, target: 'node22', minify: false,
    lib: { entry: { main: 'src/main/main.ts', preload: 'src/main/preload.ts' }, formats: ['cjs'], fileName: (_f, name) => `${name}.cjs` },
    rollupOptions: { external: ['electron', /^node:/] },
  },
});
