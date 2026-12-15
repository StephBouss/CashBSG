import { describe, expect, it } from "vitest";
import { isSolidSurface, surfaceStyle } from "@/lib/ui/surfaces";

describe("surfaceStyle", () => {
  it("verre par défaut : fond translucide du thème et flou", () => {
    const s = surfaceStyle();
    expect(s.background).toBe("rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)");
    expect(s.backdropFilter).toBe("blur(20px)");
    expect(s.color).toBeUndefined();
  });

  it("verre teinté : bordure et fond de la couleur du message", () => {
    expect(String(surfaceStyle({ tone: "danger" }).border)).toContain("220,38,38");
    expect(String(surfaceStyle({ tone: "success" }).border)).toContain("16,185,129");
    expect(String(surfaceStyle({ tone: "warning" }).border)).toContain("234,88,12");
  });

  it("fond plein : dégradé de jetons et texte blanc", () => {
    const s = surfaceStyle({ solid: "action" });
    expect(s.backgroundColor).toBe("var(--accent-action-to)");
    expect(String(s.background)).toContain("var(--accent-action-from)");
    expect(s.color).toBe("#ffffff");
  });

  it("le fond plein l'emporte sur la teinte", () => {
    expect(surfaceStyle({ tone: "success", solid: "danger" }).color).toBe("#ffffff");
  });
});

describe("isSolidSurface", () => {
  it("vrai seulement avec solid", () => {
    expect(isSolidSurface()).toBe(false);
    expect(isSolidSurface({ solid: "primary" })).toBe(true);
  });
});
