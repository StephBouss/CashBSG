import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle, Minus, TrendingUp, type LucideIcon } from "lucide-react";
import type { TargetStatus } from "@/lib/adminKpis";

// Constantes et petits hooks partagés par les composants du pilotage.

export const STATUS_STYLE: Record<TargetStatus | "neutral", { fill: string; text: string; Icon: LucideIcon }> = {
  ahead: { fill: "var(--status-good)", text: "var(--status-good-text)", Icon: CheckCircle },
  on_track: { fill: "var(--status-warn)", text: "var(--status-warn-text)", Icon: TrendingUp },
  behind: { fill: "var(--status-bad)", text: "var(--status-bad-text)", Icon: AlertTriangle },
  neutral: { fill: "var(--color-muted-foreground)", text: "var(--color-muted-foreground)", Icon: Minus },
};

/** Fond teinté discret d'une couleur du thème. */
export function tint(color: string, pct = 14): string {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

/** Vrai une fois monté : déclenche les transitions (barres qui se remplissent). */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return mounted;
}
