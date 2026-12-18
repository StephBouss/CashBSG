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

/** Les 6 cartes du pilotage qui ouvrent une fenêtre de détail. */
export type PilotageKpiKey = "revenue" | "subscribers" | "renewal" | "expiring" | "conversion" | "payments";

export const KPI_DETAIL_META: Record<PilotageKpiKey, { icon: string; color: string; title: string }> = {
  revenue: { icon: "dollar-sign", color: "#059669", title: "Chiffre d'affaires du mois" },
  subscribers: { icon: "users", color: "#3B82F6", title: "Abonnés payants actifs" },
  renewal: { icon: "repeat", color: "#0EA5E9", title: "Taux de renouvellement" },
  expiring: { icon: "calendar-clock", color: "#F59E0B", title: "Formules à relancer" },
  conversion: { icon: "trending-up", color: "#A855F7", title: "Conversion en payant" },
  payments: { icon: "credit-card", color: "#EC4899", title: "Santé des paiements" },
};
