import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths: the site works under any repository name on GitHub Pages.
  base: './',
  plugins: [react()],
  build: { target: 'safari17', chunkSizeWarningLimit: 1500 },
});
