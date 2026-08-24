import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  base: './',
  resolve: {
    alias: { '@game': fileURLToPath(new URL('./game', import.meta.url)) },
  },
  server: { host: true, port: 5173 },
  build: { target: 'es2020', outDir: 'dist', assetsInlineLimit: 8192 },
});
