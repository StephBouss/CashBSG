import { describe, expect, it } from "vitest";
import { captureReferralFromSearch, clearPendingReferral, normalizeReferralCode, readPendingReferral, referralLink } from "./referral";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("parrainage (navigateur)", () => {
  it("normalise et valide le code", () => {
    expect(normalizeReferralCode(" abcd2345 ")).toBe("ABCD2345");
    expect(normalizeReferralCode("ABCD0123")).toBeNull(); // 0 et 1 exclus
    expect(normalizeReferralCode("ABC")).toBeNull();
    expect(normalizeReferralCode(null)).toBeNull();
  });

  it("mémorise ?ref= puis le relit, et l'oublie après 30 jours", () => {
    const s = memoryStorage();
    expect(captureReferralFromSearch("?ref=wxyz6789&utm=x", s, 1000)).toBe("WXYZ6789");
    expect(readPendingReferral(s, 2000)).toBe("WXYZ6789");
    expect(readPendingReferral(s, 1000 + 31 * 24 * 3600 * 1000)).toBeNull();
    expect(s.length).toBe(0);
  });

  it("ignore un lien sans code valide et sait l'effacer", () => {
    const s = memoryStorage();
    expect(captureReferralFromSearch("?ref=<script>", s)).toBeNull();
    expect(readPendingReferral(s)).toBeNull();
    captureReferralFromSearch("?ref=WXYZ6789", s);
    clearPendingReferral(s);
    expect(readPendingReferral(s)).toBeNull();
  });

  it("construit le lien d'inscription", () => {
    expect(referralLink("WXYZ6789", "https://cash-bsg.vercel.app")).toBe("https://cash-bsg.vercel.app/signup?ref=WXYZ6789");
  });
});
