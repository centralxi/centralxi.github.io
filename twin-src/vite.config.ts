import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages: https://centralxi.github.io/twin/
export default defineConfig({
  base: '/twin/',
  plugins: [react()],
  build: { outDir: '../twin', emptyOutDir: true, chunkSizeWarningLimit: 1500 },
});
