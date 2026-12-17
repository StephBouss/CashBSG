// Outils serveur des fonctions saspay-* (Deno). La clé API n'est lue qu'ici,
// côté serveur, et n'est jamais journalisée ni renvoyée au client.

import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  decimalOrNull,
  saspayBaseUrl,
  saspayErrorMessage,
  sessionState,
  transactionMatches,
  unwrapSaspay,
  type CheckoutStatus,
  type PaymentState,
  type VerifiedTransaction,
} from "./saspay.ts";
import { buildPaymentEmail } from "./paymentEmail.ts";

export const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
export const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const DEFAULT_DEV_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"];

export function corsHeaders(req: Request): Record<string, string> {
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

export function json(body: unknown, status: number, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

export function adminClient(): SupabaseClient {
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
}

/** Utilisateur authentifié de la requête, ou null. */
export async function callerUser(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return null;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { headers: { Authorization: authHeader } } });
  const {
    data: { user },
  } = await client.auth.getUser();
  return user;
}

export class SaspayError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Appel authentifié à l'API SasPay ; lève SaspayError si la réponse n'est pas 2xx. */
export async function saspay<T = Record<string, unknown>>(
  path: string,
  init: { method?: string; body?: unknown } = {}
): Promise<T> {
  const apiKey = Deno.env.get("SASPAY_API_KEY");
  if (!apiKey) throw new SaspayError("SASPAY_API_KEY manquante.", 500);
  const res = await fetch(`${saspayBaseUrl(apiKey, Deno.env.get("SASPAY_API_URL"))}${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new SaspayError(saspayErrorMessage(body), res.status);
  return unwrapSaspay<T>(body);
}

export interface PaymentRow {
  id: string;
  user_id: string;
  plan: string;
  amount_xaf: number;
  currency: string;
  status: PaymentState;
  provider_session_id: string | null;
  plan_expires_at: string | null;
}

export const PAYMENT_COLUMNS = "id, user_id, plan, amount_xaf, currency, status, provider_session_id, plan_expires_at";

/**
 * Relit l'état réel d'un paiement chez SasPay et l'applique : active la
 * formule (une seule fois) si la session est payée et la transaction
 * vérifiée, marque expiré/annulé, sinon laisse en attente. Ne se fie jamais
 * à une redirection ni à un webhook seul.
 */
export async function reconcilePayment(admin: SupabaseClient, payment: PaymentRow): Promise<PaymentRow> {
  if (payment.status === "paid" || !payment.provider_session_id) return payment;

  const status = await saspay<CheckoutStatus>(`/checkout-sessions/${encodeURIComponent(payment.provider_session_id)}/status/`);
  const state = sessionState(status);

  if (state === "paid") {
    const tx = await saspay<VerifiedTransaction>(`/payments/${encodeURIComponent(status.transaction_id!)}/verify/`);
    if (!transactionMatches(tx, payment.amount_xaf, payment.currency)) {
      console.error(`saspay: transaction non conforme pour le paiement ${payment.id}`);
      return payment;
    }
    const { data: expires, error } = await admin.rpc("mark_payment_paid", {
      p_payment_id: payment.id,
      p_transaction_id: status.transaction_id,
      p_charged: decimalOrNull(tx.debited_amount),
      p_net: decimalOrNull(tx.net_amount),
      p_currency: tx.currency ?? payment.currency,
    });
    if (error) throw error;
    // L'email ne doit jamais faire échouer la confirmation du paiement.
    await sendPaymentReceipt(admin, payment, expires as string).catch((err) =>
      console.error(`saspay: email de confirmation non envoyé (${payment.id})`, err instanceof Error ? err.message : ""),
    );
    return { ...payment, status: "paid", plan_expires_at: expires as string };
  }

  if (state !== "pending" && payment.status !== state) {
    await admin
      .from("payments")
      .update({ status: state, updated_at: new Date().toISOString() })
      .eq("id", payment.id)
      .eq("status", payment.status);
    return { ...payment, status: state };
  }
  return payment;
}

/**
 * Email de confirmation après un paiement réussi (Resend). Envoyé une seule
 * fois : la ligne est « réservée » (receipt_email_sent_at) avant l'envoi, et
 * libérée si Resend refuse, pour qu'un prochain passage réessaie.
 * Secrets : RESEND_API_KEY, EMAIL_FROM (ex. « Iwadu Cash <paiement@domaine> »).
 * Sans eux, rien n'est envoyé (le paiement reste confirmé).
 */
async function sendPaymentReceipt(admin: SupabaseClient, payment: PaymentRow, expiresAt: string | null) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  const from = Deno.env.get("EMAIL_FROM");
  if (!apiKey || !from) {
    console.warn("saspay: RESEND_API_KEY ou EMAIL_FROM manquant, email de confirmation ignoré");
    return;
  }

  const { data: claimed } = await admin
    .from("payments")
    .update({ receipt_email_sent_at: new Date().toISOString() })
    .eq("id", payment.id)
    .is("receipt_email_sent_at", null)
    .select("id")
    .maybeSingle();
  if (!claimed) return; // déjà envoyé (ou en cours) par un autre passage

  const release = () =>
    admin.from("payments").update({ receipt_email_sent_at: null }).eq("id", payment.id);

  const { data: userData } = await admin.auth.admin.getUserById(payment.user_id);
  const email = userData?.user?.email;
  if (!email) {
    await release();
    return;
  }
  const [{ data: profile }, { data: entry }] = await Promise.all([
    admin.from("profiles").select("nom").eq("id", payment.user_id).maybeSingle(),
    admin.from("plan_catalog").select("label").eq("plan", payment.plan).maybeSingle(),
  ]);

  const appUrl = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/, "");
  const message = buildPaymentEmail({
    planLabel: (entry?.label as string | undefined) ?? payment.plan,
    amountXaf: payment.amount_xaf,
    expiresAt,
    appUrl,
    name: ((profile?.nom as string | null) ?? "").trim() || null,
  });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `payment-receipt-${payment.id}`,
    },
    body: JSON.stringify({ from, to: [email], subject: message.subject, html: message.html, text: message.text }),
  });
  if (!res.ok) {
    await release();
    throw new Error(`Resend a refusé l'envoi (${res.status})`);
  }
}
