import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the build works at github.io/eras/ and anywhere else.
  base: './',
  plugins: [react()],
  // Three.js is most of this, and every game needs it.
  build: { chunkSizeWarningLimit: 1200 },
  test: { include: ['tests/**/*.test.ts'] },
});
