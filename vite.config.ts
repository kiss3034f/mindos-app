import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Standard multi-asset Vercel build by default (fast caching, KaTeX fonts, PWA).
// Pass SINGLEFILE=1 to produce a standalone offline single-file HTML bundle for lab PCs.
const singleFile = process.env.SINGLEFILE === '1';

export default defineConfig({
  plugins: [react(), ...(singleFile ? [viteSingleFile()] : [])],
  base: singleFile ? './' : '/',
  build: singleFile ? { assetsInlineLimit: 100000000, cssCodeSplit: false } : {},
  test: { globals: true, environment: 'node', include: ['src/**/*.test.ts'] },
});
