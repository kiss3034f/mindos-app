import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Single-file build: dist/index.html opens directly from disk (file://) on lab PCs without a server.
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  base: './',
  build: { assetsInlineLimit: 100000000, cssCodeSplit: false },
  test: { globals: true, environment: 'node', include: ['src/**/*.test.ts'] },
});
