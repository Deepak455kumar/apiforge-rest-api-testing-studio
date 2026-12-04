import { defineConfig } from '@playwright/test'

const port = 4180
const channel = process.env.APIFORGE_BROWSER_CHANNEL

export default defineConfig({
  testDir: './tests/browser',
  timeout: 25000,
  workers: 2,
  reporter: 'list',
  use: {
    browserName: 'chromium',
    ...(channel ? { channel } : {}),
    baseURL: 'http://127.0.0.1:' + port,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port ' + port + ' --strictPort',
    url: 'http://127.0.0.1:' + port,
    reuseExistingServer: false,
    timeout: 20000,
  },
})
