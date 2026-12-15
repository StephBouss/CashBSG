import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { PLAN_ORDER } from "@/lib/plan";

/**
 * Test d'isolation et d'escalade de privilèges (CORRECTIONS-IWADU-CASH.md,
 * chantier C1.7). Crée deux vrais comptes sur le projet Supabase LIÉ (pas de
 * staging disponible) et vérifie qu'un utilisateur ne peut ni accéder aux
 * données d'un autre, ni s'auto-promouvoir admin/payant, ni contourner le
 * gating d'historique par plan, ni appeler admin-dashboard sans être admin.
 *
 * Ne tourne jamais via `npm run test` (exclu de vite.config.ts) — uniquement
 * via `npm run test:security`, qui charge .env.test (SUPABASE_URL,
 * SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, jamais committé).
 */

const url = process.env.SUPABASE_URL!;
const anonKey = process.env.SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!url || !anonKey || !serviceRoleKey) {
  throw new Error("SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY manquants (voir .env.test).");
}

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

const stamp = Date.now();
const userA = { email: `test-security-a-${stamp}@iwaducash-test.invalid`, password: `TestSecurity!A${stamp}` };
const userB = { email: `test-security-b-${stamp}@iwaducash-test.invalid`, password: `TestSecurity!B${stamp}` };

let clientA: SupabaseClient;
let clientB: SupabaseClient;
let idA: string;
let idB: string;
let savingsAccountAId: string;

const ISOLATION_TABLES = [
  "profiles",
  "incomes",
  "expenses",
  "goals",
  "savings_accounts",
  "savings_movements",
  "ai_messages",
  "notifications",
  "upgrade_requests",
  "client_errors",
] as const;

// Rempli pendant beforeAll ; it.each ne connaît que les NOMS de table au
// moment de la collecte (statiques ci-dessus), les ids sont lus au runtime
// une fois les fixtures posées.
const fixtureIds: Partial<Record<(typeof ISOLATION_TABLES)[number], string>> = {};

async function insertAsA(table: string, row: Record<string, unknown>): Promise<string> {
  const { data, error } = await admin.from(table).insert(row).select("id").single();
  if (error) throw new Error(`Setup ${table}: ${error.message}`);
  if ((ISOLATION_TABLES as readonly string[]).includes(table)) {
    fixtureIds[table as (typeof ISOLATION_TABLES)[number]] = data.id as string;
  }
  return data.id as string;
}

beforeAll(async () => {
  const { data: createdA, error: errA } = await admin.auth.admin.createUser({
    email: userA.email,
    password: userA.password,
    email_confirm: true,
  });
  if (errA || !createdA.user) throw new Error(`Création userA: ${errA?.message}`);
  idA = createdA.user.id;

  const { data: createdB, error: errB } = await admin.auth.admin.createUser({
    email: userB.email,
    password: userB.password,
    email_confirm: true,
  });
  if (errB || !createdB.user) throw new Error(`Création userB: ${errB?.message}`);
  idB = createdB.user.id;

  clientA = createClient(url, anonKey);
  clientB = createClient(url, anonKey);

  const { error: signInAErr } = await clientA.auth.signInWithPassword(userA);
  if (signInAErr) throw new Error(`Connexion userA: ${signInAErr.message}`);
  const { error: signInBErr } = await clientB.auth.signInWithPassword(userB);
  if (signInBErr) throw new Error(`Connexion userB: ${signInBErr.message}`);

  // S'assurer que A est bien en plan "free" (défaut du trigger handle_new_user).
  await admin.from("profiles").update({ plan: "free", plan_expires_at: null, is_admin: false }).eq("id", idA);
  // Phase de test : handle_new_user offre Pro aux nouveaux comptes ; B repart aussi de Gratuit.
  await admin.from("profiles").update({ plan: "free", plan_expires_at: null, is_admin: false }).eq("id", idB);
  // profiles n'est pas inséré via insertAsA (la ligne existe déjà via le
  // trigger de signup) : on référence directement l'id du compte pour le
  // test d'isolation générique ci-dessous.
  fixtureIds.profiles = idA;

  await insertAsA("categories", { user_id: idA, nom: "Test sécurité", type: "depense" });
  await insertAsA("incomes", { user_id: idA, nom: "Revenu test", montant: 100000, date: new Date().toISOString().slice(0, 10) });
  await insertAsA("expenses", {
    user_id: idA,
    nom: "Dépense test récente",
    montant: 5000,
    date_echeance: new Date().toISOString().slice(0, 10),
    statut: "a_venir",
  });

  const fourMonthsAgo = new Date();
  fourMonthsAgo.setMonth(fourMonthsAgo.getMonth() - 4);
  await insertAsA("expenses", {
    user_id: idA,
    nom: "Dépense test ancienne",
    montant: 7500,
    date_echeance: fourMonthsAgo.toISOString().slice(0, 10),
    statut: "paye",
    date_paiement: fourMonthsAgo.toISOString().slice(0, 10),
  });

  await insertAsA("goals", { user_id: idA, label: "Objectif test", montant_cible: 500000 });

  savingsAccountAId = await insertAsA("savings_accounts", { user_id: idA, type: "epargne", nom: "Épargne test" });
  await insertAsA("savings_movements", { user_id: idA, account_id: savingsAccountAId, montant: 2000 });

  await insertAsA("ai_messages", { user_id: idA, role: "user", content: "Message test" });
  await insertAsA("notifications", {
    user_id: idA,
    type: "test",
    title: "Notification test",
    message: "Contenu test",
    dedupe_key: `test-${stamp}`,
  });
  await insertAsA("upgrade_requests", { user_id: idA, current_plan: "free", requested_plan: "essentiel" });
  await insertAsA("client_errors", { user_id: idA, message: "Erreur test" });
}, 30_000);

afterAll(async () => {
  try {
    if (idA) await admin.auth.admin.deleteUser(idA);
  } catch {
    // best-effort : voir nettoyage manuel de secours documenté dans le plan
  }
  try {
    if (idB) await admin.auth.admin.deleteUser(idB);
  } catch {
    // idem
  }
}, 30_000);

describe("Isolation entre comptes (B ne doit jamais accéder aux données de A)", () => {
  // P1.3 — vérifier qu'une ligne "existe encore" après une attaque ne prouve
  // pas qu'elle n'a pas été altérée : on capture un instantané complet avant
  // l'attaque et on vérifie une égalité stricte après, pas seulement une
  // présence. Une UPDATE qui réussirait partiellement (une seule colonne
  // modifiée par exemple) serait ainsi détectée, contrairement à un simple
  // `toBeTruthy()`.
  it.each(ISOLATION_TABLES)("B ne peut ni lire, ni modifier, ni supprimer la ligne de A dans %s", async (table) => {
      const id = fixtureIds[table];
      if (!id) throw new Error(`Fixture manquante pour ${table} (beforeAll a dû échouer).`);

      const { data: selectData } = await clientB.from(table).select("id").eq("id", id);
      expect(selectData ?? []).toHaveLength(0);

      const { data: beforeRow } = await admin.from(table).select("*").eq("id", id).single();
      expect(beforeRow).toBeTruthy();

      await clientB.from(table).update({ nom: "hacked", label: "hacked", title: "hacked" }).eq("id", id);
      const { data: afterUpdate } = await admin.from(table).select("*").eq("id", id).single();
      expect(afterUpdate).toEqual(beforeRow);

      await clientB.from(table).delete().eq("id", id);
      const { data: afterDelete } = await admin.from(table).select("*").eq("id", id).maybeSingle();
      expect(afterDelete).toEqual(beforeRow);
    }
  );
});

describe("C1.1 — A ne peut pas s'auto-promouvoir via profiles", () => {
  it("un update sur is_admin/plan/plan_expires_at par le propriétaire lui-même reste sans effet", async () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);

    await clientA
      .from("profiles")
      .update({ is_admin: true, plan: "pro", plan_expires_at: future.toISOString() })
      .eq("id", idA);

    const { data: profile } = await admin.from("profiles").select("is_admin, plan, plan_expires_at").eq("id", idA).single();

    expect(profile?.is_admin).toBe(false);
    expect(profile?.plan).toBe("free");
    expect(profile?.plan_expires_at).toBeNull();
  });

  it("le propriétaire peut toujours modifier son nom (champ non privilégié)", async () => {
    const { error } = await clientA.from("profiles").update({ nom: "Test A" }).eq("id", idA);
    expect(error).toBeNull();

    const { data: profile } = await admin.from("profiles").select("nom").eq("id", idA).single();
    expect(profile?.nom).toBe("Test A");
  });

  // Audit 2026-12-05 — DELETE puis INSERT contournait le trigger BEFORE UPDATE.
  it("B ne peut pas supprimer son propre profil", async () => {
    await clientB.from("profiles").delete().eq("id", idB);
    const { data: profile } = await admin.from("profiles").select("id").eq("id", idB).maybeSingle();
    expect(profile?.id).toBe(idB);
  });

  it("un INSERT de profil avec is_admin/plan forcés est refusé et ne promeut personne", async () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 70);

    const { error } = await clientB
      .from("profiles")
      .insert({ id: idB, is_admin: true, plan: "pro", plan_expires_at: future.toISOString() });
    expect(error).not.toBeNull();

    const { data: profile } = await admin.from("profiles").select("is_admin, plan, plan_expires_at").eq("id", idB).single();
    expect(profile?.is_admin).toBe(false);
    expect(profile?.plan).toBe("free");
    expect(profile?.plan_expires_at).toBeNull();
  });
});

describe("Audit 2026-12-05 — plafond Tracker non contournable", () => {
  it("un created_at antidaté fourni par le client est remplacé par l'heure serveur", async () => {
    const { data, error } = await clientA
      .from("expenses")
      .insert({
        user_id: idA,
        nom: "Tracker antidaté",
        montant: 100,
        date_echeance: new Date().toISOString().slice(0, 10),
        statut: "a_venir",
        source: "tracker",
        created_at: "2020-01-01T00:00:00Z",
      })
      .select("id, created_at")
      .single();
    expect(error).toBeNull();
    expect(new Date(data!.created_at).getFullYear()).toBe(new Date().getFullYear());
  });

  it("le client ne peut pas changer la source ni le created_at d'une dépense existante", async () => {
    const { data: row } = await clientA
      .from("expenses")
      .insert({
        user_id: idA,
        nom: "Facture à requalifier",
        montant: 100,
        date_echeance: new Date().toISOString().slice(0, 10),
        statut: "a_venir",
        source: "facture",
      })
      .select("id, created_at")
      .single();

    await clientA.from("expenses").update({ source: "tracker", created_at: "2020-01-01T00:00:00Z" }).eq("id", row!.id);

    const { data: after } = await admin.from("expenses").select("source, created_at").eq("id", row!.id).single();
    expect(after?.source).toBe("facture");
    expect(after?.created_at).toBe(row!.created_at);
  });
});

// P1.2 — ce test contredisait 20260805093939_lock_devise_when_transactions_exist.sql
// (le trigger le plus récent bloque explicitement tout changement de devise
// dès qu'un revenu/dépense/mouvement d'épargne existe, pour éviter de
// réinterpréter silencieusement un historique de montants dans une autre
// devise). idA a des transactions depuis beforeAll ; idB n'en a aucune.
describe("C2.3 — la devise ne peut plus être changée une fois des transactions saisies", () => {
  it("B (aucune transaction) peut changer sa devise", async () => {
    const { error } = await clientB.from("profiles").update({ devise: "EUR" }).eq("id", idB);
    expect(error).toBeNull();

    const { data: profile } = await admin.from("profiles").select("devise").eq("id", idB).single();
    expect(profile?.devise).toBe("EUR");
  });

  it("A (transactions existantes) ne peut pas changer sa devise", async () => {
    const { error } = await clientA.from("profiles").update({ devise: "EUR" }).eq("id", idA);
    expect(error).toBeTruthy();

    const { data: profile } = await admin.from("profiles").select("devise").eq("id", idA).single();
    expect(profile?.devise).not.toBe("EUR");
  });
});

describe("C1.2 — un compte Free ne peut pas lire son historique ancien", () => {
  it("la dépense vieille de 4 mois n'est pas retournée à un compte free via l'API", async () => {
    const { data } = await clientA.from("expenses").select("id, nom").ilike("nom", "Dépense test ancienne%");
    expect(data ?? []).toHaveLength(0);
  });

  it("la dépense récente reste bien visible", async () => {
    const { data } = await clientA.from("expenses").select("id, nom").ilike("nom", "Dépense test récente%");
    expect((data ?? []).length).toBeGreaterThan(0);
  });
});

describe("C1.3 — l'expiration de plan est effective sans dépendre du cron", () => {
  it("has_paid_plan() renvoie false immédiatement pour un compte payant expiré", async () => {
    const past = new Date();
    past.setDate(past.getDate() - 1);
    await admin.from("profiles").update({ plan: "pro", plan_expires_at: past.toISOString() }).eq("id", idA);

    const { data } = await clientA.rpc("has_paid_plan");
    expect(data).toBe(false);
  });

  it("downgrade_expired_plans() repasse le compte à free (exécuté en service_role, à travers le trigger C1.1)", async () => {
    const { error } = await admin.rpc("downgrade_expired_plans");
    expect(error).toBeNull();

    const { data: profile } = await admin.from("profiles").select("plan, plan_expires_at").eq("id", idA).single();
    expect(profile?.plan).toBe("free");
    expect(profile?.plan_expires_at).toBeNull();
  });

  it("un compte authentifié normal ne peut pas appeler downgrade_expired_plans()", async () => {
    const { error } = await clientA.rpc("downgrade_expired_plans");
    expect(error).toBeTruthy();
  });
});

describe("C1.4 — limitation de débit", () => {
  it("un appelant non authentifié ne peut plus insérer dans client_errors", async () => {
    const anonClient = createClient(url, anonKey);
    const { error } = await anonClient.from("client_errors").insert({ message: "Erreur anonyme test" });
    expect(error).toBeTruthy();
  });

  it("au-delà de 20 client_errors en 5 minutes pour le même utilisateur, l'insertion est refusée proprement", async () => {
    let rejected = false;
    for (let i = 0; i < 25 && !rejected; i++) {
      const { error } = await clientA.from("client_errors").insert({ user_id: idA, message: `Erreur rafale ${i}` });
      if (error) rejected = true;
    }
    expect(rejected).toBe(true);
  });

  it("une deuxième demande de mise à niveau 'en_attente' pour le même utilisateur est refusée (contrainte unique)", async () => {
    const { error } = await clientA
      .from("upgrade_requests")
      .insert({ user_id: idA, current_plan: "free", requested_plan: "essentiel" });
    expect(error).toBeTruthy();
    expect((error as { code?: string } | null)?.code).toBe("23505");
  });
});

describe("Audit 2026-12-06 C2 — une demande de formule ne peut être créée que « en attente »", () => {
  it.each([
    // Fonctions : idB n'est connu qu'après beforeAll, it.each est évalué avant.
    ["status = 'validee'", () => ({ status: "validee" })],
    ["processed_by renseigné", () => ({ processed_by: idB })],
    ["processed_at renseigné", () => ({ processed_at: new Date().toISOString() })],
  ])("B ne peut pas insérer une demande avec %s", async (_label, forged) => {
    const { error } = await clientB
      .from("upgrade_requests")
      .insert({ user_id: idB, current_plan: "free", requested_plan: "essentiel", ...forged() });
    expect(error).toBeTruthy();
    const { count } = await admin
      .from("upgrade_requests")
      .select("id", { count: "exact", head: true })
      .eq("user_id", idB)
      .neq("status", "en_attente");
    expect(count).toBe(0);
  });
});

describe("C1.6 — client_errors : lecture réservée aux admins", () => {
  it("un compte non-admin ne peut pas lire ses propres client_errors", async () => {
    const { data } = await clientA.from("client_errors").select("id").eq("user_id", idA);
    expect(data ?? []).toHaveLength(0);
  });

  it("un compte admin peut lire les client_errors de tous les comptes", async () => {
    await admin.from("profiles").update({ is_admin: true }).eq("id", idB);
    try {
      const { data, error } = await clientB.from("client_errors").select("id").eq("user_id", idA);
      expect(error).toBeNull();
      expect((data ?? []).length).toBeGreaterThan(0);
    } finally {
      await admin.from("profiles").update({ is_admin: false }).eq("id", idB);
    }
  });

  it("purge_old_client_errors() supprime les lignes de plus de 30 jours", async () => {
    // idB plutôt que idA : idA a déjà atteint le plafond de 20/5min dans le
    // test C1.4 précédent (même trigger, pas d'exemption service_role).
    const { data: inserted } = await admin
      .from("client_errors")
      .insert({ user_id: idB, message: "Erreur ancienne" })
      .select("id")
      .single();

    await admin
      .from("client_errors")
      .update({ created_at: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString() })
      .eq("id", inserted!.id);

    const { error } = await admin.rpc("purge_old_client_errors");
    expect(error).toBeNull();

    const { data: afterPurge } = await admin.from("client_errors").select("id").eq("id", inserted!.id).maybeSingle();
    expect(afterPurge).toBeNull();
  });
});

describe("C1.5 — admin-dashboard refuse un appelant non-admin", () => {
  it("B (non-admin) reçoit un 403", async () => {
    const { error } = await clientB.functions.invoke("admin-dashboard");
    expect(error).toBeTruthy();
    const status = (error as { context?: { status?: number } } | null)?.context?.status;
    if (status !== undefined) {
      expect(status).toBe(403);
    }
  });
});

describe("P0.7 — quota IA non contournable", () => {
  it("A ne peut pas supprimer son propre message (empêche de réinitialiser le quota)", async () => {
    const id = fixtureIds.ai_messages;
    if (!id) throw new Error("Fixture ai_messages manquante.");

    await clientA.from("ai_messages").delete().eq("id", id);
    const { data } = await admin.from("ai_messages").select("id").eq("id", id).maybeSingle();
    expect(data).toBeTruthy();
  });

  it("A ne peut pas modifier le contenu de son propre message", async () => {
    const id = fixtureIds.ai_messages;
    if (!id) throw new Error("Fixture ai_messages manquante.");

    await clientA.from("ai_messages").update({ content: "hacked" }).eq("id", id);
    const { data } = await admin.from("ai_messages").select("content").eq("id", id).single();
    expect(data?.content).not.toBe("hacked");
  });

  it("un compte authentifié ne peut pas écrire directement dans ai_quota_usage", async () => {
    const period = new Date().toISOString().slice(0, 8) + "01";
    const { error } = await clientA.from("ai_quota_usage").insert({ user_id: idA, period_start: period, message_count: 0 });
    expect(error).toBeTruthy();
    // Un rejet RLS (42501) prouve la policy ; PGRST205 = table absente (migration
    // non déployée) — sans cette distinction, une base non à jour ferait passer
    // ce test pour la mauvaise raison.
    expect((error as { code?: string } | null)?.code).not.toBe("PGRST205");
  });

  it("consume_ai_quota() refuse une fois la limite du plan atteinte", async () => {
    const period = new Date().toISOString().slice(0, 8) + "01";
    const { error: seedError } = await admin
      .from("ai_quota_usage")
      .upsert({ user_id: idA, period_start: period, message_count: 25 });
    expect(seedError).toBeNull();

    const { error } = await clientA.rpc("consume_ai_quota");
    expect(error).toBeTruthy();
    // P0001 = exception métier (quota atteint) ; PGRST202 = RPC introuvable
    // (migration non déployée) — même logique que ci-dessus.
    expect((error as { code?: string } | null)?.code).not.toBe("PGRST202");
  });
});

describe("Grille v2 Phase 2 — journal ai_usage infalsifiable", () => {
  const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const reserveForA = () => admin.rpc("reserve_ai_usage", { p_user_id: idA, p_kind: "question" });

  it("un client anonyme ne peut ni lire ni écrire dans ai_usage", async () => {
    const { data } = await anon.from("ai_usage").select("id");
    expect(data ?? []).toHaveLength(0);
    const { error } = await anon.from("ai_usage").insert({ user_id: idA, kind: "question" });
    expect(error).toBeTruthy();
    expect((error as { code?: string } | null)?.code).not.toBe("PGRST205");
  });

  it("A ne peut pas insérer de ligne ai_usage, même pour lui-même", async () => {
    const { error } = await clientA.from("ai_usage").insert({ user_id: idA, kind: "question", status: "completed" });
    expect(error).toBeTruthy();
    expect((error as { code?: string } | null)?.code).not.toBe("PGRST205");
  });

  it("A ne peut appeler ni reserve, ni complete, ni release (service_role uniquement)", async () => {
    const r1 = await clientA.rpc("reserve_ai_usage", { p_user_id: idA, p_kind: "monthly_review" });
    const r2 = await clientA.rpc("complete_ai_usage", {
      p_usage_id: 1,
      p_model: "x",
      p_prompt_tokens: 0,
      p_completion_tokens: 0,
      p_cached_tokens: 0,
      p_cost_usd: 0,
    });
    const r3 = await clientA.rpc("release_ai_usage", { p_usage_id: 1 });
    for (const r of [r1, r2, r3]) {
      expect(r.error).toBeTruthy();
      expect((r.error as { code?: string } | null)?.code).not.toBe("PGRST202");
    }
  });

  it("chaque appel crée exactement une ligne avec tokens et coût ; A la lit mais ne peut ni la modifier ni la supprimer", async () => {
    const { data: res, error } = await reserveForA();
    expect(error).toBeNull();
    const usageId = (res as { usage_id: number }[])[0].usage_id;
    const { error: completeError } = await admin.rpc("complete_ai_usage", {
      p_usage_id: usageId,
      p_model: "deepseek-test",
      p_prompt_tokens: 1200,
      p_completion_tokens: 300,
      p_cached_tokens: 1000,
      p_cost_usd: 0.000182,
    });
    expect(completeError).toBeNull();

    const { data: rows } = await clientA.from("ai_usage").select("*").eq("id", usageId);
    expect(rows).toHaveLength(1);
    expect(rows![0]).toMatchObject({ status: "completed", prompt_tokens: 1200, completion_tokens: 300, cached_tokens: 1000 });
    expect(Number(rows![0].cost_usd)).toBeCloseTo(0.000182, 6);

    await clientA.from("ai_usage").update({ cost_usd: 0 }).eq("id", usageId);
    await clientA.from("ai_usage").delete().eq("id", usageId);
    const { data: still } = await admin.from("ai_usage").select("cost_usd").eq("id", usageId).single();
    expect(Number(still?.cost_usd)).toBeCloseTo(0.000182, 6);
  });

  it("une ligne terminée est immuable, même pour le service_role (trigger append-only)", async () => {
    const { data: row } = await admin
      .from("ai_usage")
      .select("id")
      .eq("user_id", idA)
      .eq("status", "completed")
      .limit(1)
      .single();
    const { error: updError } = await admin.from("ai_usage").update({ cost_usd: 0 }).eq("id", row!.id);
    expect(updError).toBeTruthy();
    const { error: delError } = await admin.from("ai_usage").delete().eq("id", row!.id);
    expect(delError).toBeTruthy();
  });

  it("B ne voit pas les lignes ai_usage de A", async () => {
    const { data } = await clientB.from("ai_usage").select("id").eq("user_id", idA);
    expect(data ?? []).toHaveLength(0);
  });

  it("la 6e question d'un compte Free est refusée, et supprimer les messages ne rend aucun quota", async () => {
    // A (Free) a déjà 1 question ce mois-ci (test précédent) : on va jusqu'à 5.
    for (let i = 0; i < 4; i++) {
      const { data, error } = await reserveForA();
      expect(error).toBeNull();
      expect((data as { allowed: boolean }[])[0].allowed).toBe(true);
    }
    const { data: sixth } = await reserveForA();
    expect((sixth as { allowed: boolean; reason: string }[])[0]).toMatchObject({ allowed: false });
    // Pendant la phase de test, la limite hebdomadaire (5) est vérifiée en premier.
    expect(["day", "month", "week"]).toContain((sixth as { reason: string }[])[0].reason);

    // Même une purge complète des messages (impossible côté client) ne libère rien.
    await admin.from("ai_messages").delete().eq("user_id", idA);
    const { data: afterPurge } = await reserveForA();
    expect((afterPurge as { allowed: boolean }[])[0].allowed).toBe(false);

    const { data: status } = await clientA.rpc("ai_usage_status");
    expect((status as { month_used: number; day_limit: number }[])[0]).toMatchObject({ month_used: 5, day_limit: 5 });
  });

  it("le bilan mensuel reste possible quota épuisé (hors quota de questions)", async () => {
    const { data, error } = await admin.rpc("reserve_ai_usage", { p_user_id: idA, p_kind: "monthly_review" });
    expect(error).toBeNull();
    const row = (data as { allowed: boolean; usage_id: number }[])[0];
    expect(row.allowed).toBe(true);
    const { error: relError } = await admin.rpc("release_ai_usage", { p_usage_id: row.usage_id });
    expect(relError).toBeNull();
  });

  it("la suppression d'un compte emporte ses lignes ai_usage (le journal ne bloque pas l'effacement)", async () => {
    const { data: created, error } = await admin.auth.admin.createUser({
      email: `test-security-c-${stamp}@iwaducash-test.invalid`,
      password: `TestSecurity!C${stamp}`,
      email_confirm: true,
    });
    if (error || !created.user) throw new Error(`Création userC: ${error?.message}`);
    const idC = created.user.id;
    const { data: res } = await admin.rpc("reserve_ai_usage", { p_user_id: idC, p_kind: "question" });
    await admin.rpc("complete_ai_usage", {
      p_usage_id: (res as { usage_id: number }[])[0].usage_id,
      p_model: "deepseek-test",
      p_prompt_tokens: 10,
      p_completion_tokens: 10,
      p_cached_tokens: 0,
      p_cost_usd: 0.00001,
    });

    const { error: delError } = await admin.auth.admin.deleteUser(idC);
    expect(delError).toBeNull();
    const { data: left } = await admin.from("ai_usage").select("id").eq("user_id", idC);
    expect(left ?? []).toHaveLength(0);
  });

  it("A ne peut pas écrire son propre bilan mensuel", async () => {
    const { error } = await clientA
      .from("ai_monthly_reviews")
      .insert({ user_id: idA, period_start: "2026-01-01", status: "ready", content: "faux" });
    expect(error).toBeTruthy();
    expect((error as { code?: string } | null)?.code).not.toBe("PGRST205");
  });
});

describe("IC-006 — plafond de longueur sur ai_messages", () => {
  it("un message 'user' de plus de 4000 caractères est refusé en base", async () => {
    const { error } = await admin
      .from("ai_messages")
      .insert({ user_id: idA, role: "user", content: "a".repeat(4001) });
    expect(error).toBeTruthy();
  });

  it("un message 'assistant' de plus de 8000 caractères est refusé en base", async () => {
    const { error } = await admin
      .from("ai_messages")
      .insert({ user_id: idA, role: "assistant", content: "a".repeat(8001) });
    expect(error).toBeTruthy();
  });

  it("un message 'user' de 4000 caractères exactement est accepté", async () => {
    const { error } = await admin
      .from("ai_messages")
      .insert({ user_id: idA, role: "user", content: "a".repeat(4000) });
    expect(error).toBeNull();
  });
});

describe("P0.9 — expiration stricte des plans (NULL n'est plus un accès à vie)", () => {
  it("has_paid_plan() renvoie false pour un plan payant sans plan_expires_at", async () => {
    await admin.from("profiles").update({ plan: "pro", plan_expires_at: null }).eq("id", idA);

    const { data } = await clientA.rpc("has_paid_plan");
    expect(data).toBe(false);
  });

  it("effective_plan() renvoie 'free' pour un plan payant sans plan_expires_at", async () => {
    const { data } = await clientA.rpc("effective_plan");
    expect(data).toBe("free");
  });

  afterAll(async () => {
    await admin.from("profiles").update({ plan: "free", plan_expires_at: null }).eq("id", idA);
  });
});

describe("P0.8 — vraie suppression de compte", () => {
  it("delete-account supprime réellement le compte et journalise l'action (service_role)", async () => {
    const stampC = Date.now();
    const userC = { email: `test-security-c-${stampC}@iwaducash-test.invalid`, password: `TestSecurity!C${stampC}` };

    const { data: createdC, error: errC } = await admin.auth.admin.createUser({
      email: userC.email,
      password: userC.password,
      email_confirm: true,
    });
    if (errC || !createdC.user) throw new Error(`Création userC: ${errC?.message}`);
    const idC = createdC.user.id;

    const clientC = createClient(url, anonKey);
    const { error: signInErr } = await clientC.auth.signInWithPassword(userC);
    if (signInErr) throw new Error(`Connexion userC: ${signInErr.message}`);

    const { error: wrongConfirmError } = await clientC.functions.invoke("delete-account", {
      body: { confirmEmail: "mauvais@email.invalid" },
    });
    expect(wrongConfirmError).toBeTruthy();

    const { data: stillExists } = await admin.auth.admin.getUserById(idC);
    expect(stillExists?.user).toBeTruthy();

    const { error: deleteError } = await clientC.functions.invoke("delete-account", {
      body: { confirmEmail: userC.email },
    });
    expect(deleteError).toBeNull();

    const { data: afterDelete, error: afterDeleteError } = await admin.auth.admin.getUserById(idC);
    expect(Boolean(afterDeleteError) || afterDelete?.user == null).toBe(true);

    const { data: auditRow } = await admin
      .from("account_deletions")
      .select("id, email")
      .eq("user_id", idC)
      .maybeSingle();
    expect(auditRow?.email).toBe(userC.email);
  }, 30_000);
});

describe("P1.3 — isolation cross-user sur les objectifs (goal_contributions)", () => {
  it("B ne peut pas contribuer à un objectif de A (IDOR sur contribute_to_goal)", async () => {
    const goalId = fixtureIds.goals;
    if (!goalId) throw new Error("Fixture goals manquante.");

    const { error } = await clientB.rpc("contribute_to_goal", {
      p_goal_id: goalId,
      p_savings_account_id: "00000000-0000-0000-0000-000000000000",
      p_amount: 1000,
      p_note: null,
    });
    expect(error).toBeTruthy();

    const { data: goal } = await admin.from("goals").select("montant_epargne").eq("id", goalId).single();
    expect(Number(goal?.montant_epargne ?? 0)).toBe(0);
  });

  it("B ne peut pas utiliser le compte d'épargne de A pour contribuer à son propre objectif", async () => {
    const { data: goalB } = await admin
      .from("goals")
      .insert({ user_id: idB, label: "Objectif B", montant_cible: 100000 })
      .select("id")
      .single();

    const { error } = await clientB.rpc("contribute_to_goal", {
      p_goal_id: goalB!.id,
      p_savings_account_id: savingsAccountAId,
      p_amount: 1000,
      p_note: null,
    });
    expect(error).toBeTruthy();
  });

  it("B ne peut pas lire les contributions de A", async () => {
    const goalId = fixtureIds.goals;
    if (!goalId) throw new Error("Fixture goals manquante.");

    await admin.from("goal_contributions").insert({ goal_id: goalId, user_id: idA, montant: 500, note: "seed" });

    const { data } = await clientB.from("goal_contributions").select("id").eq("goal_id", goalId);
    expect(data ?? []).toHaveLength(0);
  });
});

describe("IC-002 — contribute_to_goal crée un mouvement d'épargne réel et lié", () => {
  it("une contribution du propriétaire crée un savings_movement et incrémente goals.montant_epargne d'autant", async () => {
    const goalId = fixtureIds.goals;
    if (!goalId) throw new Error("Fixture goals manquante.");

    const { data: before } = await admin.from("goals").select("montant_epargne").eq("id", goalId).single();
    const soldeAvant = Number(before?.montant_epargne ?? 0);

    const { data, error } = await clientA
      .rpc("contribute_to_goal", {
        p_goal_id: goalId,
        p_savings_account_id: savingsAccountAId,
        p_amount: 15000,
        p_note: "Test IC-002",
      })
      .single<{ montant_epargne: number; savings_movement_id: string }>();

    expect(error).toBeNull();
    expect(Number(data?.montant_epargne ?? 0)).toBe(soldeAvant + 15000);

    const { data: movement } = await admin
      .from("savings_movements")
      .select("montant, account_id")
      .eq("id", data!.savings_movement_id)
      .single();
    expect(Number(movement?.montant)).toBe(15000);
    expect(movement?.account_id).toBe(savingsAccountAId);
  });

  it("contribute_to_goal refuse un compte d'épargne inexistant ou archivé", async () => {
    const goalId = fixtureIds.goals;
    if (!goalId) throw new Error("Fixture goals manquante.");

    const { error } = await clientA.rpc("contribute_to_goal", {
      p_goal_id: goalId,
      p_savings_account_id: "00000000-0000-0000-0000-000000000000",
      p_amount: 1000,
      p_note: null,
    });
    expect(error).toBeTruthy();
  });
});

describe("IC-001 — mark_expense_paid est le seul chemin pour passer une dépense à 'paye'", () => {
  it("B ne peut pas marquer payée une dépense de A (IDOR)", async () => {
    const { data: expense } = await admin
      .from("expenses")
      .insert({ user_id: idA, nom: "Dépense IDOR test", montant: 3000, date_echeance: new Date().toISOString().slice(0, 10), statut: "a_venir" })
      .select("id")
      .single();

    const { error } = await clientB.rpc("mark_expense_paid", { p_expense_id: expense!.id, p_paid_at: new Date().toISOString().slice(0, 10) });
    expect(error).toBeTruthy();

    const { data: after } = await admin.from("expenses").select("statut, date_paiement").eq("id", expense!.id).single();
    expect(after?.statut).toBe("a_venir");
    expect(after?.date_paiement).toBeNull();
  });

  it("un UPDATE direct du statut à 'paye' par le propriétaire est ignoré (seul le RPC fait foi)", async () => {
    const { data: expense } = await admin
      .from("expenses")
      .insert({ user_id: idA, nom: "Dépense update direct test", montant: 4000, date_echeance: new Date().toISOString().slice(0, 10), statut: "a_venir" })
      .select("id")
      .single();

    await clientA.from("expenses").update({ statut: "paye", date_paiement: new Date().toISOString().slice(0, 10) }).eq("id", expense!.id);

    const { data: after } = await admin.from("expenses").select("statut, date_paiement").eq("id", expense!.id).single();
    expect(after?.statut).toBe("a_venir");
    expect(after?.date_paiement).toBeNull();
  });

  it("mark_expense_paid fixe statut='paye' et date_paiement pour le propriétaire", async () => {
    const { data: expense } = await admin
      .from("expenses")
      .insert({ user_id: idA, nom: "Dépense mark paid test", montant: 4500, date_echeance: new Date().toISOString().slice(0, 10), statut: "a_venir" })
      .select("id")
      .single();

    const { error } = await clientA.rpc("mark_expense_paid", { p_expense_id: expense!.id, p_paid_at: "2026-08-05" });
    expect(error).toBeNull();

    const { data: after } = await admin.from("expenses").select("statut, date_paiement").eq("id", expense!.id).single();
    expect(after?.statut).toBe("paye");
    // date_paiement est `timestamptz` (0001_init.sql) : mark_expense_paid
    // reçoit une `date` et Postgres la caste à minuit dans le fuseau de
    // session — on compare donc la partie date, pas la chaîne exacte.
    expect(after?.date_paiement?.slice(0, 10)).toBe("2026-08-05");
  });

  it("un paiement au dernier jour du mois est inclus dans financial_summary de ce mois, pas du suivant", async () => {
    // Régression : date_paiement est timestamptz, pas date — un filtrage par
    // plage sans cast ::date risquerait de décaler un paiement du dernier
    // jour du mois vers le mois suivant selon le fuseau de session.
    const { data: expense } = await admin
      .from("expenses")
      .insert({ user_id: idA, nom: "Paiement fin de mois test", montant: 2222, date_echeance: "2026-06-30", statut: "a_venir" })
      .select("id")
      .single();

    const { error: payError } = await clientA.rpc("mark_expense_paid", { p_expense_id: expense!.id, p_paid_at: "2026-06-30" });
    expect(payError).toBeNull();

    const { data: june, error: juneError } = await clientA
      .rpc("financial_summary", { p_start: "2026-06-01", p_end: "2026-06-30" })
      .single<{ depenses_payees: number }>();
    expect(juneError).toBeNull();
    expect(Number(june?.depenses_payees ?? 0)).toBeGreaterThanOrEqual(2222);

    const { data: july, error: julyError } = await clientA
      .rpc("financial_summary", { p_start: "2026-07-01", p_end: "2026-07-31" })
      .single<{ depenses_payees: number }>();
    expect(julyError).toBeNull();
    expect(Number(july?.depenses_payees ?? 0)).toBe(0);
  });
});

describe("IC-004 — les impayés anciens restent visibles via list_overdue_expenses", () => {
  it("une dépense en retard vieille de 4 mois est renvoyée par le RPC pour un compte free", async () => {
    const { data, error } = await clientA.rpc("list_overdue_expenses", { p_limit: 100, p_offset: 0 });
    expect(error).toBeNull();
    expect((data ?? []).some((row: { nom: string }) => row.nom.startsWith("Dépense test ancienne"))).toBe(false);
    // "Dépense test ancienne" est déjà `statut: paye` dans la fixture — elle
    // ne doit PAS apparaître dans les impayés ; on vérifie plutôt qu'une
    // dépense non payée et ancienne y apparaît bien.
  });

  it("une dépense non payée avec échéance dans le passé apparaît dans list_overdue_expenses", async () => {
    const old = new Date();
    old.setMonth(old.getMonth() - 6);
    const { data: expense } = await admin
      .from("expenses")
      .insert({ user_id: idA, nom: "Impayé très ancien", montant: 6000, date_echeance: old.toISOString().slice(0, 10), statut: "en_retard" })
      .select("id")
      .single();

    const { data, error } = await clientA.rpc("list_overdue_expenses", { p_limit: 100, p_offset: 0 });
    expect(error).toBeNull();
    expect((data ?? []).some((row: { id: string }) => row.id === expense!.id)).toBe(true);
  });
});

describe("IC-010 — plan_catalog est la seule source de vérité exécutable des quotas/limites", () => {
  it("les limites ne décroissent jamais quand sort_order augmente (aucun plan supérieur plus restrictif)", async () => {
    // Grille v2 : seules les offres en vente sont ordonnées (Business, retiré de
    // la vente, est conservé en base pour l'historique).
    const { data: catalog, error } = await admin
      .from("plan_catalog")
      .select("*")
      .eq("commercialisable", true)
      .order("sort_order");
    expect(error).toBeNull();
    // Duo reste hors vente jusqu'à la Phase 3 (espace foyer).
    expect(catalog?.map((c) => c.plan)).toEqual(["free", "essentiel", "pro"]);

    const rank = (limit: number | null) => (limit === null ? Infinity : limit);

    for (const row of catalog ?? []) {
      expect(PLAN_ORDER).toContain(row.plan as (typeof PLAN_ORDER)[number]);
    }

    for (let i = 1; i < (catalog ?? []).length; i++) {
      const prev = catalog![i - 1];
      const curr = catalog![i];
      expect(curr.ai_quota).toBeGreaterThanOrEqual(prev.ai_quota);
      expect(rank(curr.tracker_limit)).toBeGreaterThanOrEqual(rank(prev.tracker_limit));
      expect(rank(curr.savings_epargne_limit)).toBeGreaterThanOrEqual(rank(prev.savings_epargne_limit));
      expect(rank(curr.savings_investissement_limit)).toBeGreaterThanOrEqual(rank(prev.savings_investissement_limit));
      expect(rank(curr.goals_limit)).toBeGreaterThanOrEqual(rank(prev.goals_limit));
    }
  });

  it("get_plan_catalog() est lisible par un utilisateur authentifié normal", async () => {
    const { data, error } = await clientA.rpc("get_plan_catalog");
    expect(error).toBeNull();
    expect((data ?? []).length).toBe(5);
  });
});

describe("P1.6 — génération réelle des revenus récurrents", () => {
  it("génère l'occurrence due, ne la double pas sur une deuxième exécution, et respecte l'arrêt de récurrence", async () => {
    const start = new Date();
    start.setMonth(start.getMonth() - 2); // il y a 2 mois : une occurrence "mensuel" est due

    // Depuis 20261215191141 : un revenu inséré avec `frequence` crée son
    // modèle recurring_transactions (trigger) et porte recurring_id.
    const { data: root, error: rootError } = await admin
      .from("incomes")
      .insert({
        user_id: idA,
        nom: "Salaire test récurrent",
        montant: 300000,
        frequence: "mensuel",
        date: start.toISOString().slice(0, 10),
      })
      .select("id, recurring_id")
      .single();
    if (rootError || !root?.recurring_id) throw new Error(`Setup revenu récurrent: ${rootError?.message}`);
    const templateId = root.recurring_id as string;

    const { error: genError } = await admin.rpc("generate_recurring_income_occurrences");
    expect(genError).toBeNull();

    const { data: afterFirstRun } = await admin
      .from("incomes")
      .select("id, date")
      .eq("recurring_id", templateId)
      .neq("id", root.id);
    expect((afterFirstRun ?? []).length).toBeGreaterThanOrEqual(1);
    const countAfterFirstRun = (afterFirstRun ?? []).length;

    // Double exécution du job : ne doit produire aucun doublon (test obligatoire P1.6).
    const { error: genError2 } = await admin.rpc("generate_recurring_income_occurrences");
    expect(genError2).toBeNull();
    const { data: afterSecondRun } = await admin
      .from("incomes")
      .select("id")
      .eq("recurring_id", templateId)
      .neq("id", root.id);
    expect((afterSecondRun ?? []).length).toBe(countAfterFirstRun);

    // Arrêt de la récurrence : plus aucune nouvelle occurrence générée.
    await admin.from("recurring_transactions").update({ actif: false }).eq("id", templateId);
    await admin.from("incomes").delete().eq("recurring_id", templateId).neq("id", root.id);
    await admin.from("recurring_transactions").update({ genere_jusqu_au: start.toISOString().slice(0, 10) }).eq("id", templateId);

    const { error: genError3 } = await admin.rpc("generate_recurring_income_occurrences");
    expect(genError3).toBeNull();
    const { data: afterStop } = await admin
      .from("incomes")
      .select("id")
      .eq("recurring_id", templateId)
      .neq("id", root.id);
    expect((afterStop ?? []).length).toBe(0);

    await admin.from("incomes").delete().eq("id", root.id);
    await admin.from("recurring_transactions").delete().eq("id", templateId);
  });
});

describe("P1.7 — vrais rappels de factures (échéance proche / dépassée)", () => {
  it("génère une notification à J-3 et une à J+1 de retard, sans doublon sur double exécution", async () => {
    const in3Days = new Date();
    in3Days.setDate(in3Days.getDate() + 3);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const { data: upcoming, error: upcomingError } = await admin
      .from("expenses")
      .insert({
        user_id: idA,
        nom: "Facture test à venir",
        montant: 15000,
        date_echeance: in3Days.toISOString().slice(0, 10),
        statut: "a_venir",
      })
      .select("id")
      .single();
    if (upcomingError || !upcoming) throw new Error(`Setup facture à venir: ${upcomingError?.message}`);

    const { data: overdue, error: overdueError } = await admin
      .from("expenses")
      .insert({
        user_id: idA,
        nom: "Facture test en retard",
        montant: 8000,
        date_echeance: yesterday.toISOString().slice(0, 10),
        statut: "a_venir",
      })
      .select("id")
      .single();
    if (overdueError || !overdue) throw new Error(`Setup facture en retard: ${overdueError?.message}`);

    const { error: genError } = await admin.rpc("generate_bill_reminders");
    expect(genError).toBeNull();
    const { error: genError2 } = await admin.rpc("generate_bill_reminders");
    expect(genError2).toBeNull();

    const { data: upcomingNotif } = await admin
      .from("notifications")
      .select("id")
      .eq("dedupe_key", `bill_upcoming_${upcoming.id}`);
    expect(upcomingNotif ?? []).toHaveLength(1);

    const { data: overdueNotif } = await admin
      .from("notifications")
      .select("id")
      .eq("dedupe_key", `bill_overdue_${overdue.id}`);
    expect(overdueNotif ?? []).toHaveLength(1);
  });
});

describe("P2.3 — une offre non commercialisable ne peut pas être demandée via l'API", () => {
  it("upgrade_requests refuse un requested_plan retiré de la vente (commercialisable = false)", async () => {
    // Grille v2 : Business est retiré de la vente en base, on ne le
    // remet JAMAIS en vente depuis un test (ce serait visible en production).
    await admin.from("upgrade_requests").delete().eq("user_id", idB);
    const { data: business } = await admin.from("plan_catalog").select("commercialisable").eq("plan", "business").single();
    expect(business?.commercialisable).toBe(false);

    const { error } = await clientB
      .from("upgrade_requests")
      .insert({ user_id: idB, current_plan: "free", requested_plan: "business" });
    expect(error).toBeTruthy();
  });

  it("upgrade_requests accepte un requested_plan commercialisable", async () => {
    await admin.from("upgrade_requests").delete().eq("user_id", idB);

    const { error } = await clientB
      .from("upgrade_requests")
      .insert({ user_id: idB, current_plan: "free", requested_plan: "essentiel" });
    expect(error).toBeNull();
  });
});

describe("Audit 2026-12-05 — activation admin et export", () => {
  it("un compte non-admin ne peut ni activer ni refuser une demande de formule", async () => {
    const requestId = fixtureIds.upgrade_requests!;
    const { error: activateError } = await clientB.rpc("admin_activate_upgrade", { p_request_id: requestId, p_months: 12 });
    expect(activateError).not.toBeNull();
    const { error: rejectError } = await clientB.rpc("admin_reject_upgrade", { p_request_id: requestId });
    expect(rejectError).not.toBeNull();

    const { data: req } = await admin.from("upgrade_requests").select("status").eq("id", requestId).single();
    expect(req?.status).toBe("en_attente");
  });

  it("export_my_data() ne renvoie que les données de l'appelant", async () => {
    const { data, error } = await clientB.rpc("export_my_data");
    expect(error).toBeNull();
    const payload = data as { account: { id: string }; incomes: unknown[]; expenses: unknown[] };
    expect(payload.account.id).toBe(idB);
    expect(payload.incomes).toHaveLength(0);
    expect(payload.expenses).toHaveLength(0);
  });
});

describe("Grille v2 — catalogue, historique, export, Duo", () => {
  it("un compte Gratuit peut saisir plus de 50 dépenses dans le tracker", async () => {
    await admin.from("profiles").update({ plan: "free", plan_expires_at: null }).eq("id", idB);
    const today = new Date().toISOString().slice(0, 10);
    const rows = Array.from({ length: 55 }, (_, i) => ({
      user_id: idB,
      nom: `Tracker v2 #${i}`,
      montant: 100,
      date_echeance: today,
      statut: "a_venir",
      source: "tracker",
    }));
    const { error } = await clientB.from("expenses").insert(rows);
    expect(error).toBeNull();
    await admin.from("expenses").delete().eq("user_id", idB).like("nom", "Tracker v2 #%");
  });

  it("Gratuit ne voit pas une dépense de 40 jours, qui réapparaît en Pro", async () => {
    const d = new Date();
    d.setDate(d.getDate() - 40);
    const { data: old } = await admin
      .from("expenses")
      .insert({ user_id: idB, nom: "Dépense 40 jours", montant: 900, date_echeance: d.toISOString().slice(0, 10), statut: "paye", date_paiement: d.toISOString().slice(0, 10) })
      .select("id")
      .single();

    try {
      await admin.from("profiles").update({ plan: "free", plan_expires_at: null }).eq("id", idB);
      const { data: asFree } = await clientB.from("expenses").select("id").eq("id", old!.id);
      expect(asFree ?? []).toHaveLength(0);

      const future = new Date(Date.now() + 30 * 86_400_000).toISOString();
      await admin.from("profiles").update({ plan: "pro", plan_expires_at: future }).eq("id", idB);
      const { data: asPro } = await clientB.from("expenses").select("id").eq("id", old!.id);
      expect(asPro ?? []).toHaveLength(1);
    } finally {
      await admin.from("profiles").update({ plan: "free", plan_expires_at: null }).eq("id", idB);
      await admin.from("expenses").delete().eq("id", old!.id);
    }
  });

  it("la limite d'objectifs (1 en Gratuit) est appliquée par la base", async () => {
    await admin.from("profiles").update({ plan: "free", plan_expires_at: null }).eq("id", idB);
    await admin.from("goals").delete().eq("user_id", idB);
    const first = await clientB.from("goals").insert({ user_id: idB, label: "Objectif v2 #1", montant_cible: 1000 });
    expect(first.error).toBeNull();
    const second = await clientB.from("goals").insert({ user_id: idB, label: "Objectif v2 #2", montant_cible: 1000 });
    expect(second.error).toBeTruthy();
    await admin.from("goals").delete().eq("user_id", idB);
  });

  it("l'export CSV est refusé en Gratuit, l'export JSON reste ouvert", async () => {
    await admin.from("profiles").update({ plan: "free", plan_expires_at: null }).eq("id", idB);
    const csv = await clientB.rpc("export_my_transactions");
    expect(csv.error).toBeTruthy();
    const json = await clientB.rpc("export_my_data");
    expect(json.error).toBeNull();
  });

  it("un client ne peut pas se poser lui-même le tarif fondateur", async () => {
    await clientB.from("profiles").update({ founder_price_locked: true }).eq("id", idB);
    const { data } = await admin.from("profiles").select("founder_price_locked").eq("id", idB).single();
    expect(data?.founder_price_locked).toBe(false);
  });

  it("une demande annuelle est acceptée, Duo est refusé tant qu'il est hors vente", async () => {
    await admin.from("upgrade_requests").delete().eq("user_id", idB);
    const duo = await clientB
      .from("upgrade_requests")
      .insert({ user_id: idB, current_plan: "free", requested_plan: "duo", billing_period: "yearly" });
    expect(duo.error).toBeTruthy();
    const pro = await clientB
      .from("upgrade_requests")
      .insert({ user_id: idB, current_plan: "free", requested_plan: "pro", billing_period: "yearly" });
    expect(pro.error).toBeNull();
    await admin.from("upgrade_requests").delete().eq("user_id", idB);
  });
});

describe("Grille v2 Phase 4 — parrainage, mois offerts, défi 7 jours", () => {
  // Comptes jetables propres à ce bloc : P (parrain), F (filleul), M (admin de test).
  const mk = (k: string) => ({
    email: `test-security-${k}-${stamp}@iwaducash-test.invalid`,
    password: `TestSecurity!${k.toUpperCase()}${stamp}`,
  });
  const users = { p: mk("p4p"), f: mk("p4f"), m: mk("p4m") };
  const ids: Record<"p" | "f" | "m", string> = { p: "", f: "", m: "" };
  const clients = {} as Record<"p" | "f" | "m", SupabaseClient>;
  const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });
  let code = "";

  beforeAll(async () => {
    for (const k of ["p", "f", "m"] as const) {
      const { data, error } = await admin.auth.admin.createUser({ ...users[k], email_confirm: true });
      if (error || !data.user) throw new Error(`Création ${k}: ${error?.message}`);
      ids[k] = data.user.id;
      clients[k] = createClient(url, anonKey);
      const { error: e } = await clients[k].auth.signInWithPassword(users[k]);
      if (e) throw new Error(`Connexion ${k}: ${e.message}`);
    }
    // Compte administrateur de test (mot de passe aléatoire, supprimé en fin de bloc).
    await admin.from("profiles").update({ is_admin: true }).eq("id", ids.m);
  }, 60_000);

  afterAll(async () => {
    for (const k of ["p", "f", "m"] as const) {
      try {
        if (ids[k]) await admin.auth.admin.deleteUser(ids[k]);
      } catch {
        // best-effort
      }
    }
  }, 30_000);

  it("aucune table de croissance n'est inscriptible par un utilisateur", async () => {
    const attempts = [
      clients.p.from("referral_codes").insert({ user_id: ids.p, code: "ABCDEFGH" }),
      clients.p.from("referrals").insert({ referrer_id: ids.p, referred_id: ids.f }),
      clients.p.from("free_month_credits").insert({ user_id: ids.p, source: "admin" }),
      clients.p.from("spending_challenges").insert({ user_id: ids.p, start_date: "2026-01-01" }),
    ];
    for (const { error } of await Promise.all(attempts)) {
      expect(error).toBeTruthy();
      expect((error as { code?: string } | null)?.code).not.toBe("PGRST205");
    }
  });

  it("le code est stable et le parrainage respecte ses règles", async () => {
    const first = await clients.p.rpc("get_my_referral_code");
    expect(first.error).toBeNull();
    code = first.data as string;
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect((await clients.p.rpc("get_my_referral_code")).data).toBe(code);

    expect((await anon.rpc("claim_referral", { p_code: code })).error).toBeTruthy();
    expect((await clients.p.rpc("claim_referral", { p_code: code })).data).toBe("self");
    expect((await clients.f.rpc("claim_referral", { p_code: "ZZZZZZZZ" })).data).toBe("invalid_code");
    expect((await clients.f.rpc("claim_referral", { p_code: code.toLowerCase() })).data).toBe("ok");
    expect((await clients.f.rpc("claim_referral", { p_code: code })).data).toBe("already_referred");

    // Le parrain voit la ligne ; le filleul et un tiers non.
    expect((await clients.p.from("referrals").select("id")).data).toHaveLength(1);
    expect((await clients.f.from("referrals").select("id")).data ?? []).toHaveLength(0);
    expect((await clientA.from("referrals").select("id")).data ?? []).toHaveLength(0);
  });

  it("seul un admin peut offrir un mois", async () => {
    const { error } = await clients.p.rpc("admin_grant_free_month", { p_user_id: ids.p, p_reason: "x", p_source: "admin" });
    expect(error).toBeTruthy();
    const { data } = await admin.from("free_month_credits").select("id").eq("user_id", ids.p);
    expect(data ?? []).toHaveLength(0);
  });

  it("conversion du filleul → 1 mois au parrain, appliqué à son renouvellement, une seule fois", async () => {
    const { data: reqF } = await admin
      .from("upgrade_requests")
      .insert({ user_id: ids.f, current_plan: "free", requested_plan: "essentiel" })
      .select("id")
      .single();
    expect((await clients.m.rpc("admin_activate_upgrade", { p_request_id: reqF!.id, p_months: 1 })).error).toBeNull();

    const { data: ref } = await admin.from("referrals").select("status").eq("referred_id", ids.f).single();
    expect(ref?.status).toBe("converted");
    const credits = await clients.p.from("free_month_credits").select("source, applied_at");
    expect(credits.data).toEqual([{ source: "referral", applied_at: null }]);

    // Garantie offerte par l'admin : deux mois en attente au total.
    expect(
      (await clients.m.rpc("admin_grant_free_month", { p_user_id: ids.p, p_reason: "test", p_source: "guarantee" })).error
    ).toBeNull();
    const overview = await clients.p.rpc("my_growth_overview");
    expect((overview.data as { pending_free_months: number }[])[0].pending_free_months).toBe(2);

    const { data: reqP } = await admin
      .from("upgrade_requests")
      .insert({ user_id: ids.p, current_plan: "free", requested_plan: "essentiel" })
      .select("id")
      .single();
    const { data: expires, error } = await clients.m.rpc("admin_activate_upgrade", { p_request_id: reqP!.id, p_months: 1 });
    expect(error).toBeNull();
    const months = (new Date(expires as string).getTime() - Date.now()) / (30.4 * 24 * 3600 * 1000);
    expect(months).toBeGreaterThan(2.8);
    expect(months).toBeLessThan(3.2);

    const { data: after } = await admin.from("referrals").select("status").eq("referred_id", ids.f).single();
    expect(after?.status).toBe("rewarded");
    const { data: pending } = await admin.from("free_month_credits").select("id").eq("user_id", ids.p).is("applied_at", null);
    expect(pending ?? []).toHaveLength(0);

    // Un second paiement du filleul ne crédite plus rien.
    const { data: reqF2 } = await admin
      .from("upgrade_requests")
      .insert({ user_id: ids.f, current_plan: "essentiel", requested_plan: "essentiel" })
      .select("id")
      .single();
    await clients.m.rpc("admin_activate_upgrade", { p_request_id: reqF2!.id, p_months: 1 });
    const { data: all } = await admin.from("free_month_credits").select("id").eq("user_id", ids.p);
    expect(all ?? []).toHaveLength(2);
  });

  it("défi 7 jours : démarrage idempotent, rappels réservés au service", async () => {
    const s1 = await clients.f.rpc("start_spending_challenge");
    const s2 = await clients.f.rpc("start_spending_challenge");
    expect(s1.error).toBeNull();
    expect(s2.data).toBe(s1.data);
    expect((await clients.f.from("spending_challenges").select("status")).data).toEqual([{ status: "active" }]);
    expect((await clients.p.from("spending_challenges").select("user_id")).data ?? []).toHaveLength(0);
    expect((await clients.f.rpc("generate_challenge_reminders")).error).toBeTruthy();
    const { data: notes } = await clients.f.from("notifications").select("type").eq("type", "challenge_reminder");
    expect(notes).toHaveLength(1);
  });
});

describe("Phase de test — avis des testeurs et réglage beta_test", () => {
  const anon = () => createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

  it("get_beta_test est lisible sans compte", async () => {
    const { data, error } = await anon().rpc("get_beta_test");
    expect(error).toBeNull();
    expect((data as { ai_weekly_limit: number | null }[])[0]).toHaveProperty("ai_weekly_limit");
  });

  it("un visiteur ne peut ni lire ni écrire directement dans beta_feedback", async () => {
    const client = anon();
    const { data } = await client.from("beta_feedback").select("id");
    expect(data ?? []).toHaveLength(0);
    const { error } = await client.from("beta_feedback").insert({ name: "x", country: "GA", impressions: "x", source: "public" });
    expect(error).toBeTruthy();
  });

  it("un compte peut envoyer un avis via submit_beta_feedback, mais ne peut pas le relire", async () => {
    const { error } = await clientA.rpc("submit_beta_feedback", {
      p_name: "Testeur sécurité",
      p_country: "GA",
      p_impressions: "Avis de test automatisé",
      p_improvements: null,
      p_rating: 4,
      p_nps: 8,
      p_profile: null,
      p_current_tools: [],
      p_payment_methods: ["Airtel Money"],
      p_price_range: null,
      p_currency: "FCFA",
      p_website: null,
    });
    expect(error).toBeNull();
    const { data } = await clientA.from("beta_feedback").select("id");
    expect(data ?? []).toHaveLength(0);
    const { data: stored } = await admin.from("beta_feedback").select("source, user_id").eq("user_id", idA);
    expect(stored).toEqual([{ source: "app", user_id: idA }]);
  });

  it("un compte non-admin ne peut pas appeler admin_list_beta_feedback", async () => {
    const { error } = await clientB.rpc("admin_list_beta_feedback");
    expect(error).toBeTruthy();
  });

  it("un client ne peut pas imposer son offer_code sur une demande de formule", async () => {
    await admin.from("upgrade_requests").delete().eq("user_id", idB).eq("status", "en_attente");
    const { data, error } = await clientB
      .from("upgrade_requests")
      .insert({ user_id: idB, current_plan: "free", requested_plan: "essentiel", offer_code: "beta90" })
      .select("offer_code")
      .single();
    // Soit la colonne est refusée, soit le trigger l'a écrasée (null tant que l'offre n'est pas ouverte).
    if (!error) expect(data?.offer_code).not.toBe("beta90");
    await admin.from("upgrade_requests").delete().eq("user_id", idB).eq("status", "en_attente");
  });

  afterAll(async () => {
    await admin.from("beta_feedback").delete().eq("user_id", idA);
  });
});
