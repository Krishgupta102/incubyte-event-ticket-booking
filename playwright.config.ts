import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';

if (existsSync('.env')) loadEnvFile('.env');
const api = 'http://127.0.0.1:3100';
const web = 'http://127.0.0.1:4173';
const serverOptions = { reuseExistingServer: false, timeout: 20_000 };

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  use: {
    ...devices['Desktop Chrome'],
    channel: 'chromium',
    launchOptions: { args: ['--disable-gpu', '--run-all-compositor-stages-before-draw'] },
    viewport: { width: 1440, height: 1000 },
    baseURL: web,
    actionTimeout: 7000,
    trace: 'retain-on-failure',
  },
  webServer: [
    { ...serverOptions, command: 'npm start -w api', port: 3100, env: { PORT: '3100' } },
    { ...serverOptions, command: 'npm exec -w web -- vite preview --host 127.0.0.1 --port 4173 --strictPort',
      url: web, env: { VITE_API_TARGET: api } },
  ],
});
