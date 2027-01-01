import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Vendor code in its own long-cacheable chunks, each under the 500 kB warning (ISS-069)
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return undefined;
          if (id.includes('/three/build/three.core')) return 'three-core';
          if (id.includes('/node_modules/three/')) return 'three';
          if (id.includes('/node_modules/uplot/')) return 'uplot';
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          return 'vendor';
        },
      },
    },
  },
  worker: {
    format: 'es',
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.{ts,tsx}'],
    // Full-bike runs take up to 5 s on a CI runner, which is Vitest's default limit
    testTimeout: 20_000,
  },
});
