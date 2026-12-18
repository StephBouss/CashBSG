import { describe, expect, it } from "vitest";
import {
  activationRate,
  aiCostSplit,
  averageRating,
  challengeConversionRate,
  estimatedMargin,
  funnelSteps,
  npsGaugePoint,
  npsScore,
  retentionRate,
  signupsTotals,
  type UsageMonth,
} from "./adminUsageKpis";

function usage(over: Partial<UsageMonth> = {}): UsageMonth {
  return {
    month: "2027-03",
    as_of: "2027-03-31T23:00:00Z",
    is_current: false,
    activation: { eligible: 0, activated: 0, paid: 0 },
    active: { active_7d: 0, active_30d: 0, active_month: 0, signed_in_7d: null, signed_in_30d: null },
    ai: { cost_usd: 0, paid_cost_usd: 0, paid_users: 0, free_cost_usd: 0, free_active: 0 },
    revenue: 0,
    signups_daily: [],
    referral: { referred: 0, converted: 0, rewarded: 0 },
    challenge: { started: 0, completed: 0, conversion_base: 0, converted: 0 },
    satisfaction: { responses: 0, responses_month: 0, rating_count: 0, rating_avg: null, nps_count: 0, promoters: 0, detractors: 0 },
    ...over,
  };
}

describe("activation et entonnoir", () => {
  it("calcule l'activation et rend « inconnu » sans inscrit", () => {
    expect(activationRate(usage({ activation: { eligible: 40, activated: 10, paid: 2 } }))).toBe(0.25);
    expect(activationRate(usage())).toBeNull();
  });

  it("donne le taux de passage entre chaque étape", () => {
    const steps = funnelSteps(usage({ activation: { eligible: 40, activated: 10, paid: 2 } }));
    expect(steps.map((s) => [s.label, s.value, s.passRate])).toEqual([
      ["Inscrits", 40, null],
      ["Activés", 10, 0.25],
      ["Payants", 2, 0.2],
    ]);
    expect(funnelSteps(usage())[2].passRate).toBeNull();
  });
});

describe("rétention", () => {
  it("masque les cohortes trop jeunes et les cohortes vides", () => {
    expect(retentionRate(null, 12)).toBeNull();
    expect(retentionRate(0, 0)).toBeNull();
    expect(retentionRate(3, 12)).toBe(0.25);
  });
});

describe("coût de l'IA et marge", () => {
  it("convertit en FCFA et répartit par abonné et par gratuit actif", () => {
    const split = aiCostSplit(usage({ ai: { cost_usd: 2, paid_cost_usd: 1.2, paid_users: 10, free_cost_usd: 0.8, free_active: 40 } }));
    expect(split.totalXaf).toBe(1200);
    expect(split.perPaidXaf).toBe(72);
    expect(split.perFreeXaf).toBe(12);
  });

  it("ne divise jamais par zéro", () => {
    const split = aiCostSplit(usage({ ai: { cost_usd: 0.5, paid_cost_usd: 0, paid_users: 0, free_cost_usd: 0.5, free_active: 0 } }));
    expect(split.perPaidXaf).toBeNull();
    expect(split.perFreeXaf).toBeNull();
  });

  it("marge = revenu − coût IA − 44 000 FCFA de charges fixes", () => {
    expect(estimatedMargin(usage({ revenue: 120000, ai: { cost_usd: 10, paid_cost_usd: 0, paid_users: 0, free_cost_usd: 0, free_active: 0 } }))).toBe(70000);
    expect(estimatedMargin(usage())).toBe(-44000);
  });
});

describe("inscriptions par jour", () => {
  it("totalise et calcule la part parrainage", () => {
    const t = signupsTotals(usage({ signups_daily: [{ day: "2027-03-01", signups: 3, referred: 1 }, { day: "2027-03-02", signups: 1, referred: 0 }] }));
    expect(t).toEqual({ signups: 4, referred: 1, referredShare: 0.25 });
    expect(signupsTotals(usage()).referredShare).toBeNull();
  });
});

describe("défi 7 jours", () => {
  it("mesure la conversion seulement sur les défis dont la fenêtre est close", () => {
    expect(challengeConversionRate(usage({ challenge: { started: 5, completed: 3, conversion_base: 2, converted: 1 } }))).toBe(0.5);
    expect(challengeConversionRate(usage({ challenge: { started: 5, completed: 3, conversion_base: 0, converted: 0 } }))).toBeNull();
  });
});

describe("satisfaction et NPS", () => {
  const sat = (over: Partial<UsageMonth["satisfaction"]>) => ({ ...usage().satisfaction, ...over });

  it("NPS = % promoteurs − % détracteurs", () => {
    expect(npsScore(sat({ nps_count: 10, promoters: 6, detractors: 2 }))).toBe(40);
    expect(npsScore(sat({ nps_count: 5, promoters: 0, detractors: 5 }))).toBe(-100);
  });

  it("« Pas encore assez d'avis » sous 5 réponses", () => {
    expect(npsScore(sat({ nps_count: 4, promoters: 4 }))).toBeNull();
    expect(averageRating(sat({ rating_count: 4, rating_avg: 4.5 }))).toBeNull();
    expect(averageRating(sat({ rating_count: 5, rating_avg: 3.8 }))).toBe(3.8);
  });

  it("place l'aiguille de la jauge de −100 (gauche) à +100 (droite)", () => {
    const left = npsGaugePoint(-100, 50, 50, 40);
    const top = npsGaugePoint(0, 50, 50, 40);
    const right = npsGaugePoint(250, 50, 50, 40);
    expect([Math.round(left.x), Math.round(left.y)]).toEqual([10, 50]);
    expect([Math.round(top.x), Math.round(top.y)]).toEqual([50, 10]);
    expect([Math.round(right.x), Math.round(right.y)]).toEqual([90, 50]);
  });
});
