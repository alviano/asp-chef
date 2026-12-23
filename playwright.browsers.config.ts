// The browser tests in Firefox and WebKit (the engine of Safari), on the production build: npm run test:browsers
// Chromium is tested on the development server (playwright.config.ts), that also reports the warnings of Svelte.
import { defineConfig } from '@playwright/test';

const url = 'http://localhost:5204';

export default defineConfig({
    testDir: 'tests',
    testMatch: /test\..*.ts/,
    retries: 3,
    webServer: {
        command: 'npm run build && node scripts/serve-build.mjs 5204',
        env: { VITE_DOMAIN: url },
        url,
        timeout: 180_000,
    },
    use: { baseURL: url },
    projects: [
        { name: 'firefox', use: { browserName: 'firefox' } },
        { name: 'webkit', use: { browserName: 'webkit' } },
    ],
});
