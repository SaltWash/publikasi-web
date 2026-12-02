// Uji end-to-end editor: API (PGlite di folder sementara) + Vite, port terpisah
// dari server pengembangan sehingga uji tidak menyentuh data pengembangan.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const API_PORT = 8797;
const WEB_PORT = 5179;
const dataDir = process.env.E2E_DATA_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-publikasi-'));
process.env.E2E_DATA_DIR = dataDir; // dipakai ulang oleh proses worker

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    acceptDownloads: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: 'npx tsx ../api/src/server.ts',
      url: `http://localhost:${API_PORT}/api/kesehatan`,
      env: { PORT: String(API_PORT), DATA_DIR: dataDir },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npx vite --bypass-lock', // server pengembangan boleh tetap berjalan
      url: `http://localhost:${WEB_PORT}`,
      env: { API_PORT: String(API_PORT), WEB_PORT: String(WEB_PORT) },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
