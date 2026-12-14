import { describe, expect, it } from "vitest";
import { buildMarketStudy, feedbackToCsv, npsScore, type BetaFeedback } from "./betaMarketStudy";

function fb(partial: Partial<BetaFeedback>): BetaFeedback {
  return {
    id: crypto.randomUUID(),
    createdAt: "2026-12-20T10:00:00Z",
    userId: null,
    source: "public",
    name: "Testeur",
    country: "GA",
    impressions: "Bien",
    improvements: null,
    rating: null,
    nps: null,
    profile: null,
    currentTools: [],
    paymentMethods: [],
    priceRange: null,
    currency: "FCFA",
    ...partial,
  };
}

describe("npsScore", () => {
  it("promoteurs moins détracteurs, en %", () => {
    expect(npsScore([10, 9, 8, 3])).toBe(25);
    expect(npsScore([])).toBeNull();
  });
});

describe("buildMarketStudy", () => {
  it("vide sans réponse", () => {
    expect(buildMarketStudy([])).toEqual([]);
  });

  it("synthèse globale puis par pays, le plus de réponses d'abord", () => {
    const rows = [
      fb({ country: "GA", rating: 5, nps: 10, priceRange: "1 000 à 2 500 FCFA", paymentMethods: ["Airtel Money", "Moov Money"] }),
      fb({ country: "GA", rating: 4, nps: 6, priceRange: "1 000 à 2 500 FCFA", paymentMethods: ["Airtel Money"] }),
      fb({ country: "FR", rating: 3, priceRange: "2 à 5 EUR", paymentMethods: ["Carte bancaire"], currency: "EUR" }),
    ];
    const study = buildMarketStudy(rows);
    expect(study.map((s) => s.country)).toEqual(["ALL", "GA", "FR"]);

    const ga = study[1];
    expect(ga.responses).toBe(2);
    expect(ga.avgRating).toBe(4.5);
    expect(ga.nps).toBe(0);
    expect(ga.priceRanges).toEqual([{ label: "1 000 à 2 500 FCFA", count: 2 }]);
    expect(ga.paymentMethods).toEqual([
      { label: "Airtel Money", count: 2 },
      { label: "Moov Money", count: 1 },
    ]);

    expect(study[0].responses).toBe(3);
    expect(study[2].nps).toBeNull();
  });
});

describe("feedbackToCsv", () => {
  it("échappe les guillemets, points-virgules et retours à la ligne", () => {
    const csv = feedbackToCsv([fb({ name: 'Ada "A"', impressions: "Super; vraiment\nbien", paymentMethods: ["Wave", "PayPal"] })]);
    const [header, line] = csv.split("\r\n");
    expect(header.startsWith("Date;Source;Nom;Pays")).toBe(true);
    expect(line).toContain('"Ada ""A"""');
    expect(line).toContain('"Super; vraiment\nbien"');
    expect(line).toContain("Wave, PayPal");
  });
});
