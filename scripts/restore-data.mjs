// Restauration d'une sauvegarde JSON (scripts/backup-data.mjs) dans un projet
// Supabase VIERGE dont le schéma a déjà été recréé par les migrations :
//
//   npx supabase db push --db-url "$RESTORE_DB_URL" --yes
//   RESTORE_DB_URL="postgresql://postgres.<ref>:<mot de passe>@<pooler>:5432/postgres" \
//     node scripts/restore-data.mjs backups/<date-heure>
//
// - Refuse de viser la production (garde-fou sur la référence du projet).
// - Tout se fait dans une transaction, triggers désactivés
//   (session_replication_role = replica) : sans ça, handle_new_user recréerait
//   profils et catégories, et apply_goal_contribution compterait deux fois
//   les versements déjà inclus dans goals.
// - Les mots de passe ne sont PAS restaurés : l'API d'administration ne les
//   exporte pas. Les comptes e-mail repassent par « Mot de passe oublié » ;
//   les comptes Google se reconnectent normalement.

import { readFileSync, existsSync } from "node:fs";
import pg from "pg";
import { TABLES } from "./backup-tables.mjs";

const PROD_REF = "undjmorjdxzmenjgxccu";
const dir = process.argv[2];
const url = process.env.RESTORE_DB_URL;

if (!dir || !existsSync(dir)) {
  console.error("Usage : node scripts/restore-data.mjs backups/<date-heure>");
  process.exit(1);
}
if (!url) {
  console.error("RESTORE_DB_URL manquant (chaîne de connexion du projet CIBLE).");
  process.exit(1);
}
if (url.includes(PROD_REF)) {
  console.error("Refus : RESTORE_DB_URL vise la production. Restaurez dans un projet vierge.");
  process.exit(1);
}

const read = (name) => JSON.parse(readFileSync(`${dir}/${name}.json`, "utf8"));
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();

// Toute table du schéma cible doit être couverte par la sauvegarde.
const { rows: targetTables } = await client.query(
  "select tablename from pg_tables where schemaname = 'public' order by 1"
);
const missing = targetTables.map((r) => r.tablename).filter((t) => !TABLES.includes(t));
if (missing.length) {
  console.error(`Tables absentes de scripts/backup-tables.mjs : ${missing.join(", ")}`);
  process.exit(1);
}

const report = [];
try {
  await client.query("begin");
  await client.query("set local session_replication_role = replica");

  // 1. Comptes (auth.users + auth.identities).
  const users = read("auth_users");
  for (const u of users) {
    await client.query(
      `insert into auth.users
         (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, phone,
          last_sign_in_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, is_anonymous)
       values ('00000000-0000-0000-0000-000000000000', $1, $2, $3, $4, '', $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        u.id, u.aud ?? "authenticated", u.role ?? "authenticated", u.email, u.email_confirmed_at ?? null,
        u.phone || null, u.last_sign_in_at ?? null, u.app_metadata ?? {}, u.user_metadata ?? {},
        u.created_at, u.updated_at ?? u.created_at, u.is_anonymous ?? false,
      ]
    );
    for (const provider of u.app_metadata?.providers ?? []) {
      const providerId = provider === "email" ? u.id : u.user_metadata?.sub;
      if (!providerId) {
        console.warn(`⚠ ${u.email} : identité ${provider} sans identifiant, ignorée`);
        continue;
      }
      const identityData =
        provider === "email"
          ? { sub: u.id, email: u.email, email_verified: !!u.email_confirmed_at }
          : u.user_metadata;
      await client.query(
        `insert into auth.identities (provider_id, user_id, identity_data, provider, created_at, updated_at)
         values ($1, $2, $3, $4, $5, $5)`,
        [providerId, u.id, identityData, provider, u.created_at]
      );
    }
  }
  report.push(["auth.users", users.length]);

  // 2. Données. Les lignes posées par les migrations (plan_catalog,
  //    app_settings…) sont remplacées par celles de la sauvegarde.
  for (const table of TABLES) {
    if (!existsSync(`${dir}/${table}.json`)) {
      console.warn(`⚠ ${table} : absent de la sauvegarde`);
      continue;
    }
    const rows = read(table);
    await client.query(`delete from public.${table}`);
    if (rows.length) {
      const { rows: cols } = await client.query(
        `select column_name from information_schema.columns
          where table_schema = 'public' and table_name = $1 and is_generated = 'NEVER'`,
        [table]
      );
      const present = cols.map((c) => c.column_name).filter((c) => c in rows[0]);
      const list = present.map((c) => `"${c}"`).join(", ");
      await client.query(
        `insert into public.${table} (${list}) overriding system value
         select ${list} from json_populate_recordset(null::public.${table}, $1::json)`,
        [JSON.stringify(rows)]
      );
    }
    report.push([table, rows.length]);
  }

  // 3. Séquences (colonnes serial / identity) recalées sur les données.
  await client.query(`
    do $$
    declare r record;
    begin
      for r in
        select s.relname as seq, t.relname as tab, a.attname as col
          from pg_class s
          join pg_depend d on d.objid = s.oid and d.deptype in ('a', 'i')
          join pg_class t on t.oid = d.refobjid
          join pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
          join pg_namespace n on n.oid = t.relnamespace
         where s.relkind = 'S' and n.nspname = 'public'
      loop
        execute format(
          'select setval(%L, coalesce((select max(%I) from public.%I), 0) + 1, false)',
          'public.' || r.seq, r.col, r.tab
        );
      end loop;
    end $$;`);

  await client.query("commit");
} catch (e) {
  await client.query("rollback").catch(() => {});
  console.error(`Restauration annulée : ${e.message}`);
  await client.end();
  process.exit(1);
}

// 4. Contrôle : nombre de lignes en base = nombre de lignes sauvegardées.
let mismatch = false;
for (const [table, expected] of report) {
  const name = table === "auth.users" ? "auth.users" : `public.${table}`;
  const { rows } = await client.query(`select count(*)::int as n from ${name}`);
  const ok = rows[0].n === expected;
  if (!ok) mismatch = true;
  console.log(`${ok ? "✓" : "✗"} ${table} : ${rows[0].n}/${expected}`);
}
await client.end();
console.log(mismatch ? "\nRestauration incomplète." : "\nRestauration complète.");
process.exit(mismatch ? 1 : 0);
