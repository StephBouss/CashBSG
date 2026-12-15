import { describe, expect, it } from "vitest";
import { MOBILE_TABS, NAV_ITEMS, moreSheetItems, upgradeLink } from "@/components/layout/navConfig";

describe("navConfig", () => {
  it("le Tracker est mis en avant", () => {
    expect(NAV_ITEMS.find((i) => i.to === "/app/tracker")?.highlight).toBe("action");
  });

  it("onglets mobiles : Accueil, Tracker | Objectifs", () => {
    expect(MOBILE_TABS.left.map((i) => i.to)).toEqual(["/app", "/app/tracker"]);
    expect(MOBILE_TABS.right.map((i) => i.to)).toEqual(["/app/objectifs"]);
  });

  it("le panneau Plus contient tout le reste, sans doublon", () => {
    const tabs = [...MOBILE_TABS.left, ...MOBILE_TABS.right].map((i) => i.to);
    const more = moreSheetItems().map((i) => i.to);
    expect(more).toEqual(NAV_ITEMS.map((i) => i.to).filter((to) => !tabs.includes(to)));
    expect(more).toContain("/app/parametres");
  });

  it("phase de test : « Donner mon avis » remplace « Mettre à niveau »", () => {
    expect(upgradeLink({ betaActive: true, plan: "free" })?.to).toBe("/app/avis");
    expect(upgradeLink({ betaActive: false, plan: "free" })?.to).toBe("/app/mise-a-niveau");
    expect(upgradeLink({ betaActive: false, plan: "pro" })).toBeNull();
    expect(upgradeLink({ betaActive: false, plan: undefined })).toBeNull();
  });
});
