import { tableDev } from './server/dev.js';
import { defineConfig } from 'vite';
export default defineConfig({
  plugins: [tableDev()],
  root: 'client',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true },
  server: { fs: { allow: ['..'] } }, // board images are read from reference/ (local, private use only)
});

