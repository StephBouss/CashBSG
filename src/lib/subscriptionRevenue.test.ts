import { describe, expect, it } from "vitest";
import { billingLabel, computeSubscriptionRevenue, monthlyValue, type PaidPaymentRow } from "./subscriptionRevenue";

const NOW = new Date("2026-12-18T12:00:00Z");
const ORDER = ["free", "essentiel", "pro", "duo"];

function pay(over: Partial<PaidPaymentRow>): PaidPaymentRow {
  return {
    user_id: "u1",
    plan: "pro",
    billing_period: "monthly",
    months: 1,
    amount_xaf: 3000,
    offer_code: null,
    paid_at: "2026-12-10T10:00:00Z",
    plan_expires_at: "2027-01-10T10:00:00Z",
    ...over,
  };
}

describe("monthlyValue", () => {
  it("ramène un paiement au mois", () => {
    expect(monthlyValue({ billing_period: "monthly", months: 1, amount_xaf: 3000 })).toBe(3000);
    expect(monthlyValue({ billing_period: "monthly", months: 3, amount_xaf: 9000 })).toBe(3000);
    expect(monthlyValue({ billing_period: "yearly", months: 12, amount_xaf: 30000 })).toBe(2500);
    expect(monthlyValue({ billing_period: "monthly", months: 0, amount_xaf: 1000 })).toBe(1000);
  });
});

describe("computeSubscriptionRevenue", () => {
  it("calcule MRR, ARR et la répartition par formule", () => {
    const r = computeSubscriptionRevenue(
      [
        pay({ user_id: "a", plan: "pro", amount_xaf: 3000 }),
        pay({ user_id: "b", plan: "essentiel", amount_xaf: 1500 }),
        pay({ user_id: "c", plan: "pro", billing_period: "yearly", months: 12, amount_xaf: 30000 }),
      ],
      new Set(),
      ORDER,
      NOW,
    );
    expect(r.mrr).toBe(7000);
    expect(r.arr).toBe(84000);
    expect(r.subscribers).toBe(3);
    expect(r.arpa).toBe(2333);
    expect(r.byPlan.map((p) => p.plan)).toEqual(["essentiel", "pro"]);
    const pro = r.byPlan[1];
    expect(pro).toMatchObject({ subscribers: 2, yearly: 1, mrr: 5500, arr: 66000 });
    expect(pro.share).toBeCloseTo(5500 / 7000);
    expect(r.subscriptions[0].userId).toBe("a");
  });

  it("ne garde que le dernier paiement de chaque client", () => {
    const r = computeSubscriptionRevenue(
      [
        pay({ user_id: "a", plan: "essentiel", amount_xaf: 1500, paid_at: "2026-11-10T10:00:00Z", plan_expires_at: "2026-12-30T00:00:00Z" }),
        pay({ user_id: "a", plan: "duo", amount_xaf: 5000, paid_at: "2026-12-12T10:00:00Z" }),
      ],
      new Set(),
      ORDER,
      NOW,
    );
    expect(r.subscribers).toBe(1);
    expect(r.byPlan).toEqual([expect.objectContaining({ plan: "duo", mrr: 5000 })]);
  });

  it("exclut les abonnements échus, les tests et les admins", () => {
    const r = computeSubscriptionRevenue(
      [
        pay({ user_id: "expire", plan_expires_at: "2026-12-01T00:00:00Z" }),
        pay({ user_id: "sans-fin", plan_expires_at: null }),
        pay({ user_id: "test", offer_code: "test" }),
        pay({ user_id: "test2", offer_code: "test-admin" }),
        pay({ user_id: "admin" }),
        pay({ user_id: "futur", paid_at: "2026-12-20T00:00:00Z" }),
        pay({ user_id: "ok", offer_code: "beta30", amount_xaf: 2100 }),
      ],
      new Set(["admin"]),
      ORDER,
      NOW,
    );
    expect(r.subscriptions.map((s) => s.userId)).toEqual(["ok"]);
    expect(r.mrr).toBe(2100);
  });

  it("un dernier paiement échu masque un ancien encore valable", () => {
    // Le dernier paiement fait foi, comme côté serveur.
    const r = computeSubscriptionRevenue(
      [
        pay({ user_id: "a", paid_at: "2026-10-01T00:00:00Z", plan_expires_at: "2027-10-01T00:00:00Z", billing_period: "yearly", months: 12, amount_xaf: 30000 }),
        pay({ user_id: "a", paid_at: "2026-11-01T00:00:00Z", plan_expires_at: "2026-12-01T00:00:00Z" }),
      ],
      new Set(),
      ORDER,
      NOW,
    );
    expect(r.subscribers).toBe(0);
  });

  it("ignore les paiements d'un compte supprimé", () => {
    const r = computeSubscriptionRevenue(
      [pay({ user_id: null }), pay({ user_id: null, plan: "essentiel", amount_xaf: 1500 }), pay({ user_id: "a" })],
      new Set(),
      ORDER,
      NOW,
    );
    expect(r.subscribers).toBe(1);
    expect(r.mrr).toBe(3000);
    expect(r.subscriptions[0].userId).toBe("a");
  });

  it("renvoie des zéros sans abonnement", () => {
    const r = computeSubscriptionRevenue([], new Set(), ORDER, NOW);
    expect(r).toMatchObject({ mrr: 0, arr: 0, subscribers: 0, arpa: null, byPlan: [], subscriptions: [] });
  });
});

describe("billingLabel", () => {
  it("décrit la facturation", () => {
    expect(billingLabel({ billingPeriod: "monthly", months: 1 })).toBe("Mensuel");
    expect(billingLabel({ billingPeriod: "monthly", months: 3 })).toBe("3 mois");
    expect(billingLabel({ billingPeriod: "yearly", months: 12 })).toBe("Annuel");
  });
});
