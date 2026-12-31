import { defineConfig, devices } from '@playwright/test';

/**
 * E2E com API mockada (route interception) — ver e2e/support/fixtures.ts.
 * Não exige backend: o vite serve o SPA e o Playwright intercepta /api.
 */
const PORT = Number(process.env.E2E_PORT ?? 5173);
const BASE_URL = `http://localhost:${PORT}`;
// Build de produção servido com a CSP do nginx.conf: pega o que só quebra em prod (*.csp.spec.ts).
const CSP_PORT = Number(process.env.E2E_CSP_PORT ?? 4173);
const CSP_URL = `http://localhost:${CSP_PORT}`;
const CSP_SPECS = /\.csp\.spec\.ts$/;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // 1 retry local evita que timeouts transitórios de compilação a frio do Vite
  // (sob workers paralelos) derrubem o pre-push; CI mantém 2.
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [
    { name: 'chromium', testIgnore: CSP_SPECS, use: { ...devices['Desktop Chrome'] } },
    {
      name: 'csp-desktop',
      testMatch: CSP_SPECS,
      use: { ...devices['Desktop Chrome'], baseURL: CSP_URL, serviceWorkers: 'block' },
    },
    {
      name: 'csp-mobile',
      testMatch: CSP_SPECS,
      use: { ...devices['Pixel 7'], baseURL: CSP_URL, serviceWorkers: 'block' },
    },
  ],
  webServer: [
    {
      command: `npm run dev -- --port ${PORT} --strictPort`,
      url: BASE_URL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      // Nunca reaproveita: um servidor antigo serviria um build velho.
      command: `npm run build && npm run preview -- --port ${CSP_PORT} --strictPort`,
      url: CSP_URL,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});
