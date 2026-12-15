import { useState } from "react";
import { clsx } from "clsx";
import type { MonthlyTrendPoint } from "@/hooks/useMonthlyTrend";
import type { CategoryTotal } from "@/lib/expensesByCategory";
import { formatMontant } from "@/lib/formatters";
import { DashboardCard } from "./DashboardCard";

type Tab = "evolution" | "categories";

interface MoneyFlowCardProps {
  trend: MonthlyTrendPoint[];
  categoryTotals: CategoryTotal[];
  totalDepenses: number;
  devise: string;
  order?: number;
}

const INCOME_COLOR = "var(--color-primary)";
const EXPENSE_COLOR = "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.28)";

function Tabs({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: "evolution", label: "Évolution" },
    { id: "categories", label: "Catégories" },
  ];
  return (
    <div
      role="tablist"
      aria-label="Vue du graphique"
      className="inline-flex flex-shrink-0 rounded-md p-0.5"
      style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.06)" }}
    >
      {tabs.map((t) => {
        const active = value === t.id;
        return (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.id)}
            className={clsx(
              "rounded-[6px] px-3 py-1.5 text-xs font-medium transition-all",
              active ? "text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
            style={active ? { background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.95)" } : undefined}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

function Evolution({ points, devise }: { points: MonthlyTrendPoint[]; devise: string }) {
  // null = mois en cours (dernier point), même si les données arrivent après le montage.
  const [hovered, setSelected] = useState<number | null>(null);
  if (points.length === 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Pas encore assez de données.</p>;
  }
  const selected = Math.min(hovered ?? points.length - 1, points.length - 1);
  const max = Math.max(1, ...points.flatMap((p) => [p.totalRevenus, p.totalDepenses]));
  const current = points[selected];

  return (
    <div>
      <div className="flex h-40 items-end gap-2 sm:gap-4" role="group" aria-label="Revenus et dépenses par mois">
        {points.map((p, i) => {
          const active = i === selected;
          return (
            <button
              key={p.monthStart}
              type="button"
              onClick={() => setSelected(i)}
              onMouseEnter={() => setSelected(i)}
              onFocus={() => setSelected(i)}
              aria-pressed={active}
              aria-label={`${p.label} : revenus ${formatMontant(p.totalRevenus, devise)}, dépenses ${formatMontant(p.totalDepenses, devise)}`}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-2 rounded-md outline-offset-2"
            >
              <div
                className="flex w-full flex-1 items-end justify-center gap-1 rounded-md px-1 transition-colors"
                style={{ background: active ? "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.04)" : undefined }}
              >
                {[
                  { v: p.totalRevenus, c: INCOME_COLOR },
                  { v: p.totalDepenses, c: EXPENSE_COLOR },
                ].map((bar, j) => (
                  <span
                    key={j}
                    className="animate-dash-grow-y w-full max-w-[18px] rounded-t-[4px] transition-opacity"
                    style={{
                      height: `${Math.max(2, (bar.v / max) * 100)}%`,
                      background: bar.c,
                      opacity: active ? 1 : 0.55,
                      animationDelay: `${i * 50}ms`,
                    }}
                  />
                ))}
              </div>
              <span
                className={clsx(
                  "text-[11px] capitalize",
                  active ? "font-semibold text-foreground" : "text-muted-foreground"
                )}
              >
                {p.label.replace(".", "")}
              </span>
            </button>
          );
        })}
      </div>

      <div
        className="mt-4 grid grid-cols-3 gap-3 rounded-md p-3"
        style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.035)" }}
        aria-live="polite"
      >
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-sm" style={{ background: INCOME_COLOR }} /> Revenus
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-foreground tabular-nums">
            {formatMontant(current.totalRevenus, devise)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="h-2 w-2 rounded-sm" style={{ background: EXPENSE_COLOR }} /> Dépenses
          </p>
          <p className="mt-0.5 truncate text-sm font-semibold text-foreground tabular-nums">
            {formatMontant(current.totalDepenses, devise)}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground capitalize">Solde · {current.label.replace(".", "")}</p>
          <p
            className="mt-0.5 truncate text-sm font-semibold tabular-nums"
            style={{ color: current.solde < 0 ? "var(--color-danger)" : "var(--color-primary)" }}
          >
            {current.solde > 0 ? "+" : ""}
            {formatMontant(current.solde, devise)}
          </p>
        </div>
      </div>
    </div>
  );
}

function Categories({ data, total, devise }: { data: CategoryTotal[]; total: number; devise: string }) {
  if (data.length === 0 || total <= 0) {
    return <p className="py-10 text-center text-sm text-muted-foreground">Aucune dépense payée ce mois-ci.</p>;
  }
  const max = Math.max(1, ...data.map((d) => d.montant));
  return (
    <ul className="flex flex-col gap-3.5">
      {data.map((c, i) => {
        const pct = Math.round((c.montant / total) * 100);
        return (
          <li key={c.nom}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: c.couleur }} />
                <span className="truncate text-foreground">{c.nom}</span>
              </span>
              <span className="flex flex-shrink-0 items-baseline gap-2">
                <span className="font-semibold text-foreground tabular-nums">{formatMontant(c.montant, devise)}</span>
                <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{pct} %</span>
              </span>
            </div>
            <div
              className="mt-1.5 h-1.5 overflow-hidden rounded-full"
              style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.06)" }}
            >
              <div
                className="animate-dash-grow h-full rounded-full"
                style={{ width: `${(c.montant / max) * 100}%`, background: c.couleur, animationDelay: `${i * 60}ms` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Un seul graphique à la fois : l'évolution sur 6 mois ou la répartition du mois. */
export function MoneyFlowCard({ trend, categoryTotals, totalDepenses, devise, order = 2 }: MoneyFlowCardProps) {
  const [tab, setTab] = useState<Tab>("evolution");
  return (
    <DashboardCard
      title={tab === "evolution" ? "Revenus et dépenses" : "Où part votre argent"}
      subtitle={tab === "evolution" ? `${trend.length} derniers mois` : "Dépenses payées ce mois-ci"}
      headerRight={<Tabs value={tab} onChange={setTab} />}
      order={order}
    >
      <div key={tab}>
        {tab === "evolution" ? (
          <Evolution points={trend} devise={devise} />
        ) : (
          <Categories data={categoryTotals} total={totalDepenses} devise={devise} />
        )}
      </div>
    </DashboardCard>
  );
}
