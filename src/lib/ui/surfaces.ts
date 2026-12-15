import type { CSSProperties } from "react";

/** Verre teinté : reste translucide, prend la couleur du message. */
export type SurfaceTone = "default" | "success" | "warning" | "danger";
/**
 * Mise en avant : `action` = verre jaune « attention » (texte sombre),
 * `danger` et `primary` = fond plein (texte blanc).
 */
export type SurfaceSolid = "action" | "danger" | "primary";

const TINTS: Record<Exclude<SurfaceTone, "default">, string> = {
  success: "16,185,129",
  warning: "234,179,8",
  danger: "220,38,38",
};

const SOLIDS: Record<Exclude<SurfaceSolid, "action">, { from: string; to: string; shadow: string }> = {
  danger: { from: "var(--accent-danger-from)", to: "var(--accent-danger-to)", shadow: "rgba(185,28,28,0.30)" },
  primary: { from: "var(--color-primary)", to: "var(--color-primary-dark)", shadow: "rgba(4,120,87,0.28)" },
};

/**
 * Verre jaune « attention » : translucide, flouté, bordure dorée. Le texte
 * passe en brun foncé (thèmes clairs) ou jaune pâle (thèmes sombres) via les
 * jetons --attention-* de index.css. `strong` : teinte plus dense, pour les
 * petits éléments (onglet Tracker, pastilles).
 */
export function attentionStyle(opts: { strong?: boolean } = {}): CSSProperties {
  const k = opts.strong ? "attention-strong" : "attention";
  return {
    background: `linear-gradient(135deg, var(--${k}-from), var(--${k}-to))`,
    backdropFilter: "blur(20px) saturate(1.4)",
    WebkitBackdropFilter: "blur(20px) saturate(1.4)",
    border: "1px solid var(--attention-border)",
    boxShadow: "0 10px 28px var(--attention-shadow), inset 0 1px 0 rgba(255,255,255,0.35)",
    color: "var(--attention-ink)",
    ...({
      "--color-foreground": "var(--attention-ink)",
      "--color-ink": "var(--attention-ink)",
      "--color-muted-foreground": "var(--attention-ink-muted)",
      "--ink-r": "var(--attention-ink-r)",
      "--ink-g": "var(--attention-ink-g)",
      "--ink-b": "var(--attention-ink-b)",
      "--shine-color": "var(--attention-shine)",
    } as CSSProperties),
  };
}

export function isSolidSurface(opts: { solid?: SurfaceSolid } = {}): boolean {
  return !!opts.solid;
}

/**
 * Style d'une surface de l'application :
 * - verre (défaut) : translucide et flouté, couleur du thème ;
 * - verre teinté (`tone`) : bonnes nouvelles, infos secondaires ;
 * - mise en avant (`solid`) : verre jaune « attention » pour `action`,
 *   fond plein à texte blanc pour `danger` et `primary`.
 */
export function surfaceStyle(opts: { tone?: SurfaceTone; solid?: SurfaceSolid } = {}): CSSProperties {
  if (opts.solid === "action") return attentionStyle();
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
