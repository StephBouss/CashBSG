import { describe, expect, it } from "vitest";
import type { AdminUserRow } from "@/hooks/useAdminDashboard";
import { byNewest, groupAccounts, signupStats } from "./adminBreakdown";

const user = (over: Partial<AdminUserRow>): AdminUserRow => ({
  id: Math.random().toString(36), nom: "A", email: "a@x.io", pays: "Gabon", devise: "FCFA", plan: "free",
  isAdmin: false, status: "actif", createdAt: "2026-12-01T00:00:00Z", lastSignInAt: "2026-12-02T00:00:00Z",
  revenusMois: 0, depensesMois: 0, messagesIaMois: 0, tokensIaTotal: 0, objectifs: 0, objectifsAtteints: 0, ...over,
});

describe("groupAccounts", () => {
  it("regroupe, additionne et trie par taille", () => {
    const users = [
      user({ plan: "pro", revenusMois: 100, status: "inactif" }),
      user({ plan: "pro", revenusMois: 50, isAdmin: true }),
      user({ plan: "free", depensesMois: 30 }),
    ];
    const groups = groupAccounts(users, (u) => u.plan);
    expect(groups.map((g) => g.key)).toEqual(["pro", "free"]);
    expect(groups[0]).toMatchObject({ count: 2, pct: 67, actifs: 1, admins: 1, revenusMois: 150 });
    expect(groups[1]).toMatchObject({ count: 1, pct: 33, depensesMois: 30 });
  });
  it("liste vide", () => {
    expect(groupAccounts([], (u) => u.devise)).toEqual([]);
  });
});

describe("signupStats", () => {
  it("compte les inscriptions récentes et les comptes jamais reconnectés", () => {
    const now = new Date("2026-12-17T12:00:00Z");
    const s = signupStats(
      [
        user({ createdAt: "2026-12-15T00:00:00Z" }),
        user({ createdAt: "2026-11-30T00:00:00Z", lastSignInAt: null }),
        user({ createdAt: "2026-07-22T00:00:00Z", status: "inactif" }),
      ],
      now,
    );
    expect(s).toEqual({ last7: 1, last30: 2, thisMonth: 1, neverSignedIn: 1, actifs: 2 });
  });
  it("trie du plus récent au plus ancien", () => {
    const list = byNewest([user({ id: "old", createdAt: "2026-01-01T00:00:00Z" }), user({ id: "new", createdAt: "2026-12-01T00:00:00Z" })]);
    expect(list.map((u) => u.id)).toEqual(["new", "old"]);
  });
});
