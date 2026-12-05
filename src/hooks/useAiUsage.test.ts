import { describe, expect, it } from "vitest";
import { quotaBlock } from "./useAiUsage";

describe("quotaBlock", () => {
  it("bloque au plafond du jour (6e question d'un compte Free)", () => {
    expect(quotaBlock({ monthUsed: 5, monthLimit: 50, dayUsed: 5, dayLimit: 5 })).toEqual({ reason: "day", limit: 5 });
  });
  it("le plafond du mois prime sur celui du jour", () => {
    expect(quotaBlock({ monthUsed: 5, monthLimit: 5, dayUsed: 5, dayLimit: 5 })).toEqual({ reason: "month", limit: 5 });
  });
  it("un plafond absent veut dire illimité", () => {
    expect(quotaBlock({ monthUsed: 999, monthLimit: null, dayUsed: 999, dayLimit: null })).toBeNull();
    expect(quotaBlock(undefined)).toBeNull();
  });
});
