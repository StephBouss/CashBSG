import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { isSafeCheckoutUrl } from "./usePayment";

describe("isSafeCheckoutUrl", () => {
  it("accepte une page de paiement en https", () => {
    expect(isSafeCheckoutUrl("https://pay.saspay.example/checkout/abc")).toBe(true);
  });

  it("refuse les schémas dangereux ou non chiffrés", () => {
    expect(isSafeCheckoutUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeCheckoutUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeCheckoutUrl("http://pay.example/checkout")).toBe(false);
  });

  it("refuse une valeur absente ou invalide", () => {
    expect(isSafeCheckoutUrl(undefined)).toBe(false);
    expect(isSafeCheckoutUrl("")).toBe(false);
    expect(isSafeCheckoutUrl("pas une url")).toBe(false);
    expect(isSafeCheckoutUrl(42)).toBe(false);
  });
});
