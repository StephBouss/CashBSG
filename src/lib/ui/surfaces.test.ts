import { describe, expect, it } from "vitest";
import { highlightStyle, isSolidSurface, surfaceStyle } from "@/lib/ui/surfaces";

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

  it("action : verre teinté du thème, flouté, texte du thème", () => {
    const s = surfaceStyle({ solid: "action" }) as Record<string, unknown>;
    expect(String(s.background)).toContain("var(--highlight-from)");
    expect(String(s.backdropFilter)).toContain("blur(");
    expect(s.color).toBe("var(--color-foreground)");
    expect(s["--color-foreground"]).toBeUndefined();
  });

  it("action renforcée : teinte plus dense pour les petits éléments", () => {
    expect(String(highlightStyle({ strong: true }).background)).toContain("var(--highlight-strong-from)");
  });

  it("fond plein : dégradé de jetons et texte blanc", () => {
    const s = surfaceStyle({ solid: "danger" });
    expect(s.backgroundColor).toBe("var(--accent-danger-to)");
    expect(String(s.background)).toContain("var(--accent-danger-from)");
    expect(s.color).toBe("#ffffff");
  });

  it("fond plein : les textes de la carte passent en blanc (variables locales)", () => {
    const s = surfaceStyle({ solid: "danger" }) as Record<string, unknown>;
    expect(s["--color-foreground"]).toBe("#ffffff");
    expect(s["--color-ink"]).toBe("#ffffff");
    expect(s["--color-muted-foreground"]).toBe("rgba(255,255,255,0.82)");
    expect(s["--ink-r"]).toBe("255");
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
