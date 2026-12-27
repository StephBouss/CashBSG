import { defineConfig } from "@playwright/test";

/**
 * Parcours Playwright SANS base réelle : l'application tourne sur un
 * serveur Vite dédié (port 5174) dont l'adresse Supabase est factice, et
 * chaque appel Supabase est simulé par e2e-mock/mockSupabase.ts. Aucune
 * requête ne peut atteindre le projet lié (contrairement à
 * playwright.config.ts, qui vise la production).
 *
 *   npx playwright test -c playwright.mock.config.ts
 */
const PORT = 5174;

export default defineConfig({
  testDir: "./e2e-mock",
  outputDir: "./test-results/mock",
  fullyParallel: false,
  // Parcours complets avec une capture par étape : plus longs que 30 s.
  timeout: 90_000,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile-390", use: { browserName: "chromium", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
    { name: "desktop-1280", use: { browserName: "chromium", viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
    // Les variables déjà présentes priment sur les fichiers .env de Vite.
    env: {
      VITE_SUPABASE_URL: "https://mock-iwadu.supabase.co",
      VITE_SUPABASE_ANON_KEY: "mock-anon-key",
    },
  },
});
