// Tests SQL sur une base Postgres en mémoire (PGlite), sans Docker ni projet Supabase.
// PGlite n'est pas une dépendance du projet : installez-le hors du dépôt, par ex.
//   mkdir /tmp/pg && cd /tmp/pg && npm i @electric-sql/pglite && cp <dépôt>/supabase/tests/run-pglite.mjs .
//   node run-pglite.mjs <chemin du dépôt> 20261228090000_gamification_serie_baobab.sql

import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
const ROOT = process.argv[2];
const migs = process.argv.slice(3);
const db = new PGlite();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("ÉCHEC:", m); } };
const q = async (sql, p) => (await db.query(sql, p)).rows;
const su = () => db.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
const as = async (u) => { await su(); await db.exec(`select set_config('request.jwt.claim.sub','${u}',false); set role authenticated`); };
const anon = async () => { await su(); await db.exec("set role anon"); };
const err = async (sql) => { try { await db.query(sql); return null; } catch (e) { return e.message; } };
await db.exec(fs.readFileSync(ROOT + "/supabase/tests/_stub_schema.sql", "utf8"));
for (const m of migs) await db.exec(fs.readFileSync(ROOT + "/supabase/migrations/" + m, "utf8"));
globalThis.T = { db, q, su, as, anon, err, ok };
for (const f of fs.readdirSync(ROOT + "/supabase/tests").filter((f) => f.endsWith(".pgtest.mjs")).sort()) {
  const mod = await import("file:///" + ROOT + "/supabase/tests/" + f);
  await mod.default(globalThis.T, migs);
}
console.log(`SQL : ${pass} réussis, ${fail} échecs`);
process.exit(fail ? 1 : 0);
