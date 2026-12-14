import { describe, expect, it, vi } from "vitest";

// useAiUsage importe le client Supabase, qui exige VITE_SUPABASE_URL et
// VITE_SUPABASE_ANON_KEY (absentes en CI) : seul quotaBlock, pur, est testé ici.
vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { quotaBlock } from "./useAiUsage";

const noWeek = { weekUsed: 0, weekLimit: null };

describe("quotaBlock", () => {
  it("bloque au plafond du jour (6e question d'un compte Free)", () => {
    expect(quotaBlock({ monthUsed: 5, monthLimit: 50, dayUsed: 5, dayLimit: 5, ...noWeek })).toEqual({ reason: "day", limit: 5 });
  });
  it("le plafond du mois prime sur celui du jour", () => {
    expect(quotaBlock({ monthUsed: 5, monthLimit: 5, dayUsed: 5, dayLimit: 5, ...noWeek })).toEqual({ reason: "month", limit: 5 });
  });
  it("phase de test : le plafond de la semaine prime sur les autres", () => {
    expect(
      quotaBlock({ monthUsed: 5, monthLimit: 200, dayUsed: 5, dayLimit: 20, weekUsed: 5, weekLimit: 5 })
    ).toEqual({ reason: "week", limit: 5 });
    expect(quotaBlock({ monthUsed: 4, monthLimit: 200, dayUsed: 1, dayLimit: 20, weekUsed: 4, weekLimit: 5 })).toBeNull();
  });
  it("un plafond absent veut dire illimité", () => {
    expect(quotaBlock({ monthUsed: 999, monthLimit: null, dayUsed: 999, dayLimit: null, ...noWeek })).toBeNull();
    expect(quotaBlock(undefined)).toBeNull();
  });
});
