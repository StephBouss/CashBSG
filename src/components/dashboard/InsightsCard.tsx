import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import type { FinancialSummary } from "@/hooks/useFinancialSummary";
import type { CategoryTotal } from "@/lib/expensesByCategory";
import {
  TONE_COLOR,
  buildInsights,
  computeHealthScore,
  scoreTone,
  tint,
} from "@/lib/dashboardInsights";
import type { Expense, Goal } from "@/types/budget";
import { DashboardCard } from "./DashboardCard";

interface InsightsCardProps {
  financials: FinancialSummary;
  expenses: Expense[];
  categoryTotals: CategoryTotal[];
  goals: Goal[];
  order?: number;
}

const SCORE_LABEL = { good: "Excellente", warning: "Correcte", danger: "Fragile", neutral: "—" } as const;

function ScoreRing({ score, color }: { score: number; color: string }) {
  const r = 24;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-[60px] w-[60px] flex-shrink-0">
      <svg viewBox="0 0 60 60" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="30" cy="30" r={r} fill="none" strokeWidth="5" stroke="rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.08)" />
        <circle
          cx="30"
          cy="30"
          r={r}
          fill="none"
          strokeWidth="5"
          stroke={color}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (score / 100) * c}
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-foreground tabular-nums">
        {score}
      </span>
    </div>
  );
}

/**
 * Santé financière + points d'attention dans une seule carte : un score
 * lisible d'un coup d'œil, trois conseils au plus, le détail sur demande.
 */
export function InsightsCard({ financials, expenses, categoryTotals, goals, order = 1 }: InsightsCardProps) {
  const [showDetail, setShowDetail] = useState(false);
  const { score, metrics } = computeHealthScore(financials);
  const tone = scoreTone(score);
  const insights = buildInsights(expenses, categoryTotals, financials.depensesPayees, goals);

  return (
    <DashboardCard title="À retenir" order={order}>
      <div className="flex items-center gap-4">
        <ScoreRing score={score} color={TONE_COLOR[tone]} />
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">Santé financière</p>
          <p className="text-base font-semibold text-foreground">{SCORE_LABEL[tone]}</p>
          <button
            type="button"
            onClick={() => setShowDetail((v) => !v)}
            aria-expanded={showDetail}
            className="mt-0.5 text-xs font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
          >
            {showDetail ? "Masquer le détail" : "Voir le détail"}
          </button>
        </div>
      </div>

      {showDetail && (
        <ul className="animate-dash-rise mt-4 flex flex-col gap-2.5">
          {metrics.map((m) => (
            <li key={m.label}>
              <div className="flex justify-between text-xs">
                <span className="text-muted-foreground">{m.label}</span>
                <span className="font-semibold text-foreground tabular-nums">{m.value} %</span>
              </div>
              <div
                className="mt-1 h-1.5 overflow-hidden rounded-full"
                style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.07)" }}
              >
                <div
                  className="animate-dash-grow h-full rounded-full"
                  style={{ width: `${m.value}%`, background: TONE_COLOR[scoreTone(m.value)] }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <div
        className="mt-5 border-t pt-4"
        style={{ borderColor: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.08)" }}
      >
        {insights.length === 0 ? (
          <p className="flex items-start gap-2.5 text-sm text-foreground">
            <span style={{ color: "var(--color-primary)" }} className="mt-0.5">
              <Icon i="check-circle" size={16} />
            </span>
            Rien à signaler pour l'instant. Continuez comme ça.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {insights.map((ins) => (
              <li key={ins.text} className="flex items-start gap-2.5">
                <span
                  className="mt-px flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md"
                  style={{ background: tint(TONE_COLOR[ins.tone], 14), color: TONE_COLOR[ins.tone] }}
                >
                  <Icon i={ins.icon} size={13} />
                </span>
                <p className="text-[13px] leading-snug text-foreground">{ins.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Link
        to="/app/conseiller-ia"
        className="mt-5 flex items-center justify-center gap-2 rounded-md border px-3 py-2.5 text-xs font-semibold transition-colors hover:bg-black/[0.03]"
        style={{ color: "var(--color-primary)", borderColor: tint("var(--color-primary)", 30) }}
      >
        <Icon i="sparkles" size={14} />
        Demander conseil à Iwadu
      </Link>
    </DashboardCard>
  );
}
