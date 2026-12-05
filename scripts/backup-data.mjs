// Sauvegarde des DONNÉES de production en JSON (sans Docker ni pg_dump).
// Le schéma est déjà versionné dans supabase/migrations.
//
// Usage : node --env-file=.env.test scripts/backup-data.mjs
// Sortie : backups/<date>/<table>.json + auth_users.json (dossier ignoré par git :
// il contient des données personnelles, ne jamais le commiter ni le partager).

import { mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY manquants (lancer avec --env-file=.env.test).");
  process.exit(1);
}

const TABLES = [
  "profiles",
  "categories",
  "incomes",
  "expenses",
  "expense_tracker",
  "goals",
  "goal_contributions",
  "savings_accounts",
  "savings_movements",
  "ai_messages",
  "ai_quota_usage",
  "notifications",
  "upgrade_requests",
  "client_errors",
  "admin_audit_log",
  "account_deletions",
  "plan_catalog",
];

const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const dir = `backups/${stamp}`;
mkdirSync(dir, { recursive: true });

let failed = false;

for (const table of TABLES) {
  const rows = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await admin.from(table).select("*").range(from, from + pageSize - 1);
    if (error) {
      // Table absente (ex. déjà supprimée) : signalé, pas bloquant.
      console.warn(`⚠ ${table} : ${error.message}`);
      if (!/does not exist|Could not find/i.test(error.message)) failed = true;
      break;
    }
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  writeFileSync(`${dir}/${table}.json`, JSON.stringify(rows, null, 2));
  console.log(`✓ ${table} : ${rows.length} ligne(s)`);
}

const users = [];
for (let page = 1; ; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (error) {
    console.warn(`⚠ auth.users : ${error.message}`);
    failed = true;
    break;
  }
  users.push(...data.users);
  if (data.users.length < 200) break;
}
writeFileSync(`${dir}/auth_users.json`, JSON.stringify(users, null, 2));
console.log(`✓ auth.users : ${users.length} compte(s)`);

console.log(`\nSauvegarde écrite dans ${dir}${failed ? " (avec des erreurs, voir ci-dessus)" : ""}`);
process.exit(failed ? 1 : 0);
