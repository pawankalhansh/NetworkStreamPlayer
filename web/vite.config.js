import { defineConfig } from 'vite';

// base './' so the built site works from any folder (GitHub Pages, a sub-path, a NAS…)
export default defineConfig({
  base: './',
  // hls.js and dash.js are loaded on demand, only when a stream needs them
  build: { target: 'es2022', chunkSizeWarningLimit: 1000 },
});
