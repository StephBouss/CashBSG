import { configDefaults, defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { fileURLToPath } from "node:url";

// URL publique du site, utilisée par index.html (%VITE_SITE_URL% : canonical,
// og:url, images de partage). Garder en phase avec scripts/generate-seo.mjs.
const DEFAULT_SITE_URL = "https://iwaducash.com";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  process.env.VITE_SITE_URL = (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");

  return {
    // Rapport HTML (dist/bundle-stats.html, non commité) généré à chaque
    // `npm run build` — C7.4 : mesurer le poids du bundle avant/après.
    plugins: [react(), visualizer({ filename: "dist/bundle-stats.html", gzipSize: true })],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    test: {
      environment: "node",
      globals: true,
      // security.integration.test.ts a besoin de vraies credentials réseau
      // (service_role) et crée de vrais comptes sur le projet Supabase lié :
      // exclu du run par défaut, lancé explicitement via `npm run test:security`.
      // e2e/**/*.spec.ts sont des parcours Playwright (npm run test:e2e), pas
      // des tests Vitest — le glob par défaut de Vitest les confondrait sinon.
      exclude: [...configDefaults.exclude, "src/lib/security.integration.test.ts", ".claude/worktrees/**", "e2e/**", "e2e-mock/**"],
    },
  };
});
