import { defineConfig } from 'vitest/config';

// The game is published at the root of its own domain, https://terravia.maxgfr.fr/. A copy
// served from a folder (a fork at https://<user>.github.io/terravia/) needs that folder here,
// or its /assets/... addresses answer 404.
export default defineConfig({
  base: '/',
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0, // les sprites restent des fichiers, jamais des data-URI
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
