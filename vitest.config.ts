import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts'],
  },
  resolve: {
    // Workspaces packages export TS entry points; let Vite resolve them.
    alias: {
      '@markec/types': new URL('./packages/types/src/index.ts', import.meta.url).pathname,
      '@markec/cad-kernel': new URL('./packages/cad-kernel/src/index.ts', import.meta.url).pathname,
      '@markec/calc-engine': new URL('./packages/calc-engine/src/index.ts', import.meta.url).pathname,
      '@markec/bom-nesting': new URL('./packages/bom-nesting/src/index.ts', import.meta.url).pathname,
      '@markec/dxf-export': new URL('./packages/dxf-export/src/index.ts', import.meta.url).pathname,
    },
  },
});
