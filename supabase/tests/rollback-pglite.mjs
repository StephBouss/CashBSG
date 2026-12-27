// Rejoue les migrations puis leurs blocs « Rollback » (en-tête), et liste ce qui reste.
// Même installation que run-pglite.mjs.

// Rejoue les migrations, puis leurs blocs « Rollback » (du plus récent au plus ancien).
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const ROOT = process.argv[2]; const migs = process.argv.slice(3);
const db = new PGlite();
await db.exec(fs.readFileSync(ROOT + "/supabase/tests/_stub_schema.sql", "utf8"));
for (const m of migs) await db.exec(fs.readFileSync(ROOT + "/supabase/migrations/" + m, "utf8"));
const before = (await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'")).rows[0].n;
for (const m of [...migs].reverse()) {
  const lines = fs.readFileSync(ROOT + "/supabase/migrations/" + m, "utf8").split(/\r?\n/);
  const i = lines.findIndex((l) => /^-- Rollback/.test(l));
  const sql = [];
  for (const l of lines.slice(i + 1)) { if (!l.startsWith("--")) break; const t = l.replace(/^--\s{0,3}/, ""); if (/^\s*\(|^puis /.test(t)) continue; sql.push(t); }
  await db.exec(sql.join("\n"));
  console.log("rollback OK :", m);
}
const tables = (await db.query("select tablename from pg_tables where schemaname='public' and tablename in ('activity_days','engagement_settings','weekly_guesses','push_subscriptions','push_log')")).rows;
const after = (await db.query("select count(*)::int n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'")).rows[0].n;
console.log("tables restantes :", tables.map((t) => t.tablename), "fonctions :", before, "->", after);
