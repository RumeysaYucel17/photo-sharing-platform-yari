// Tarayıcı uçtan uca testleri: npm run test:e2e
// Çalışan bir sistem gerekir (docker compose veya API + worker + yüz servisi + vite).
//   E2E_BASE_URL   : test edilecek adres (varsayılan http://localhost:5173)
//   E2E_SELFIE_Y4M : sahte kamera görüntüsü (.y4m); verilirse misafir selfie adımı da çalışır
//   CHROME_PATH    : sistemdeki Chrome/Chromium (verilmezse Playwright'ın kendi tarayıcısı)
import { defineConfig, devices } from '@playwright/test';

const selfie = process.env.E2E_SELFIE_Y4M;
const args = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];
if (selfie) args.push(`--use-file-for-fake-video-capture=${selfie}`);

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: { args, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
