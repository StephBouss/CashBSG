import { describe, expect, it } from "vitest";
import { canAccessGoals, canAccessFullHistory, effectivePlan, PLAN_LABELS, PLAN_ORDER } from "@/lib/plan";

// P1.2 — ce test contredisait l'implémentation réelle (canAccessGoals
// renvoie toujours true, cf. le commentaire dans plan.ts : gating désactivé
// "à la demande"). Règle produit la plus récente = le code, pas l'audit
// daté : le test est aligné dessus. DÉCISION PRODUIT REQUISE : si le gating
// doit être réactivé (return plan !== "free"), remettre `false` ici et
// ajuster à nouveau les mentions marketing/CGU qui n'en parlent plus.
describe("canAccessGoals", () => {
  it("allows every plan while the gate is disabled by product request", () => {
    for (const plan of PLAN_ORDER) {
      expect(canAccessGoals(plan)).toBe(true);
    }
  });
});

describe("canAccessFullHistory", () => {
  it("denies the free plan", () => {
    expect(canAccessFullHistory("free")).toBe(false);
  });

  it("allows the essentiel and pro plans", () => {
    expect(canAccessFullHistory("essentiel")).toBe(true);
    expect(canAccessFullHistory("pro")).toBe(true);
  });
});

describe("PLAN_LABELS", () => {
  it("has a human-readable label for every plan", () => {
    expect(PLAN_LABELS.free).toBe("Iwadu Free");
    expect(PLAN_LABELS.essentiel).toBe("Iwadu Essentiel");
    expect(PLAN_LABELS.pro).toBe("Iwadu Pro");
  });
});

describe("effectivePlan", () => {
  it("downgrades a paid plan without expiry date (P0.9 — NULL n'est plus un accès à vie)", () => {
    expect(effectivePlan("pro", null)).toBe("free");
  });

  it("keeps a paid plan that has not expired yet", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect(effectivePlan("essentiel", future)).toBe("essentiel");
  });

  it("downgrades a paid plan whose expiry date is in the past", () => {
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(effectivePlan("pro", past)).toBe("free");
  });

  it("leaves the free plan untouched regardless of expiry", () => {
    expect(effectivePlan("free", null)).toBe("free");
  });
});

// IC-010 — AI_MESSAGE_QUOTA/TRACKER_ENTRY_LIMIT/SAVINGS_ACCOUNT_LIMIT ont été
// retirés de plan.ts : plan_catalog (base) est désormais la seule source de
// vérité exécutable, plus aucune table de valeurs dupliquée côté client à
// tester ici. La matrice de monotonicité correspondante vit maintenant dans
// security.integration.test.ts ("IC-010 — plan_catalog est la seule source
// de vérité..."), directement contre les lignes réelles de plan_catalog.
describe("Matrice d'entitlements par plan (monotone croissante)", () => {
  it("canAccessFullHistory : seul le plan free est restreint", () => {
    for (const plan of PLAN_ORDER) {
      expect(canAccessFullHistory(plan)).toBe(plan !== "free");
    }
  });
});
