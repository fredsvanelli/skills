import { defineConfig } from '@playwright/test'

// The spec starts its own Runbooks UI server, so there is no webServer here.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'e2e/.results',
  reporter: 'list',
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
})
