// Génère public/robots.txt et public/sitemap.xml à partir de VITE_SITE_URL
// (variables d'environnement, puis fichiers .env* lus par Vite). Lancé avant
// `vite` et `vite build` (scripts predev / prebuild) : changer de domaine ne
// demande que de modifier VITE_SITE_URL. Les deux fichiers générés ne sont
// pas commités.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

// Garder en phase avec DEFAULT_SITE_URL dans vite.config.ts.
const DEFAULT_SITE_URL = "https://iwaducash.com";

/** Pages publiques indexables (les pages /app/* sont privées). */
const PAGES = [
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/login", changefreq: "monthly", priority: "0.5" },
  { path: "/signup", changefreq: "monthly", priority: "0.7" },
  { path: "/mentions-legales", changefreq: "yearly", priority: "0.2" },
  { path: "/cgu", changefreq: "yearly", priority: "0.2" },
  { path: "/confidentialite", changefreq: "yearly", priority: "0.2" },
];

export function resolveSiteUrl(mode = "production") {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
}

export function buildRobots(siteUrl) {
  return `User-agent: *\nAllow: /\nDisallow: /app/\n\nSitemap: ${siteUrl}/sitemap.xml\n`;
}

export function buildSitemap(siteUrl) {
  const urls = PAGES.map(
    (p) =>
      `  <url>\n    <loc>${siteUrl}${p.path}</loc>\n    <changefreq>${p.changefreq}</changefreq>\n    <priority>${p.priority}</priority>\n  </url>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = process.argv[2] ?? "production";
  const siteUrl = resolveSiteUrl(mode);
  const publicDir = new URL("../public/", import.meta.url);
  writeFileSync(new URL("robots.txt", publicDir), buildRobots(siteUrl));
  writeFileSync(new URL("sitemap.xml", publicDir), buildSitemap(siteUrl));
  console.log(`SEO : robots.txt et sitemap.xml générés pour ${siteUrl}`);
}
