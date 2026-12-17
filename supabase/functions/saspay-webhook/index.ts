// Edge Function : webhook SasPay (sans JWT, cf. config.toml).
// La signature (HMAC SHA-256 de `${timestamp}.${corps brut}`) et l'âge
// (5 minutes) sont vérifiés avant toute lecture du contenu.
//
// Les événements transaction.* ne portent ni la session de checkout ni nos
// métadonnées : ils servent de signal, et l'état réel de chaque paiement en
// attente est relu chez SasPay (reconcilePayment), ce qui rend le traitement
// idempotent même si un événement est livré plusieurs fois.

import { verifyWebhookSignature } from "../_shared/saspay.ts";
import { adminClient, json, PAYMENT_COLUMNS, reconcilePayment, type PaymentRow } from "../_shared/saspayServer.ts";

// Les sessions expirent après 2 h : au-delà de 3 jours, plus rien à rapprocher.
const LOOKBACK_MS = 3 * 24 * 60 * 60 * 1000;
const MAX_PER_EVENT = 25;

Deno.serve(async (req) => {
  // Vérification de joignabilité par SasPay à la création du webhook :
  // réponse neutre, rien n'est lu ni traité.
  if (req.method === "GET" || req.method === "HEAD") return json({ ok: true }, 200);
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  const secret = Deno.env.get("SASPAY_WEBHOOK_SECRET");
  if (!secret) {
    console.error("saspay-webhook: SASPAY_WEBHOOK_SECRET manquant");
    return json({ error: "Non configuré." }, 500);
  }

  const rawBody = await req.text();
  const valid = await verifyWebhookSignature({
    rawBody,
    signature: req.headers.get("X-Webhook-Signature"),
    timestamp: req.headers.get("X-Webhook-Timestamp"),
    secret,
  });
  if (!valid) return json({ error: "Signature invalide." }, 401);

  let event = "";
  try {
    event = String(JSON.parse(rawBody)?.event ?? "");
  } catch {
    return json({ error: "Corps invalide." }, 400);
  }

  if (!event.startsWith("transaction.")) return json({ ok: true, ignored: event }, 200);

  const admin = adminClient();
  const { data: pending, error } = await admin
    .from("payments")
    .select(PAYMENT_COLUMNS)
    .eq("status", "pending")
    .not("provider_session_id", "is", null)
    .gte("created_at", new Date(Date.now() - LOOKBACK_MS).toISOString())
    .order("created_at", { ascending: false })
    .limit(MAX_PER_EVENT)
    .returns<PaymentRow[]>();
  if (error) {
    console.error("saspay-webhook: lecture des paiements", error.code);
    return json({ error: "Erreur interne." }, 500);
  }

  let paid = 0;
  for (const payment of pending ?? []) {
    try {
      if ((await reconcilePayment(admin, payment)).status === "paid") paid++;
    } catch (err) {
      console.error(`saspay-webhook: paiement ${payment.id} non vérifié`, err instanceof Error ? err.message : "");
    }
  }
  return json({ ok: true, checked: pending?.length ?? 0, paid }, 200);
});
