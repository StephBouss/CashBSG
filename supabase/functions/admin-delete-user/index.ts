// Edge Function : suppression d'un compte client par un administrateur.
//
// Garde-fous (côté serveur, pas seulement dans l'interface) :
// - l'appelant doit être administrateur (profiles.is_admin) ;
// - impossible de supprimer son propre compte ou celui d'un autre admin ;
// - confirmation explicite : l'email du compte visé doit être ressaisi.
// La suppression est journalisée (account_deletions + admin_audit_log), puis
// le compte est supprimé via l'API Admin GoTrue, ce qui déclenche la cascade
// « on delete » sur toutes les tables métier, comme delete-account.

import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const DEFAULT_DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function buildCorsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  const allowlist = configured.length > 0 ? configured : DEFAULT_DEV_ORIGINS;
  const origin = req.headers.get("Origin") ?? "";
  return {
    "Access-Control-Allow-Origin": allowlist.includes(origin) ? origin : allowlist[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

Deno.serve(async (req) => {
  const cors = buildCorsHeaders(req);
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Non authentifié." }, 401);

    const caller = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: "Non authentifié." }, 401);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: callerProfile } = await admin.from("profiles").select("is_admin").eq("id", user.id).maybeSingle();
    if (!callerProfile?.is_admin) return json({ error: "Accès réservé aux administrateurs." }, 403);

    const { userId, confirmEmail } = await req.json().catch(() => ({}));
    if (typeof userId !== "string" || !UUID_RE.test(userId)) return json({ error: "Compte invalide." }, 400);
    if (userId === user.id) return json({ error: "Vous ne pouvez pas supprimer votre propre compte ici." }, 400);

    const { data: target, error: targetError } = await admin.auth.admin.getUserById(userId);
    if (targetError || !target?.user) return json({ error: "Compte introuvable." }, 404);
    const { data: targetProfile } = await admin.from("profiles").select("is_admin").eq("id", userId).maybeSingle();
    if (targetProfile?.is_admin) return json({ error: "Un compte administrateur ne peut pas être supprimé ici." }, 400);

    const email = target.user.email ?? "";
    if (typeof confirmEmail !== "string" || !email || confirmEmail.trim().toLowerCase() !== email.toLowerCase()) {
      return json({ error: "Confirmation invalide : l'email saisi ne correspond pas au compte." }, 400);
    }

    await admin.from("account_deletions").insert({ user_id: userId, email });
    await admin.from("admin_audit_log").insert({ admin_id: user.id, action: `compte_supprime:${userId}` });

    const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
    if (deleteError) throw deleteError;

    return json({ success: true });
  } catch (err) {
    console.error("admin-delete-user", (err as Error).message);
    return json({ error: "La suppression a échoué. Réessayez dans un instant." }, 500);
  }
});
