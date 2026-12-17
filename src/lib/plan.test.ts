import { describe, expect, it } from "vitest";
import type { PlanCatalogEntry } from "@/hooks/usePlanCatalog";
import {
  canExport,
  canUseHousehold,
  effectivePlan,
  formatFcfa,
  mobileMoneyAmount,
  MOBILE_MONEY_FEE_RATE,
  getPlanLimits,
  historyDays,
  PLAN_LABELS,
  PLAN_ORDER,
  planFeatureList,
  reportPeriodsFor,
  UPGRADE_DISPLAY_ORDER,
  upgradeOptions,
} from "@/lib/plan";

function entry(overrides: Partial<PlanCatalogEntry>): PlanCatalogEntry {
  return {
    plan: "free",
    sortOrder: 0,
    label: "Gratuit",
    priceDisplay: "Gratuit",
    priceMonthlyXaf: 0,
    priceAnnualXaf: 0,
    aiQuota: 5,
    aiDailyLimit: 5,
    trackerLimit: null,
    savingsEpargneLimit: 1,
    savingsInvestissementLimit: 1,
    goalsLimit: 1,
    historyDays: 30,
    exportEnabled: false,
    reportsLevel: "summary",
    householdEnabled: false,
    accountsIncluded: 1,
    commercialisable: true,
    ...overrides,
  };
}

const free = entry({});
const essentiel = entry({
  plan: "essentiel",
  aiQuota: 50,
  aiDailyLimit: 20,
  savingsEpargneLimit: 3,
  goalsLimit: 5,
  historyDays: 365,
  reportsLevel: "monthly",
});
const pro = entry({
  plan: "pro",
  aiQuota: 200,
  aiDailyLimit: 20,
  savingsEpargneLimit: null,
  savingsInvestissementLimit: null,
  goalsLimit: null,
  historyDays: null,
  exportEnabled: true,
  reportsLevel: "advanced",
});
const duo = entry({ ...pro, plan: "duo", householdEnabled: true, accountsIncluded: 2 });

describe("ordre et options des formules", () => {
  it("Business n'est plus proposé à la vente", () => {
    expect(PLAN_ORDER).not.toContain("business");
    expect(UPGRADE_DISPLAY_ORDER).toEqual(["duo", "pro", "essentiel", "start", "free"]);
  });

  it("upgradeOptions renvoie les formules supérieures en vente", () => {
    expect(upgradeOptions("free")).toEqual(["start", "essentiel", "pro", "duo"]);
    expect(upgradeOptions("start")).toEqual(["essentiel", "pro", "duo"]);
    expect(upgradeOptions("essentiel")).toEqual(["pro", "duo"]);
    expect(upgradeOptions("pro")).toEqual(["duo"]);
    expect(upgradeOptions("duo")).toEqual([]);
  });

  it("un ancien titulaire Business peut passer en Duo", () => {
    expect(upgradeOptions("business")).toEqual(["duo"]);
  });

  it("chaque plan a un libellé", () => {
    for (const plan of [...PLAN_ORDER, "business" as const]) {
      expect(PLAN_LABELS[plan]).toBeTruthy();
    }
  });
});

describe("helpers de limites (lus dans le catalogue)", () => {
  it("getPlanLimits reflète le catalogue sans valeur en dur", () => {
    expect(getPlanLimits(free)).toMatchObject({ aiQuota: 5, goals: 1, historyDays: 30, trackerLimit: null });
    expect(getPlanLimits(duo)).toMatchObject({ householdEnabled: true, accountsIncluded: 2, goals: null });
  });

  it("export CSV : Pro et Duo seulement", () => {
    expect(canExport(free)).toBe(false);
    expect(canExport(essentiel)).toBe(false);
    expect(canExport(pro)).toBe(true);
    expect(canExport(duo)).toBe(true);
    expect(canExport(undefined)).toBe(false);
  });

  it("historique : 30 j, 365 j, complet", () => {
    expect(historyDays(free)).toBe(30);
    expect(historyDays(essentiel)).toBe(365);
    expect(historyDays(pro)).toBeNull();
    expect(historyDays(undefined)).toBe(30);
  });

  it("espace foyer réservé à Duo", () => {
    expect(canUseHousehold(pro)).toBe(false);
    expect(canUseHousehold(duo)).toBe(true);
  });

  it("périodes de rapports selon le niveau", () => {
    expect(reportPeriodsFor("summary").map((p) => p.key)).toEqual(["mois"]);
    expect(reportPeriodsFor("monthly").map((p) => p.key)).toEqual(["mois", "trimestre", "annee"]);
    expect(reportPeriodsFor("advanced").map((p) => p.key)).toEqual(["mois", "trimestre", "annee", "deux-ans"]);
  });
});

describe("planFeatureList", () => {
  it("le tracker est illimité pour tous", () => {
    for (const e of [free, essentiel, pro, duo]) {
      expect(planFeatureList(e)).toContain("Tracker de dépenses illimité");
    }
  });

  it("accorde singulier et pluriel", () => {
    expect(planFeatureList(free)).toContain("1 objectif d'épargne");
    expect(planFeatureList(free)).toContain("1 compte épargne · 1 compte investissement");
    expect(planFeatureList(essentiel)).toContain("5 objectifs d'épargne");
  });

  it("Duo mentionne les 2 comptes et l'export", () => {
    const features = planFeatureList(duo);
    expect(features[0]).toMatch(/^2 comptes/);
    expect(features).toContain("Export CSV / Excel de vos transactions");
  });
});

describe("formatFcfa", () => {
  it("formate avec des espaces simples", () => {
    expect(formatFcfa(7500)).toBe("7 500 FCFA");
    expect(formatFcfa(75000)).toBe("75 000 FCFA");
  });
});

describe("effectivePlan", () => {
  it("un plan payant expiré ou sans date redevient free", () => {
    expect(effectivePlan("pro", null)).toBe("free");
    expect(effectivePlan("duo", "2000-01-01T00:00:00Z")).toBe("free");
  });

  it("un plan payant actif reste tel quel", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(effectivePlan("duo", future)).toBe("duo");
    expect(effectivePlan("free", null)).toBe("free");
  });
});

describe("mobileMoneyAmount (frais répercutés)", () => {
  it.each([
    [2500, 2565],
    [5000, 5130],
    [7500, 7695],
    [25000, 25645],
    [50000, 51285],
    [75000, 76925],
  ])("%i FCFA → %i FCFA à régler", (price, expected) => {
    expect(mobileMoneyAmount(price)).toBe(expected);
  });

  it("couvre toujours le prix une fois les frais prélevés", () => {
    for (const price of [2500, 5000, 7500, 25000, 50000, 75000, 1234]) {
      const amount = mobileMoneyAmount(price);
      expect(amount * (1 - MOBILE_MONEY_FEE_RATE)).toBeGreaterThanOrEqual(price);
      expect(amount % 5).toBe(0);
    }
  });

  it("gratuit reste gratuit", () => {
    expect(mobileMoneyAmount(0)).toBe(0);
  });
});
