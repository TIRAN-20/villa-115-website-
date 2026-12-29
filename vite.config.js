import { defineConfig } from 'vite';
// Relative base so the build works from any folder or sub-path.
export default defineConfig({
  base: './',
  build: { chunkSizeWarningLimit: 1200, rollupOptions: { input: { home: 'index.html', tour: 'tour.html' } } },
});
