// Calculs purs SasPay partagés par les fonctions Edge saspay-* et testés par
// Vitest (src/lib/saspay.test.ts). Aucune API Deno ici : ce fichier doit rester
// importable tel quel des deux côtés (fetch et crypto.subtle sont standard).
//
// Spécification de référence : https://docs.saspay.me/api-reference/openapi.json

export const SASPAY_LIVE_URL = "https://api.saspay.me/api/v1";
export const SASPAY_SANDBOX_URL = "https://sandbox-api.saspay.me/api/v1";

/** Écart maximal toléré entre l'horodatage d'un webhook et notre horloge. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

/**
 * URL de l'API : `SASPAY_API_URL` si fournie, sinon déduite de la clé
 * (sk_live_ → production, tout le reste → bac à sable). Une clé de test ne
 * peut ainsi jamais viser la production par erreur, ni l'inverse.
 */
export function saspayBaseUrl(apiKey: string, override?: string | null): string {
  const custom = override?.trim();
  if (custom) return custom.replace(/\/+$/, "");
  return apiKey.startsWith("sk_live_") ? SASPAY_LIVE_URL : SASPAY_SANDBOX_URL;
}

/** Montant entier en FCFA → chaîne décimale attendue par SasPay ("2500.00"). */
export function toDecimalAmount(amountXaf: number): string {
  if (!Number.isInteger(amountXaf) || amountXaf <= 0) {
    throw new Error(`Montant invalide : ${amountXaf}`);
  }
  return `${amountXaf}.00`;
}

/**
 * Corps d'une réponse SasPay : l'API documente l'enveloppe
 * `{ success, data, code }`, mais certains exemples renvoient l'objet à plat.
 * On accepte les deux formes.
 */
export function unwrapSaspay<T = Record<string, unknown>>(body: unknown): T {
  if (body && typeof body === "object" && "success" in body && "data" in body) {
    return (body as { data: T }).data;
  }
  return body as T;
}

/** Message d'erreur lisible d'une réponse SasPay en échec (jamais la clé). */
export function saspayErrorMessage(body: unknown): string {
  if (!body || typeof body !== "object") return "Erreur SasPay.";
  const b = body as { error?: { message?: unknown }; message?: unknown };
  const msg = b.error?.message ?? b.message;
  if (typeof msg === "string" && msg.trim()) return msg;
  // Erreur de validation : { champ: ["message"] }
  const first = Object.entries(b).find(([, v]) => Array.isArray(v) && typeof v[0] === "string");
  return first ? `${first[0]} : ${(first[1] as string[])[0]}` : "Erreur SasPay.";
}

export type PaymentState = "paid" | "pending" | "failed" | "expired" | "cancelled";

export interface CheckoutStatus {
  status?: string | null;
  transaction_id?: string | null;
  transaction_status?: string | null;
}

/**
 * État d'une session de checkout (GET /checkout-sessions/{id}/status/).
 * Payée seulement si la session est PAID **et** la transaction SUCCESS. Un
 * échec de transaction laisse la session ouverte (le client peut réessayer
 * sur la page SasPay) : on reste en attente. Tout statut inconnu = attente.
 */
export function sessionState(s: CheckoutStatus): PaymentState {
  const session = (s.status ?? "").toUpperCase();
  const tx = (s.transaction_status ?? "").toUpperCase();
  if (session === "PAID" && tx === "SUCCESS" && s.transaction_id) return "paid";
  if (session === "EXPIRED") return "expired";
  if (session === "CANCELLED" || session === "CANCELED") return "cancelled";
  return "pending";
}

export interface VerifiedTransaction {
  status?: string | null;
  currency?: string | null;
  requested_amount?: string | null;
  debited_amount?: string | null;
  net_amount?: string | null;
}

/**
 * Contrôle final avant d'activer (GET /payments/{id}/verify/) : transaction
 * SUCCESS, dans la bonne devise, pour le montant demandé.
 */
export function transactionMatches(tx: VerifiedTransaction, amountXaf: number, currency = "XAF"): boolean {
  if ((tx.status ?? "").toUpperCase() !== "SUCCESS") return false;
  if ((tx.currency ?? "").toUpperCase() !== currency) return false;
  const requested = Number(tx.requested_amount);
  return Number.isFinite(requested) && Math.abs(requested - amountXaf) < 0.005;
}

/** Montant décimal SasPay → nombre, ou null s'il est absent ou illisible. */
export function decimalOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Comparaison à temps constant de deux chaînes (évite les attaques temporelles). */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Signature d'un webhook SasPay : HMAC SHA-256 hexadécimal (minuscules) de
 * `${timestamp}.${corps brut}` avec le signing_secret. Rejette aussi un
 * horodatage écarté de plus de 5 minutes (protection contre le rejeu).
 * Toujours sur le corps BRUT reçu, jamais re-sérialisé.
 */
export async function verifyWebhookSignature(opts: {
  rawBody: string;
  signature: string | null;
  timestamp: string | null;
  secret: string;
  nowSeconds?: number;
}): Promise<boolean> {
  const { rawBody, signature, timestamp, secret } = opts;
  if (!signature || !timestamp || !secret) return false;
  if (!/^\d+$/.test(timestamp)) return false;
  const now = opts.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return false;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(`${timestamp}.${rawBody}`));
  return safeEqual(toHex(mac), signature.trim().toLowerCase());
}
