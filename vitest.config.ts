import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // E2E tests spawn real weasyprint processes; keep them out of the
    // default pool's file parallelism.
    fileParallelism: true,
    testTimeout: 60000,
  },
});
