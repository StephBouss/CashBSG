import { useMemo } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatMontant } from "@/lib/formatters";
import { initials } from "@/lib/adminFormat";
import { PLAN_LABELS } from "@/lib/plan";
import {
  formatDayLibreville,
  formatMonthLong,
  formatMonthShort,
  librevilleMonth,
  variation,
  type KpiSeriesPoint,
} from "@/lib/adminKpis";
import { billingLabel, type SubscriptionRevenue } from "@/lib/subscriptionRevenue";
import { useAdminBusinessKpis, useAdminKpiSeries } from "@/hooks/useAdminKpis";
import type { AdminUserRow } from "@/hooks/useAdminDashboard";

export const REVENUE_COLOR = "#059669";

const planLabel = (plan: string) => PLAN_LABELS[plan as keyof typeof PLAN_LABELS] ?? plan;
const pct = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0 });

/** Carte large en tête des KPI : MRR, ARR et abonnés payants. */
export function SubscriptionRevenueCard({
  revenue,
  isLoading,
  error,
}: {
  revenue: SubscriptionRevenue | null;
  isLoading: boolean;
  error: Error | null;
}) {
  return (
    <>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: `${REVENUE_COLOR}18`, border: `1px solid ${REVENUE_COLOR}30` }}
          >
            <Icon i="repeat" size={16} style={{ color: REVENUE_COLOR }} />
          </div>
          <p className="text-xs font-medium text-muted-foreground leading-snug">
            Chiffre d&apos;affaires des abonnements
            {revenue && !error && (
              <span className="whitespace-nowrap">
                {" "}· {revenue.subscribers} abonné{revenue.subscribers > 1 ? "s" : ""} payant{revenue.subscribers > 1 ? "s" : ""}
              </span>
            )}
          </p>
        </div>
        <Icon i="chevron-right" size={14} style={{ color: "#B0B0C0" }} />
      </div>
      {error ? (
        <p className="text-sm" style={{ color: "#EF4444" }}>Indisponible pour le moment.</p>
      ) : isLoading || !revenue ? (
        <p className="text-sm text-muted-foreground">Chargement…</p>
      ) : (
        <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
          <div>
            <p className="text-lg sm:text-xl font-semibold text-foreground font-headings leading-tight">{formatMontant(revenue.mrr)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">MRR (revenu mensuel récurrent)</p>
          </div>
          <div>
            <p className="text-base sm:text-lg font-semibold font-headings leading-tight" style={{ color: REVENUE_COLOR }}>
              {formatMontant(revenue.arr)}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">ARR (sur 12 mois)</p>
          </div>
        </div>
      )}
    </>
  );
}

function Stat({ label, value, hint, color }: { label: string; value: string; hint?: string; color?: string }) {
  return (
    <div className="rounded-lg px-4 py-3" style={{ background: "rgba(0,0,0,0.035)", border: "1px solid rgba(0,0,0,0.06)" }}>
      <p className="text-lg font-semibold font-headings leading-tight text-foreground" style={{ color }}>{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
      {hint && <p className="text-[11px] text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

function SectionTitle({ children }: { children: string }) {
  return <h3 className="text-sm font-semibold text-foreground mb-2">{children}</h3>;
}

function MrrHistory({ series }: { series: KpiSeriesPoint[] }) {
  // On part du premier mois avec du MRR : les mois d'avant le lancement n'apportent rien.
  const first = series.findIndex((p) => p.mrr > 0);
  const points = first === -1 ? [] : series.slice(first);
  const max = Math.max(...points.map((p) => p.mrr), 1);
  if (points.length === 0) {
    return <p className="text-xs text-muted-foreground">Pas encore d&apos;historique de MRR.</p>;
  }
  return (
    <ul className="space-y-1.5">
      {points.map((p) => (
        <li key={p.month} className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 text-xs">
          <span className="text-muted-foreground capitalize">{formatMonthShort(p.month)}</span>
          <span className="h-2 rounded-full overflow-hidden" style={{ background: `${REVENUE_COLOR}14` }}>
            <span className="block h-full rounded-full" style={{ width: `${(p.mrr / max) * 100}%`, background: REVENUE_COLOR }} />
          </span>
          <span className="font-medium text-foreground tabular-nums text-right min-w-[6.5rem]">{formatMontant(p.mrr)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Détail pour la modale : synthèse, répartition par formule, historique et abonnements en cours. */
export function SubscriptionRevenueDetail({ revenue, users }: { revenue: SubscriptionRevenue; users: AdminUserRow[] }) {
  const month = librevilleMonth();
  const kpis = useAdminBusinessKpis(month);
  const series = useAdminKpiSeries(12);
  const byId = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);

  const points = series.data ?? [];
  const prevMrr = points.length >= 2 ? points[points.length - 2].mrr : null;
  const growth = variation(revenue.mrr, prevMrr);
  const cur = kpis.data?.current;
  const prev = kpis.data?.previous;
  const offeredByPlan = new Map((cur?.subscribers.by_plan ?? []).map((b) => [b.plan, b.offered ?? 0]));
  const offeredTotal = cur?.subscribers.offered ?? null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <Stat label="MRR · revenu mensuel récurrent" value={formatMontant(revenue.mrr)} color={REVENUE_COLOR} />
        <Stat label="ARR · MRR × 12" value={formatMontant(revenue.arr)} />
        <Stat
          label="Croissance du MRR"
          value={growth.kind === "none" ? "—" : growth.label === "nouveau" ? "Nouveau" : growth.label}
          hint={prevMrr != null ? `Fin du mois précédent : ${formatMontant(prevMrr)}` : undefined}
          color={growth.kind === "up" ? REVENUE_COLOR : growth.kind === "down" ? "#EF4444" : undefined}
        />
        <Stat
          label={`Encaissé en ${formatMonthLong(month)}`}
          value={cur ? formatMontant(cur.revenue.amount) : "…"}
          hint={prev ? `Mois précédent : ${formatMontant(prev.revenue.amount)} · net des frais de paiement` : "Net des frais de paiement"}
        />
        <Stat
          label="Abonnés payants"
          value={`${revenue.subscribers}`}
          hint={offeredTotal != null ? `+ ${offeredTotal} en accès offert (sans revenu)` : undefined}
        />
        <Stat label="Revenu moyen par abonné (mois)" value={revenue.arpa != null ? formatMontant(revenue.arpa) : "—"} />
      </div>

      <section>
        <SectionTitle>Par formule en cours</SectionTitle>
        {revenue.byPlan.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun abonnement payant en cours.</p>
        ) : (
          <>
          <ul className="sm:hidden rounded-lg" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
            {revenue.byPlan.map((p, i) => (
              <li key={p.plan} className="px-4 py-3" style={i ? { borderTop: "1px solid rgba(0,0,0,0.06)" } : undefined}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-foreground">{planLabel(p.plan)}</span>
                  <span className="text-sm font-semibold whitespace-nowrap" style={{ color: REVENUE_COLOR }}>{formatMontant(p.mrr)}</span>
                </div>
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: `${REVENUE_COLOR}14` }}>
                    <span className="block h-full rounded-full" style={{ width: `${p.share * 100}%`, background: REVENUE_COLOR }} />
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">{pct.format(p.share)}</span>
                </div>
                <p className="text-xs text-muted-foreground mt-1.5">
                  {p.subscribers} payant{p.subscribers > 1 ? "s" : ""}
                  {p.yearly > 0 && ` (dont ${p.yearly} annuel${p.yearly > 1 ? "s" : ""})`} · {offeredByPlan.get(p.plan) ?? 0} offert
                  {(offeredByPlan.get(p.plan) ?? 0) > 1 ? "s" : ""} · ARR {formatMontant(p.arr)}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block overflow-x-auto rounded-lg" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground whitespace-nowrap" style={{ background: "rgba(0,0,0,0.03)" }}>
                  <th scope="col" className="px-4 py-2 text-left font-medium">Formule</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Abonnés payants</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">Offerts</th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">MRR</th>
                  <th scope="col" className="px-3 py-2 text-left font-medium">Part du MRR</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">ARR</th>
                </tr>
              </thead>
              <tbody>
                {revenue.byPlan.map((p) => (
                  <tr key={p.plan} style={{ borderTop: "1px solid rgba(0,0,0,0.06)" }}>
                    <th scope="row" className="px-4 py-2.5 text-left font-medium text-foreground whitespace-nowrap">{planLabel(p.plan)}</th>
                    <td className="px-3 py-2.5 text-right text-foreground whitespace-nowrap">
                      {p.subscribers}
                      {p.yearly > 0 && <span className="text-xs text-muted-foreground"> (dont {p.yearly} annuel{p.yearly > 1 ? "s" : ""})</span>}
                    </td>
                    <td className="px-3 py-2.5 text-right text-muted-foreground">{offeredByPlan.get(p.plan) ?? 0}</td>
                    <td className="px-3 py-2.5 text-right font-semibold whitespace-nowrap" style={{ color: REVENUE_COLOR }}>{formatMontant(p.mrr)}</td>
                    <td className="px-3 py-2.5 min-w-[8rem]">
                      <div className="flex items-center gap-2">
                        <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: `${REVENUE_COLOR}14` }}>
                          <span className="block h-full rounded-full" style={{ width: `${p.share * 100}%`, background: REVENUE_COLOR }} />
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums w-9 text-right">{pct.format(p.share)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right text-foreground whitespace-nowrap">{formatMontant(p.arr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <section>
        <SectionTitle>Évolution du MRR (fin de mois)</SectionTitle>
        {series.isLoading ? <p className="text-xs text-muted-foreground">Chargement…</p> : <MrrHistory series={points} />}
      </section>

      <section>
        <SectionTitle>{`Abonnements en cours (${revenue.subscriptions.length})`}</SectionTitle>
        {revenue.subscriptions.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun abonnement payant en cours.</p>
        ) : (
          <ul className="rounded-lg" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
            {revenue.subscriptions.map((s, i) => {
              const u = byId.get(s.userId);
              return (
                <li
                  key={s.userId}
                  className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 py-3"
                  style={i ? { borderTop: "1px solid rgba(0,0,0,0.06)" } : undefined}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0"
                      style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))" }}
                    >
                      {initials(u?.nom ?? null, u?.email ?? null)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{u?.nom || u?.email || "Compte supprimé"}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {planLabel(s.plan)} · {billingLabel(s)} · {formatMontant(s.amountXaf)} payés
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-x-4 gap-y-1 text-xs pl-11 sm:pl-0">
                    <span className="text-muted-foreground whitespace-nowrap">Jusqu&apos;au {formatDayLibreville(s.planExpiresAt)}</span>
                    <span className="font-semibold whitespace-nowrap" style={{ color: REVENUE_COLOR }}>{formatMontant(Math.round(s.mrr))} / mois</span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Calcul : chaque abonnement payé et en cours est ramené au mois (annuel ÷ 12, forfait de plusieurs mois ÷ nombre de
        mois), sur le montant facturé au client. Les accès offerts, les paiements de test et les comptes administrateurs sont
        exclus. L&apos;ARR est le MRR actuel multiplié par 12.
      </p>
    </div>
  );
}
