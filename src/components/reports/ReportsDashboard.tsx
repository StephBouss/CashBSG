import { useState } from "react";
import { useMonthlyTrend } from "@/hooks/useMonthlyTrend";
import { useCategoryTotalsRange } from "@/hooks/useCategoryTotalsRange";
import { useFinancialSummary, ZERO_FINANCIAL_SUMMARY } from "@/hooks/useFinancialSummary";
import { useGoals } from "@/hooks/useGoals";
import { useProfile } from "@/hooks/useProfile";
import { Icon } from "@/components/ui/Icon";
import { formatMontant } from "@/lib/formatters";
import { effectivePlan, reportPeriodsFor } from "@/lib/plan";
import { findPlanEntry, usePlanCatalog } from "@/hooks/usePlanCatalog";

// Toutes les périodes existantes ; celles hors du niveau de rapports du plan
// (plan_catalog.reports_level) sont affichées verrouillées.
const ALL_PERIODS = reportPeriodsFor("advanced");
const REQUIRED_PLAN: Record<string, string> = { trimestre: "Essentiel", annee: "Essentiel", "deux-ans": "Pro" };

export function ReportsDashboard() {
  const { data: profile } = useProfile();
  const devise = profile?.devise ?? "FCFA";
  const { data: catalog } = usePlanCatalog();
  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";
  const reportsLevel = findPlanEntry(catalog, plan)?.reportsLevel ?? "summary";
  const allowedKeys = new Set(reportPeriodsFor(reportsLevel).map((p) => p.key));
  const [period, setPeriod] = useState<string>("trimestre");
  const effectivePeriod = allowedKeys.has(period) ? period : "mois";
  const months = ALL_PERIODS.find((p) => p.key === effectivePeriod)!.months;
  const hasLockedPeriods = allowedKeys.size < ALL_PERIODS.length;

  const { data: trend = [] } = useMonthlyTrend(months);
  const { totals: categoryTotals } = useCategoryTotalsRange(months);
  const { data: goals = [] } = useGoals();
  const { data: financials = ZERO_FINANCIAL_SUMMARY } = useFinancialSummary(new Date(), months);

  // P0.4 — l'épargne nette vient des mouvements d'épargne réels
  // (financial_summary, même source que le Dashboard), plus jamais d'un
  // simple revenus - dépenses.
  const totalRevenus = financials.revenusEncaisses;
  const totalDepenses = financials.depensesPayees;
  const epargneNette = financials.epargnePeriode;
  const tauxEpargne = totalRevenus > 0 ? Math.round((epargneNette / totalRevenus) * 100) : 0;

  const soldeDebut = trend[0]?.solde ?? 0;
  const soldeFin = trend[trend.length - 1]?.solde ?? 0;
  const variation = trend.reduce((s, p) => s + p.solde, 0);

  const maxBar = Math.max(1, ...trend.flatMap((p) => [p.totalRevenus, p.totalDepenses]));
  const totalCategorized = categoryTotals.reduce((s, c) => s + c.montant, 0);

  const previousHalf = trend.slice(0, Math.floor(trend.length / 2));
  const recentHalf = trend.slice(Math.floor(trend.length / 2));
  // P0.4 — l'évolution affichée sous "Tendance d'épargne" et dans les
  // Insights doit porter sur l'épargne réelle (epargneNette), pas sur le
  // solde revenus/dépenses du "Flux de trésorerie" (carte séparée).
  const previousAvgEpargne =
    previousHalf.length > 0 ? previousHalf.reduce((s, p) => s + p.epargneNette, 0) / previousHalf.length : 0;
  const recentAvgEpargne =
    recentHalf.length > 0 ? recentHalf.reduce((s, p) => s + p.epargneNette, 0) / recentHalf.length : 0;
  const soldeEvolutionPct =
    previousAvgEpargne !== 0
      ? Math.round(((recentAvgEpargne - previousAvgEpargne) / Math.abs(previousAvgEpargne)) * 100)
      : null;

  const goalCandidate = [...goals]
    .filter((g) => g.contributionMensuelle > 0 && g.montantEpargne < g.montantCible)
    .sort(
      (a, b) =>
        (a.montantCible - a.montantEpargne) / a.contributionMensuelle -
        (b.montantCible - b.montantEpargne) / b.contributionMensuelle
    )[0];

  return (
    <div>
      {/* Period selector */}
      <div className="flex items-center justify-end mb-6 px-2">
        <div className="flex gap-2 flex-wrap justify-end">
          {ALL_PERIODS.map((p) => {
            const isLocked = !allowedKeys.has(p.key);
            return (
              <button
                key={p.key}
                onClick={() => !isLocked && setPeriod(p.key)}
                disabled={isLocked}
                title={isLocked ? `Disponible à partir de la formule ${REQUIRED_PLAN[p.key]}` : undefined}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium disabled:cursor-not-allowed"
                style={
                  effectivePeriod === p.key
                    ? { background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.3)", color: "var(--color-primary)" }
                    : {
                        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
                        border: "1px solid rgba(0,0,0,0.08)",
                        color: isLocked ? "var(--color-muted-foreground, #9CA3AF)" : "var(--color-ink)",
                        opacity: isLocked ? 0.6 : 1,
                      }
                }
              >
                {isLocked && <Icon i="lock" size={12} />}
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {hasLockedPeriods && (
        <div
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg mb-6 text-xs"
          style={{ background: "rgba(124,58,237,0.08)", border: "1px solid rgba(124,58,237,0.18)", color: "#7C3AED" }}
        >
          <Icon i="lock" size={13} />
          {reportsLevel === "summary"
            ? "Votre formule affiche le résumé du mois. Les rapports trimestriels et annuels sont inclus dans Essentiel, les rapports sur 2 ans dans Pro et Duo."
            : "Les rapports sur 2 ans et l'historique complet sont inclus dans Pro et Duo."}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="p-4 rounded-lg" style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)" }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Revenus totaux</p>
              <p className="text-lg font-semibold text-primary mt-2">{formatMontant(totalRevenus, devise)}</p>
            </div>
            <Icon i="trending-up" size={24} style={{ color: "var(--color-primary)" }} />
          </div>
        </div>
        <div className="p-4 rounded-lg" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)" }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Dépenses totales</p>
              <p className="text-lg font-semibold" style={{ color: "#EF4444" }}>{formatMontant(totalDepenses, devise)}</p>
            </div>
            <Icon i="trending-down" size={24} style={{ color: "#EF4444" }} />
          </div>
        </div>
        <div className="p-4 rounded-lg" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Épargne nette</p>
              <p className="text-lg font-semibold" style={{ color: "var(--color-secondary)" }}>{formatMontant(epargneNette, devise)}</p>
            </div>
            <Icon i="bar-chart-2" size={24} style={{ color: "var(--color-secondary)" }} />
          </div>
        </div>
        <div className="p-4 rounded-lg" style={{ background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.2)" }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Taux épargne</p>
              <p className="text-lg font-semibold" style={{ color: "#A855F7" }}>{tauxEpargne}%</p>
            </div>
            <Icon i="pie-chart" size={24} style={{ color: "#A855F7" }} />
          </div>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        <div
          className="p-6 rounded-lg"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)", backdropFilter: "blur(32px)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)", boxShadow: "0 8px 32px rgba(120,120,180,0.09)" }}
        >
          <h3 className="text-sm font-semibold text-foreground mb-4">Revenus vs Dépenses</h3>
          <div className="flex items-end justify-around gap-3 px-4" style={{ height: "240px", background: "rgba(0,0,0,0.04)", borderRadius: "8px", padding: "16px" }}>
            {trend.map((p) => (
              <div key={p.monthStart} className="flex flex-col items-center gap-1 flex-1">
                <div className="flex items-end gap-1" style={{ height: "180px" }}>
                  <div
                    style={{
                      width: "10px",
                      height: `${Math.max(4, (p.totalRevenus / maxBar) * 180)}px`,
                      background: "linear-gradient(180deg, var(--color-primary), var(--color-primary-dark))",
                      borderRadius: "4px",
                    }}
                  />
                  <div
                    style={{
                      width: "10px",
                      height: `${Math.max(4, (p.totalDepenses / maxBar) * 180)}px`,
                      background: "linear-gradient(180deg, #EF4444, #DC2626)",
                      borderRadius: "4px",
                    }}
                  />
                </div>
                <span className="text-muted-foreground" style={{ fontSize: "10px" }}>{p.label}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-4 mt-4 text-xs">
            <div className="flex items-center gap-2">
              <div style={{ width: "12px", height: "12px", borderRadius: "2px", background: "var(--color-primary)" }} />
              <span className="text-muted-foreground">Revenus</span>
            </div>
            <div className="flex items-center gap-2">
              <div style={{ width: "12px", height: "12px", borderRadius: "2px", background: "#EF4444" }} />
              <span className="text-muted-foreground">Dépenses</span>
            </div>
          </div>
        </div>

        <div
          className="p-6 rounded-lg"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)", backdropFilter: "blur(32px)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)", boxShadow: "0 8px 32px rgba(120,120,180,0.09)" }}
        >
          <h3 className="text-sm font-semibold text-foreground mb-4">Tendance d'épargne</h3>
          <div className="flex items-end justify-around gap-3" style={{ height: "240px", background: "rgba(0,0,0,0.04)", borderRadius: "8px", padding: "16px" }}>
            {trend.map((p) => {
              const maxEpargne = Math.max(1, ...trend.map((t) => Math.abs(t.epargneNette)));
              return (
                <div key={p.monthStart} className="flex-1 flex flex-col items-center gap-1">
                  <div
                    style={{
                      width: "60%",
                      height: `${Math.max(4, (Math.abs(p.epargneNette) / maxEpargne) * 190)}px`,
                      background: p.epargneNette >= 0 ? "linear-gradient(180deg, var(--color-secondary), var(--color-secondary-dark))" : "linear-gradient(180deg, #EF4444, #DC2626)",
                      borderRadius: "4px",
                    }}
                  />
                  <span className="text-muted-foreground" style={{ fontSize: "10px" }}>{p.label}</span>
                </div>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            {soldeEvolutionPct === null
              ? "Pas assez de données pour une tendance."
              : `Progression : ${soldeEvolutionPct >= 0 ? "+" : ""}${soldeEvolutionPct}% vs première moitié de la période`}
          </p>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div
          className="p-6 rounded-lg"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)", backdropFilter: "blur(32px)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)", boxShadow: "0 8px 32px rgba(120,120,180,0.09)" }}
        >
          <h3 className="text-sm font-semibold text-foreground mb-4">Top catégories</h3>
          {categoryTotals.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucune dépense sur la période.</p>
          ) : (
            <div className="space-y-3">
              {categoryTotals.slice(0, 4).map((cat) => {
                const pct = totalCategorized > 0 ? Math.round((cat.montant / totalCategorized) * 100) : 0;
                return (
                  <div key={cat.nom}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-medium text-foreground">{cat.nom}</span>
                      <span className="text-xs font-semibold" style={{ color: cat.couleur }}>{pct}%</span>
                    </div>
                    <div style={{ height: "6px", background: `${cat.couleur}20`, borderRadius: "3px", overflow: "hidden" }}>
                      <div style={{ height: "100%", background: cat.couleur, borderRadius: "3px", width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div
          className="p-6 rounded-lg"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)", backdropFilter: "blur(32px)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)", boxShadow: "0 8px 32px rgba(120,120,180,0.09)" }}
        >
          <h3 className="text-sm font-semibold text-foreground mb-4">Flux de trésorerie</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">Solde début de période</span>
              <span className="text-sm font-semibold text-foreground">{formatMontant(soldeDebut, devise)}</span>
            </div>
            <div style={{ padding: "2px", borderRadius: "4px", background: "linear-gradient(90deg, var(--color-primary), var(--color-secondary))" }}>
              <div style={{ padding: "8px", background: "white", borderRadius: "3px", textAlign: "center" }}>
                <p className="text-xs font-medium text-primary">
                  {variation >= 0 ? "+" : ""}
                  {formatMontant(variation, devise)}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-foreground">Solde fin de période</span>
              <span className="text-sm font-semibold" style={{ color: soldeFin >= 0 ? "var(--color-primary)" : "#EF4444" }}>
                {formatMontant(soldeFin, devise)}
              </span>
            </div>
          </div>
        </div>

        <div
          className="p-6 rounded-lg"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)", backdropFilter: "blur(32px)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)", boxShadow: "0 8px 32px rgba(120,120,180,0.09)" }}
        >
          <h3 className="text-sm font-semibold text-foreground mb-4">Insights</h3>
          <div className="space-y-3 text-xs">
            {soldeEvolutionPct !== null && (
              <div
                className="p-2.5 rounded"
                style={{
                  background: soldeEvolutionPct >= 0 ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
                  border: `1px solid ${soldeEvolutionPct >= 0 ? "rgba(16,185,129,0.2)" : "rgba(239,68,68,0.2)"}`,
                }}
              >
                <p className="font-medium text-foreground">
                  {soldeEvolutionPct >= 0 ? "Épargne en hausse" : "Épargne en baisse"}
                </p>
                <p className="text-muted-foreground text-xs mt-1">
                  {soldeEvolutionPct >= 0 ? "+" : ""}
                  {soldeEvolutionPct}% vs début de période
                </p>
              </div>
            )}
            {categoryTotals[0] && (
              <div className="p-2.5 rounded" style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.2)" }}>
                <p className="font-medium text-foreground">Dépense principale</p>
                <p className="text-muted-foreground text-xs mt-1">
                  {categoryTotals[0].nom} ({formatMontant(categoryTotals[0].montant, devise)})
                </p>
              </div>
            )}
            {goalCandidate && (
              <div className="p-2.5 rounded" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
                <p className="font-medium text-foreground">Objectif le plus proche</p>
                <p className="text-muted-foreground text-xs mt-1">
                  {goalCandidate.label} en{" "}
                  {Math.ceil(
                    (goalCandidate.montantCible - goalCandidate.montantEpargne) / goalCandidate.contributionMensuelle
                  )}{" "}
                  mois
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
