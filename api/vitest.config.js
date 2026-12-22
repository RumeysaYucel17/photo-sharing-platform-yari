import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/unit/**/*.test.js', 'test/integration/**/*.test.js'],
    environment: 'node',
    pool: 'forks',
    fileParallelism: false,
    testTimeout: 15000,
    // Beyaz kutu kapsamı: saf iş kuralları (veritabanı/ağ gerektirmeyen katman) için eşik
    coverage: {
      provider: 'v8',
      include: [
        'src/domain/**',
        'src/lib/pricing.js',
        'src/lib/util.js',
        'src/lib/mask.js',
        'src/lib/jobOptions.js',
        'src/lib/maintenance.js',
        'src/lib/images.js',
      ],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: { lines: 90, functions: 90, branches: 80 },
    },
  },
});
