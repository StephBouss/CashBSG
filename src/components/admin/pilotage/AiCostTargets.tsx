import { AlertTriangle, CheckCircle, TrendingUp } from "lucide-react";
import { formatMontant } from "@/lib/formatters";
import { TARGET_AI_COST_FREE_XAF, TARGET_AI_COST_PAID_XAF } from "@/lib/adminTargets";
import { librevilleMonth, targetProgress } from "@/lib/adminKpis";
import { aiCostSplit } from "@/lib/adminUsageKpis";
import { useAdminUsageKpis } from "@/hooks/useAdminKpis";
import { useMounted } from "./pilotageStyle";

// KPI 10 : coût de l'IA par utilisateur, comparé au plafond du plan
// financier. Affiché dans le bloc « Coût IA » de la page Admin (chargé à la
// demande). Masqué si les indicateurs du lot 2 ne sont pas disponibles.

const fmtXaf = (v: number) => formatMontant(Math.round(v));

const COST_STATUS = {
  ahead: { label: "Sous l'objectif", fill: "var(--status-good)", text: "var(--status-good-text)", Icon: CheckCircle },
  on_track: { label: "Léger dépassement", fill: "var(--status-warn)", text: "var(--status-warn-text)", Icon: TrendingUp },
  behind: { label: "Dépassement", fill: "var(--status-bad)", text: "var(--status-bad-text)", Icon: AlertTriangle },
} as const;

function CostRow({ label, detail, value, target }: { label: string; detail: string; value: number | null; target: number }) {
  const mounted = useMounted();
  const progress = targetProgress(value, target, true);
  const status = progress ? COST_STATUS[progress.status] : null;
  // La barre représente coût réel ÷ objectif ; le trait vertical marque l'objectif (100 %).
  const ratio = value == null ? 0 : value / target;
  const scale = Math.max(1.25, Math.min(ratio, 2));
  const width = (Math.min(ratio, scale) / scale) * 100;
  const markerLeft = (1 / scale) * 100;
  const pct = value == null ? null : Math.round(ratio * 100);
  return (
    <div className="rounded-lg p-3" style={{ background: "rgba(16,185,129,0.06)" }}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-xs text-muted-foreground">{label}</p>
        {status && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: status.text }}>
            <status.Icon size={12} aria-hidden="true" />
            {status.label}
          </span>
        )}
      </div>
      <p className="text-base font-semibold text-foreground mt-1">
        {value == null ? "—" : fmtXaf(value)}
        <span className="text-xs font-normal text-muted-foreground"> / objectif {fmtXaf(target)}</span>
      </p>
      <div
        className="relative mt-2 h-2 rounded-full"
        style={{ background: "var(--divider)" }}
        role="progressbar"
        aria-label={`${label} : coût réel par rapport à l'objectif`}
        aria-valuemin={0}
        aria-valuemax={Math.round(scale * 100)}
        aria-valuenow={pct ?? 0}
        aria-valuetext={pct == null ? "Pas de donnée" : `${pct} % de l'objectif`}
      >
        <div
          className="h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out"
          style={{ width: `${mounted ? width : 0}%`, background: status?.fill ?? "var(--color-muted-foreground)" }}
        />
        <span className="absolute -top-1 -bottom-1 w-0.5 rounded-full" style={{ left: `${markerLeft}%`, background: "var(--color-foreground)" }} aria-hidden="true" />
      </div>
      <p className="text-xs text-muted-foreground mt-1.5">{detail}</p>
    </div>
  );
}

export default function AiCostTargets() {
  const usage = useAdminUsageKpis(librevilleMonth());
  if (usage.error || !usage.data) return null;
  const cur = usage.data.current;
  const split = aiCostSplit(cur);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs font-semibold text-foreground">Coût réel / objectif du plan (en FCFA, 1 $ = 600 FCFA)</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <CostRow
          label="Par abonné payant"
          value={split.perPaidXaf}
          target={TARGET_AI_COST_PAID_XAF}
          detail={
            cur.ai.paid_users > 0
              ? `${cur.ai.paid_users} abonné${cur.ai.paid_users > 1 ? "s" : ""} payant${cur.ai.paid_users > 1 ? "s" : ""} actif${cur.ai.paid_users > 1 ? "s" : ""}`
              : "Aucun abonné payant actif ce mois-ci."
          }
        />
        <CostRow
          label="Par utilisateur gratuit actif"
          value={split.perFreeXaf}
          target={TARGET_AI_COST_FREE_XAF}
          detail={
            cur.ai.free_active > 0
              ? `${cur.ai.free_active} utilisateur${cur.ai.free_active > 1 ? "s" : ""} gratuit${cur.ai.free_active > 1 ? "s" : ""} actif${cur.ai.free_active > 1 ? "s" : ""} ce mois`
              : "Aucun utilisateur gratuit actif ce mois-ci."
          }
        />
      </div>
    </div>
  );
}
