import { defineConfig } from 'vite';
export default defineConfig({
  root: 'ui',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true },
  server: { fs: { allow: ['..'] } }, // board images are read from reference/ (local, private use only)
});
