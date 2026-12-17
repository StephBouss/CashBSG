import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  SASPAY_LIVE_URL,
  SASPAY_SANDBOX_URL,
  decimalOrNull,
  saspayBaseUrl,
  saspayErrorMessage,
  sessionState,
  toDecimalAmount,
  transactionMatches,
  unwrapSaspay,
  verifyWebhookSignature,
} from "../../supabase/functions/_shared/saspay";

describe("saspayBaseUrl", () => {
  it("une clé de test vise toujours le bac à sable", () => {
    expect(saspayBaseUrl("sk_test_abc")).toBe(SASPAY_SANDBOX_URL);
  });
  it("une clé live vise la production", () => {
    expect(saspayBaseUrl("sk_live_abc")).toBe(SASPAY_LIVE_URL);
  });
  it("une URL explicite l'emporte, sans / final", () => {
    expect(saspayBaseUrl("sk_live_abc", "https://x.test/api/v1/")).toBe("https://x.test/api/v1");
  });
});

describe("toDecimalAmount", () => {
  it("écrit une chaîne décimale", () => {
    expect(toDecimalAmount(2500)).toBe("2500.00");
  });
  it("refuse un montant non entier ou nul", () => {
    expect(() => toDecimalAmount(0)).toThrow();
    expect(() => toDecimalAmount(12.5)).toThrow();
  });
});

describe("unwrapSaspay", () => {
  it("lit l'enveloppe { success, data }", () => {
    expect(unwrapSaspay({ success: true, data: { id: "a" }, code: 200 })).toEqual({ id: "a" });
  });
  it("accepte un objet à plat", () => {
    expect(unwrapSaspay({ id: "a" })).toEqual({ id: "a" });
  });
});

describe("saspayErrorMessage", () => {
  it("message métier", () => {
    expect(saspayErrorMessage({ success: false, error: { message: "Solde insuffisant", code: "x" } })).toBe(
      "Solde insuffisant"
    );
  });
  it("erreur de validation par champ", () => {
    expect(saspayErrorMessage({ amount: ["Ce champ est requis."] })).toBe("amount : Ce champ est requis.");
  });
});

describe("sessionState", () => {
  it("payée seulement si session PAID et transaction SUCCESS", () => {
    expect(sessionState({ status: "PAID", transaction_status: "SUCCESS", transaction_id: "t" })).toBe("paid");
    expect(sessionState({ status: "PAID", transaction_status: "PENDING", transaction_id: "t" })).toBe("pending");
    expect(sessionState({ status: "PAID", transaction_status: "SUCCESS", transaction_id: null })).toBe("pending");
  });
  it("un échec de transaction laisse la session ouverte", () => {
    expect(sessionState({ status: "PENDING", transaction_status: "FAILED", transaction_id: "t" })).toBe("pending");
  });
  it("expirée et annulée sont terminales", () => {
    expect(sessionState({ status: "EXPIRED" })).toBe("expired");
    expect(sessionState({ status: "CANCELLED" })).toBe("cancelled");
  });
  it("statut inconnu = attente", () => {
    expect(sessionState({ status: "QUELQUE_CHOSE" })).toBe("pending");
  });
});

describe("transactionMatches", () => {
  const ok = { status: "SUCCESS", currency: "XAF", requested_amount: "2500.00" };
  it("accepte la bonne transaction", () => {
    expect(transactionMatches(ok, 2500)).toBe(true);
  });
  it("refuse un autre montant, une autre devise ou un statut non réussi", () => {
    expect(transactionMatches({ ...ok, requested_amount: "100.00" }, 2500)).toBe(false);
    expect(transactionMatches({ ...ok, currency: "XOF" }, 2500)).toBe(false);
    expect(transactionMatches({ ...ok, status: "PENDING" }, 2500)).toBe(false);
  });
});

describe("decimalOrNull", () => {
  it("lit un décimal ou renvoie null", () => {
    expect(decimalOrNull("2537.50")).toBe(2537.5);
    expect(decimalOrNull(undefined)).toBeNull();
    expect(decimalOrNull("abc")).toBeNull();
  });
});

describe("verifyWebhookSignature", () => {
  const secret = "whsec_test";
  const rawBody = '{"event":"transaction.success","data":{"id":"t1"}}';
  const now = 1_800_000_000;
  const sign = (ts: number, body = rawBody) => createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");

  it("accepte une signature valide et récente", async () => {
    const ok = await verifyWebhookSignature({ rawBody, signature: sign(now), timestamp: String(now), secret, nowSeconds: now });
    expect(ok).toBe(true);
  });
  it("refuse un corps modifié", async () => {
    const ok = await verifyWebhookSignature({
      rawBody: rawBody.replace("t1", "t2"),
      signature: sign(now),
      timestamp: String(now),
      secret,
      nowSeconds: now,
    });
    expect(ok).toBe(false);
  });
  it("refuse un horodatage trop ancien (rejeu)", async () => {
    const old = now - 301;
    const ok = await verifyWebhookSignature({ rawBody, signature: sign(old), timestamp: String(old), secret, nowSeconds: now });
    expect(ok).toBe(false);
  });
  it("refuse un mauvais secret ou des en-têtes manquants", async () => {
    expect(
      await verifyWebhookSignature({ rawBody, signature: sign(now), timestamp: String(now), secret: "autre", nowSeconds: now })
    ).toBe(false);
    expect(await verifyWebhookSignature({ rawBody, signature: null, timestamp: String(now), secret, nowSeconds: now })).toBe(false);
  });
});
