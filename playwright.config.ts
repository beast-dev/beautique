import { defineConfig } from '@playwright/test';

// Set PW_CHANNEL=chrome to use an installed Chrome instead of Playwright's own browser.
export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: 'http://localhost:4173',
    channel: process.env.PW_CHANNEL,
    locale: 'en-GB',
    // The tests read the BEAST file off the XML preview, so the preview is asked for the whole of it, as someone
    // who had unticked "Hide repeated elements" on an earlier visit would have it. What the preview hides when
    // it is not asked is tested in preview.spec.ts.
    storageState: { cookies: [], origins: [{ origin: 'http://localhost:4173', localStorage: [{ name: 'beautique.preview.repeats', value: 'shown' }] }] },
  },
  webServer: {
    command: 'npm run build -w @beautique/app && npm run preview -w @beautique/app -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
  },
});
