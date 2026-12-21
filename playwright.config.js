const { defineConfig } = require('@playwright/test');

const baseURL = 'http://127.0.0.1:37621';
module.exports = defineConfig({
  testDir: './tests',
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { baseURL, viewport: { width: 1200, height: 950 } },
  webServer: {
    command: 'node server.js',
    env: { PORT: new URL(baseURL).port },
    url: baseURL + '/api/ping',
    timeout: 10000,
  },
});
