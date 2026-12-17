// Edge Function : démarre un paiement SasPay (checkout hébergé).
// Entrée : { plan, period }. Le prix est recalculé côté base
// (prepare_payment) : le client ne fournit jamais de montant.
// Sortie : { paymentId, checkoutUrl } ; le front redirige vers checkoutUrl.

import { toDecimalAmount } from "../_shared/saspay.ts";
import { adminClient, callerUser, corsHeaders, json, saspay, SaspayError } from "../_shared/saspayServer.ts";

const PLANS = new Set(["start", "essentiel", "pro", "duo"]);
const PERIODS = new Set(["monthly", "yearly"]);
// Une session non payée expire : le prix d'une session ne reste pas figé.
const SESSION_TTL_MS = 2 * 60 * 60 * 1000;

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405, cors);

  const user = await callerUser(req);
  if (!user) return json({ error: "Non authentifié." }, 401, cors);
  if (!user.email) return json({ error: "Une adresse email est nécessaire pour payer." }, 400, cors);

  const appUrl = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
  if (!appUrl.startsWith("https://") && !appUrl.startsWith("http://localhost")) {
    console.error("saspay-checkout: APP_URL manquante ou invalide");
    return json({ error: "Le paiement en ligne n'est pas configuré." }, 500, cors);
  }

  const { plan, period } = await req.json().catch(() => ({}));
  if (!PLANS.has(plan) || !PERIODS.has(period)) return json({ error: "Formule ou période invalide." }, 400, cors);

  const admin = adminClient();

  const { data: payment, error: prepError } = await admin.rpc("prepare_payment", {
    p_user_id: user.id,
    p_plan: plan,
    p_period: period,
  });
  if (prepError || !payment) {
    // Messages métier de prepare_payment (phase de test, formule indisponible…).
    const expected = prepError?.code === "P0001" || prepError?.code === "22023";
    if (!expected) console.error("saspay-checkout: prepare_payment", prepError?.code);
    return json({ error: expected ? prepError!.message : "Impossible de préparer le paiement." }, 400, cors);
  }

  const { data: profile } = await admin.from("profiles").select("nom, pays").eq("id", user.id).maybeSingle();
  const country = typeof profile?.pays === "string" && /^[A-Z]{2}$/.test(profile.pays) ? profile.pays : undefined;
  const name = (profile?.nom as string | null)?.trim() || user.email.split("@")[0];

  try {
    const session = await saspay<{ id: string; checkout_url: string }>("/checkout-sessions/", {
      method: "POST",
      body: {
        amount: toDecimalAmount(payment.amount_xaf),
        currency: "XAF",
        ...(country ? { country } : {}),
        customer_email: user.email,
        customer_name: name,
        description: `Iwadu Cash — formule ${plan} (${period === "yearly" ? "12 mois" : "1 mois"})`,
        return_url: `${appUrl}/app/paiement/retour?paiement=${payment.id}`,
        metadata: { payment_id: payment.id },
        // Les frais SasPay s'ajoutent au prix : Iwadu reçoit le prix de l'offre.
        fee_charge_mode: "ADD_ON",
        expires_at: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
      },
    });
    if (!session?.id || !session?.checkout_url) throw new SaspayError("Réponse SasPay incomplète.", 502);

    await admin
      .from("payments")
      .update({ provider_session_id: session.id, checkout_url: session.checkout_url, updated_at: new Date().toISOString() })
      .eq("id", payment.id);

    return json({ paymentId: payment.id, checkoutUrl: session.checkout_url }, 200, cors);
  } catch (err) {
    const status = err instanceof SaspayError ? err.status : 0;
    console.error(`saspay-checkout: création de session refusée (${status})`, err instanceof Error ? err.message : "");
    await admin.from("payments").update({ status: "failed", updated_at: new Date().toISOString() }).eq("id", payment.id);
    return json({ error: "Le paiement n'a pas pu démarrer. Réessayez dans un instant." }, 502, cors);
  }
});
