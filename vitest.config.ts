import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/helpers/global-setup.ts'],
    // Los tests de integración comparten una única base de datos real.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
