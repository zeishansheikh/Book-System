import dotenv from 'dotenv';
import { defineConfig } from '@playwright/test';

dotenv.config({ quiet: true });

const API_PORT = process.env.E2E_API_PORT || '3005';
const WEB_PORT = process.env.E2E_WEB_PORT || '5175';

export default defineConfig({
  testDir: './tests',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    headless: true,
  },
  workers: 1,
  reporter: 'list',
  webServer: [
    {
      command: `node server/scripts/prepareTestDb.js && NODE_ENV=test PORT=${API_PORT} COOKIE_SECURE=false SERVE_STATIC=false CLIENT_ORIGIN=http://localhost:${WEB_PORT} node server/index.js`,
      url: `http://127.0.0.1:${API_PORT}/api/ready`,
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: `API_PROXY_TARGET=http://127.0.0.1:${API_PORT} npx vite --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
