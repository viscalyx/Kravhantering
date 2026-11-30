import { defineConfig } from '@playwright/test'

export default defineConfig({
  reporter: [
    ['list'],
    ['junit', { outputFile: 'test-results/technical-browser/results.xml' }],
  ],
  use: { trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  testDir: './tests/technical-browser',
  outputDir: 'test-results/technical-browser',
})
