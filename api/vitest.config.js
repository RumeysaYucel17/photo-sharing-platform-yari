import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.js', 'test/integration/**/*.test.js'],
    environment: 'node',
    pool: 'forks',
    fileParallelism: false,
    testTimeout: 15000,
  },
});
