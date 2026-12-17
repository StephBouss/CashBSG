// Edge Function : état d'un paiement au retour de la page SasPay.
// Entrée : { paymentId }. Relit l'état réel chez SasPay (jamais la seule
// redirection) et active la formule si le paiement est vérifié.
// Sortie : { status, plan, expiresAt }.

import { adminClient, callerUser, corsHeaders, json, PAYMENT_COLUMNS, reconcilePayment, type PaymentRow } from "../_shared/saspayServer.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  const cors = corsHeaders(req);
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405, cors);

  const user = await callerUser(req);
  if (!user) return json({ error: "Non authentifié." }, 401, cors);

  const { paymentId } = await req.json().catch(() => ({}));
  if (typeof paymentId !== "string" || !UUID.test(paymentId)) return json({ error: "Paiement invalide." }, 400, cors);

  const admin = adminClient();
  const { data: payment } = await admin
    .from("payments")
    .select(PAYMENT_COLUMNS)
    .eq("id", paymentId)
    .eq("user_id", user.id)
    .maybeSingle<PaymentRow>();
  if (!payment) return json({ error: "Paiement introuvable." }, 404, cors);

  try {
    const result = await reconcilePayment(admin, payment);
    return json({ status: result.status, plan: result.plan, expiresAt: result.plan_expires_at }, 200, cors);
  } catch (err) {
    console.error("saspay-confirm: vérification impossible", err instanceof Error ? err.message : "");
    // L'état n'a pas pu être relu : on reste prudent, le webhook prendra le relais.
    return json({ status: payment.status, plan: payment.plan, expiresAt: payment.plan_expires_at }, 200, cors);
  }
});
