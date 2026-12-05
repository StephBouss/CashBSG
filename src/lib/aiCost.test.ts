import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_OUTPUT_TOKENS,
  aggregateAiCosts,
  challengeDay,
  challengeNextStep,
  challengeWindow,
  currentMonthStartTimestamp,
  currentMonthPeriod,
  freePlanRecommendation,
  previousMonthPeriod,
  DEFAULT_PRICES,
  normalizeUsage,
  quotaExceededMessage,
  readMaxOutputTokens,
  readPrices,
} from "../../supabase/functions/_shared/aiCost.ts";

describe("readPrices", () => {
  it("garde les tarifs par défaut sans secret", () => {
    expect(readPrices(() => undefined)).toEqual(DEFAULT_PRICES);
  });

  it("lit les secrets DEEPSEEK_PRICE_* et ignore les valeurs invalides", () => {
    const env: Record<string, string> = {
      DEEPSEEK_PRICE_INPUT: "0.5",
      DEEPSEEK_PRICE_CACHED_INPUT: "abc",
      DEEPSEEK_PRICE_OUTPUT: "-1",
    };
    expect(readPrices((k) => env[k])).toEqual({
      input: 0.5,
      cachedInput: DEFAULT_PRICES.cachedInput,
      output: DEFAULT_PRICES.output,
    });
  });
});

describe("readMaxOutputTokens", () => {
  it("vaut 700 par défaut et refuse 0 ou une valeur non numérique", () => {
    expect(readMaxOutputTokens(undefined)).toBe(DEFAULT_MAX_OUTPUT_TOKENS);
    expect(readMaxOutputTokens("0")).toBe(DEFAULT_MAX_OUTPUT_TOKENS);
    expect(readMaxOutputTokens("x")).toBe(DEFAULT_MAX_OUTPUT_TOKENS);
    expect(readMaxOutputTokens("512.9")).toBe(512);
  });
});

describe("normalizeUsage", () => {
  const prices = { input: 1, cachedInput: 0.1, output: 2 };

  it("facture le cache au tarif réduit et le reste au tarif plein", () => {
    const u = normalizeUsage(
      { prompt_tokens: 1000, completion_tokens: 500, prompt_cache_hit_tokens: 800, prompt_cache_miss_tokens: 200 },
      prices
    );
    expect(u).toEqual({ promptTokens: 1000, completionTokens: 500, cachedTokens: 800, costUsd: 0.00128 });
  });

  it("déduit les tokens hors cache si l'API ne les détaille pas", () => {
    const u = normalizeUsage({ prompt_tokens: 1_000_000, completion_tokens: 0 }, prices);
    expect(u.cachedTokens).toBe(0);
    expect(u.costUsd).toBe(1);
  });

  it("résiste à un usage absent ou incohérent", () => {
    expect(normalizeUsage(null, prices)).toEqual({ promptTokens: 0, completionTokens: 0, cachedTokens: 0, costUsd: 0 });
    const u = normalizeUsage({ prompt_tokens: 100, prompt_cache_hit_tokens: 500, completion_tokens: -3 }, prices);
    expect(u.cachedTokens).toBe(100);
    expect(u.completionTokens).toBe(0);
  });
});

describe("quotaExceededMessage", () => {
  it("annonce le plafond du jour avec l'invitation à monter en gamme", () => {
    const msg = quotaExceededMessage("day", 5, true);
    expect(msg).toContain("5 questions du jour");
    expect(msg).toContain("formule supérieure");
  });

  it("annonce le plafond du mois sans invitation pour le plan le plus haut", () => {
    const msg = quotaExceededMessage("month", 200, false);
    expect(msg).toContain("200 questions de ce mois-ci");
    expect(msg).not.toContain("formule supérieure");
  });
});

describe("périodes en heure de Libreville", () => {
  it("le 1er décembre à 00 h 30 locale, le bilan porte sur novembre", () => {
    const now = new Date("2026-11-30T23:30:00Z"); // 1er décembre 00 h 30 à Libreville
    expect(previousMonthPeriod(now)).toEqual({ start: "2026-11-01", end: "2026-11-30" });
    expect(currentMonthPeriod(now)).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });

  it("en janvier, le bilan porte sur décembre de l'année précédente", () => {
    expect(previousMonthPeriod(new Date("2027-01-15T12:00:00Z"))).toEqual({ start: "2026-12-01", end: "2026-12-31" });
  });
});

describe("freePlanRecommendation", () => {
  it("propose un objectif d'épargne à qui n'en a pas", () => {
    expect(freePlanRecommendation({ hasGoals: false, hasData: true }).text).toContain("objectif d'épargne");
  });
  it("propose l'historique et les exports à qui a déjà un objectif", () => {
    expect(freePlanRecommendation({ hasGoals: true, hasData: true }).text).toContain("sur un an");
  });
});

describe("aggregateAiCosts", () => {
  const rows = [
    { user_id: "a", kind: "question", prompt_tokens: 100, completion_tokens: 50, cost_usd: "0.001" },
    { user_id: "a", kind: "monthly_review", prompt_tokens: 200, completion_tokens: 100, cost_usd: 0.002 },
    { user_id: "b", kind: "question", prompt_tokens: 10, completion_tokens: 5, cost_usd: 0.0005 },
    { user_id: "c", kind: "question", prompt_tokens: 0, completion_tokens: 0, cost_usd: 0 },
  ];
  const plans: Record<string, string> = { a: "pro", b: "free", c: "free" };
  const stats = aggregateAiCosts(rows, (id) => plans[id], 2);

  it("totalise le coût et distingue questions et bilans", () => {
    expect(stats.totalCostUsd).toBe(0.0035);
    expect(stats.calls).toBe(4);
    expect(stats.questions).toBe(3);
    expect(stats.reviews).toBe(1);
    expect(stats.users).toBe(3);
    expect(stats.avgCostPerUserUsd).toBeCloseTo(0.0035 / 3, 6);
  });

  it("ventile par formule et classe les plus gros consommateurs", () => {
    expect(stats.byPlan).toEqual([
      { plan: "pro", users: 1, calls: 2, costUsd: 0.003, avgCostPerUserUsd: 0.003 },
      { plan: "free", users: 2, calls: 2, costUsd: 0.0005, avgCostPerUserUsd: 0.00025 },
    ]);
    expect(stats.topConsumers.map((t) => t.userId)).toEqual(["a", "b"]);
    expect(stats.topConsumers[0].tokens).toBe(450);
  });

  it("le mois commence à minuit, heure de Libreville", () => {
    expect(currentMonthStartTimestamp(new Date("2026-11-30T23:30:00Z"))).toBe("2026-12-01T00:00:00+01:00");
  });
});

describe("défi 7 jours", () => {
  it("compte les jours en heure de Libreville", () => {
    expect(challengeDay("2026-12-01", new Date("2026-12-01T10:00:00Z"))).toBe(1);
    expect(challengeDay("2026-12-01", new Date("2026-12-07T10:00:00Z"))).toBe(7);
    // 23 h 30 UTC le 6 = 0 h 30 le 7 à Libreville
    expect(challengeDay("2026-12-01", new Date("2026-12-06T23:30:00Z"))).toBe(7);
    expect(challengeDay("2026-12-01", new Date("2026-12-06T22:30:00Z"))).toBe(6);
  });

  it("couvre 7 jours, y compris à cheval sur deux mois", () => {
    expect(challengeWindow("2026-12-28")).toEqual({ start: "2026-12-28", end: "2027-01-03" });
  });

  it("propose Essentiel en Free et une étape gratuite sinon", () => {
    expect(challengeNextStep({ plan: "free", hasGoals: false, topCategory: "Transport" })).toMatchObject({
      plan: "essentiel",
    });
    expect(challengeNextStep({ plan: "free", hasGoals: false, topCategory: "Transport" }).text).toContain("« Transport »");
    expect(challengeNextStep({ plan: "pro", hasGoals: false, topCategory: null }).plan).toBeNull();
    expect(challengeNextStep({ plan: "essentiel", hasGoals: true, topCategory: "Repas" }).plan).toBeNull();
  });
});
