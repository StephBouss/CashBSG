import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useCountUp } from "@/hooks/useCountUp";
import { formatMontant } from "@/lib/formatters";
import { TONE_COLOR, budgetStatus, spendingRatio, tint, type Tone } from "@/lib/dashboardInsights";
import type { FinancialSummary } from "@/hooks/useFinancialSummary";
import { DashboardCard } from "./DashboardCard";

interface BalanceHeroProps {
  financials: FinancialSummary;
  previousFinancials?: FinancialSummary;
  devise: string;
}

function trendPct(current: number, previous?: number): number | null {
  if (previous === undefined || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

function StatusPill({ tone, label, onSolid }: { tone: Tone; label: string; onSolid?: boolean }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      // Sur fond rouge plein : pastille blanche, texte rouge foncé.
      style={onSolid ? { background: "#ffffff", color: "#B91C1C" } : { background: tint(TONE_COLOR[tone], 14), color: "var(--color-foreground)" }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: onSolid ? "#B91C1C" : TONE_COLOR[tone] }} />
      {label}
    </span>
  );
}

interface StatProps {
  label: string;
  value: number;
  devise: string;
  hint?: string;
  trend?: number | null;
  /** Une hausse est-elle une bonne nouvelle ? (revenus oui, dépenses non) */
  upIsGood?: boolean;
  /** Sur fond plein : flèche en blanc plutôt qu'en vert/rouge. */
  onSolid?: boolean;
}

function Stat({ label, value, devise, hint, trend, upIsGood = true, onSolid }: StatProps) {
  const good = trend !== null && trend !== undefined && (trend >= 0) === upIsGood;
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground truncate">{label}</p>
      <p className="mt-1 text-[15px] font-semibold text-foreground tabular-nums truncate">
        {formatMontant(value, devise)}
      </p>
      {trend !== null && trend !== undefined ? (
        <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
          <span style={{ color: onSolid ? "#ffffff" : good ? "var(--color-primary)" : "var(--color-danger)" }}>
            <Icon i={trend >= 0 ? "trending-up" : "trending-down"} size={12} />
          </span>
          <span className="tabular-nums">
            {trend >= 0 ? "+" : ""}
            {trend} %
          </span>
          <span className="hidden sm:inline">vs mois dernier</span>
        </p>
      ) : (
        hint && <p className="mt-0.5 text-xs text-muted-foreground truncate">{hint}</p>
      )}
    </div>
  );
}

/**
 * Le « verdict » du mois : un chiffre clé, une phrase claire, une barre de
 * progression, puis le détail pour ceux qui veulent comprendre le calcul.
 */
export function BalanceHero({ financials, previousFinancials, devise }: BalanceHeroProps) {
  const [showDetail, setShowDetail] = useState(false);
  const status = budgetStatus(financials);
  const animated = useCountUp(financials.resteAVivrePrevisionnel);
  const ratio = spendingRatio(financials);
  // Reste à vivre négatif : la carte entière passe en rouge plein.
  const negative = financials.resteAVivrePrevisionnel < 0;
  const barColor =
    ratio === null ? TONE_COLOR.neutral : ratio > 90 ? TONE_COLOR.danger : ratio > 70 ? TONE_COLOR.warning : TONE_COLOR.good;

  return (
    <DashboardCard order={0} className="relative overflow-hidden" solid={negative ? "danger" : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-muted-foreground">Reste à vivre ce mois-ci</p>
        <StatusPill tone={status.tone} label={status.label} onSolid={negative} />
      </div>

      <p
        className="mt-2 font-headings text-[34px] sm:text-[40px] font-semibold leading-none tracking-tight tabular-nums"
        style={{ color: "var(--color-ink)" }}
        aria-live="polite"
      >
        {formatMontant(Math.round(animated), devise)}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{status.message}</p>

      {ratio !== null && (
        <div className="mt-5">
          <div className="flex items-baseline justify-between text-xs">
            <span className="text-muted-foreground">Dépensé sur vos revenus du mois</span>
            <span className="font-semibold text-foreground tabular-nums">{ratio} %</span>
          </div>
          <div
            className="mt-1.5 h-2 w-full overflow-hidden rounded-full"
            style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.07)" }}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(ratio, 100)}
            aria-label="Part des revenus dépensée"
          >
            <div
              className="animate-dash-grow h-full rounded-full"
              style={{ width: `${Math.min(ratio, 100)}%`, background: negative ? "#ffffff" : barColor, animationDelay: "150ms" }}
            />
          </div>
        </div>
      )}

      <div
        className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t pt-5 lg:grid-cols-4"
        style={{ borderColor: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.08)" }}
      >
        <Stat
          label="Revenus encaissés"
          value={financials.revenusEncaisses}
          devise={devise}
          trend={trendPct(financials.revenusEncaisses, previousFinancials?.revenusEncaisses)}
          onSolid={negative}
        />
        <Stat
          label="Dépenses payées"
          value={financials.depensesPayees}
          devise={devise}
          trend={trendPct(financials.depensesPayees, previousFinancials?.depensesPayees)}
          upIsGood={false}
          onSolid={negative}
        />
        <Stat
          label="Charges à venir"
          value={financials.chargesRestantes}
          devise={devise}
          hint={
            financials.chargesEnRetard > 0
              ? `dont ${formatMontant(financials.chargesEnRetard, devise)} en retard`
              : "Rien en retard"
          }
        />
        <Stat label="Épargne du mois" value={financials.epargnePeriode} devise={devise} hint="Dépôts − retraits" />
      </div>

      <button
        type="button"
        onClick={() => setShowDetail((v) => !v)}
        aria-expanded={showDetail}
        className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <Icon
          i="chevron-down"
          size={14}
          className="transition-transform"
          style={{ transform: showDetail ? "rotate(180deg)" : undefined }}
        />
        Comment est calculé ce montant ?
      </button>
      {showDetail && (
        <dl
          className="animate-dash-rise mt-3 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 rounded-md p-3 text-xs"
          style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.04)" }}
        >
          <dt className="text-muted-foreground">Solde disponible (comptes liquides)</dt>
          <dd className="text-right font-medium text-foreground tabular-nums">
            {formatMontant(financials.soldeLiquide, devise)}
          </dd>
          <dt className="text-muted-foreground">− Charges à venir ou en retard</dt>
          <dd className="text-right font-medium text-foreground tabular-nums">
            {formatMontant(financials.chargesRestantes, devise)}
          </dd>
          <dt
            className="border-t pt-1.5 font-semibold text-foreground"
            style={{ borderColor: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.1)" }}
          >
            = Reste à vivre
          </dt>
          <dd
            className="border-t pt-1.5 text-right font-semibold text-foreground tabular-nums"
            style={{ borderColor: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.1)" }}
          >
            {formatMontant(financials.resteAVivrePrevisionnel, devise)}
          </dd>
        </dl>
      )}
    </DashboardCard>
  );
}
