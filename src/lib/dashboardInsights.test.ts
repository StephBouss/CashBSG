import { describe, expect, it, vi } from "vitest";
import { budgetStatus, computeHealthScore, spendingRatio } from "@/lib/dashboardInsights";
import { ZERO_FINANCIAL_SUMMARY, type FinancialSummary } from "@/hooks/useFinancialSummary";

// useFinancialSummary importe le client Supabase, qui exige des variables
// d'environnement absentes en CI : seules ses constantes servent ici.
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

function summary(overrides: Partial<FinancialSummary>): FinancialSummary {
  return { ...ZERO_FINANCIAL_SUMMARY, ...overrides };
}

describe("budgetStatus", () => {
  it("invites the user to start when nothing is recorded", () => {
    expect(budgetStatus(summary({})).tone).toBe("neutral");
  });

  it("flags a negative remaining budget first", () => {
    const status = budgetStatus(
      summary({ revenusEncaisses: 1000, resteAVivrePrevisionnel: -200, chargesEnRetard: 50 })
    );
    expect(status.tone).toBe("danger");
  });

  it("warns about late charges when the budget is still positive", () => {
    const status = budgetStatus(
      summary({ revenusEncaisses: 1000, resteAVivrePrevisionnel: 300, chargesEnRetard: 50 })
    );
    expect(status.tone).toBe("warning");
    expect(status.label).toBe("À surveiller");
  });

  it("warns when more than 90% of income is already spent", () => {
    const status = budgetStatus(
      summary({ revenusEncaisses: 1000, depensesPayees: 950, resteAVivrePrevisionnel: 50 })
    );
    expect(status.tone).toBe("warning");
  });

  it("reassures when everything is under control", () => {
    const status = budgetStatus(
      summary({ revenusEncaisses: 1000, depensesPayees: 400, resteAVivrePrevisionnel: 600 })
    );
    expect(status.tone).toBe("good");
  });
});

describe("spendingRatio", () => {
  it("is null without income", () => {
    expect(spendingRatio(summary({ depensesPayees: 100 }))).toBeNull();
  });

  it("returns the share of income already spent", () => {
    expect(spendingRatio(summary({ revenusEncaisses: 1000, depensesPayees: 250 }))).toBe(25);
  });
});

describe("computeHealthScore", () => {
  it("averages savings rate, punctuality and coverage", () => {
    const { score, metrics } = computeHealthScore(
      summary({
        revenusEncaisses: 1000,
        epargnePeriode: 200,
        depensesPayees: 500,
        chargesRestantes: 0,
        chargesEnRetard: 0,
        soldeLiquide: 500,
      })
    );
    // épargne 20 %, ponctualité 100 %, couverture 100 % → 73
    expect(score).toBe(73);
    expect(metrics.map((m) => m.value)).toEqual([20, 100, 100]);
  });

  it("stays within 0–100", () => {
    const { score } = computeHealthScore(summary({ revenusEncaisses: 100, epargnePeriode: -500 }));
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });
});
