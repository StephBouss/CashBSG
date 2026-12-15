import type { CSSProperties } from "react";

/** Verre teinté : reste translucide, prend la couleur du message. */
export type SurfaceTone = "default" | "success" | "warning" | "danger";
/** Fond plein : pour ce qui demande une action (texte blanc). */
export type SurfaceSolid = "action" | "danger" | "primary";

const TINTS: Record<Exclude<SurfaceTone, "default">, string> = {
  success: "16,185,129",
  warning: "234,88,12",
  danger: "220,38,38",
};

const SOLIDS: Record<SurfaceSolid, { from: string; to: string; shadow: string }> = {
  action: { from: "var(--accent-action-from)", to: "var(--accent-action-to)", shadow: "rgba(194,65,12,0.32)" },
  danger: { from: "var(--accent-danger-from)", to: "var(--accent-danger-to)", shadow: "rgba(185,28,28,0.30)" },
  primary: { from: "var(--color-primary)", to: "var(--color-primary-dark)", shadow: "rgba(4,120,87,0.28)" },
};

export function isSolidSurface(opts: { solid?: SurfaceSolid } = {}): boolean {
  return !!opts.solid;
}

/**
 * Style d'une surface de l'application :
 * - verre (défaut) : translucide et flouté, couleur du thème ;
 * - verre teinté (`tone`) : bonnes nouvelles, infos secondaires ;
 * - fond plein (`solid`) : ce qui demande une action, texte blanc.
 */
export function surfaceStyle(opts: { tone?: SurfaceTone; solid?: SurfaceSolid } = {}): CSSProperties {
  if (opts.solid) {
    const s = SOLIDS[opts.solid];
    return {
      // Couleur de repli, et référence pour le contraste du texte blanc.
      backgroundColor: s.to,
      background: `linear-gradient(135deg, ${s.from}, ${s.to})`,
      border: "1px solid rgba(255,255,255,0.18)",
      boxShadow: `0 12px 32px ${s.shadow}`,
      color: "#ffffff",
      // Les textes de la carte (text-foreground, text-muted-foreground, ink…)
      // lisent ces variables : on les passe en blanc à l'intérieur.
      ...({
        "--color-foreground": "#ffffff",
        "--color-ink": "#ffffff",
        "--color-muted-foreground": "rgba(255,255,255,0.82)",
        "--ink-r": "255",
        "--ink-g": "255",
        "--ink-b": "255",
      } as CSSProperties),
    };
  }
  const glass: CSSProperties = {
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
  };
  if (!opts.tone || opts.tone === "default") {
    return {
      ...glass,
      background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)",
      border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
      boxShadow: "0 12px 40px rgba(120,120,180,0.12)",
    };
  }
  const rgb = TINTS[opts.tone];
  return {
    ...glass,
    background: `linear-gradient(135deg, rgba(${rgb},0.14), rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6))`,
    border: `1.5px solid rgba(${rgb},0.45)`,
    boxShadow: `0 12px 32px rgba(${rgb},0.12)`,
  };
}
