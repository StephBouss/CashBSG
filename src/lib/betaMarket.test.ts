import { describe, expect, it } from "vitest";
import { marketCountry, MARKET_COUNTRIES, niceRound, paymentMethods, PRICE_NONE, priceRanges, priceSteps } from "./betaMarket";

describe("marketCountry", () => {
  it("Gabon : FCFA, Airtel et Moov", () => {
    const ga = marketCountry("GA");
    expect(ga.currency).toBe("FCFA");
    expect(ga.mobileMoney).toEqual(["Airtel Money", "Moov Money"]);
  });
  it("France : euro, sans Mobile Money", () => {
    const fr = marketCountry("FR");
    expect(fr.currency).toBe("EUR");
    expect(fr.mobileMoney).toEqual([]);
  });
  it("pays inconnu : retombe sur « Autre » en dollars", () => {
    expect(marketCountry("ZZ").code).toBe("OTHER");
    expect(marketCountry("ZZ").currency).toBe("USD");
  });
});

describe("paymentMethods", () => {
  it("Mobile Money local d'abord, puis carte, PayPal et virement", () => {
    expect(paymentMethods("SN")).toEqual(["Wave", "Orange Money", "Free Money", "Carte bancaire", "PayPal", "Virement bancaire"]);
    expect(paymentMethods("FR")).toEqual(["Carte bancaire", "PayPal", "Virement bancaire"]);
  });
});

describe("priceRanges", () => {
  it("FCFA : tranches calées sur la grille réelle", () => {
    expect(priceRanges("FCFA")).toEqual([
      "Moins de 1 000 FCFA",
      "1 000 à 2 500 FCFA",
      "2 500 à 5 000 FCFA",
      "5 000 à 10 000 FCFA",
      "Plus de 10 000 FCFA",
      PRICE_NONE,
    ]);
  });
  it("euro : 2, 5, 10 et 15 €", () => {
    expect(priceSteps("EUR")).toEqual([2, 5, 10, 15]);
  });
  it("chaque devise a 4 paliers strictement croissants", () => {
    for (const c of MARKET_COUNTRIES) {
      const s = priceSteps(c.currency);
      expect(s).toHaveLength(4);
      for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]);
    }
  });
});

describe("niceRound", () => {
  it("arrondit vers un montant lisible", () => {
    expect(niceRound(3400)).toBe(3000);
    expect(niceRound(16.5)).toBe(15);
    expect(niceRound(0)).toBe(0);
  });
});
