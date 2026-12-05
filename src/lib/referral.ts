/**
 * Parrainage côté navigateur : le code `?ref=` est mémorisé dès l'arrivée
 * (landing, inscription), puis transmis à claim_referral() une fois le
 * compte connecté. La base reste seule juge (code valide, compte récent,
 * jamais payant, un seul parrain).
 */
const STORAGE_KEY = "iwadu_pending_referral";
// Au-delà, le lien est considéré comme oublié (la base refuse de toute façon
// un compte créé il y a plus de 7 jours).
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Codes générés par get_my_referral_code() : 8 caractères, sans 0/O/1/I. */
export function normalizeReferralCode(raw: string | null | undefined): string | null {
  const code = (raw ?? "").trim().toUpperCase();
  return /^[A-HJ-NP-Z2-9]{8}$/.test(code) ? code : null;
}

export function captureReferralFromSearch(search: string, storage: Storage = window.localStorage, now = Date.now()) {
  const code = normalizeReferralCode(new URLSearchParams(search).get("ref"));
  if (!code) return null;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify({ code, at: now }));
  } catch {
    // Stockage indisponible (navigation privée stricte) : tant pis.
  }
  return code;
}

export function readPendingReferral(storage: Storage = window.localStorage, now = Date.now()): string | null {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const { code, at } = JSON.parse(raw) as { code?: string; at?: number };
    if (typeof at !== "number" || now - at > MAX_AGE_MS) {
      storage.removeItem(STORAGE_KEY);
      return null;
    }
    return normalizeReferralCode(code);
  } catch {
    return null;
  }
}

export function clearPendingReferral(storage: Storage = window.localStorage) {
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // ignoré
  }
}

export function referralLink(code: string, origin: string = window.location.origin) {
  return `${origin}/signup?ref=${encodeURIComponent(code)}`;
}

export type ClaimResult =
  | "ok"
  | "invalid_code"
  | "self"
  | "already_referred"
  | "too_late"
  | "already_paid"
  | "cross_referral";
