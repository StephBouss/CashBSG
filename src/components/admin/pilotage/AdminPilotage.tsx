import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CreditCard,
  Gauge,
  Hourglass,
  RefreshCw,
  Repeat,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { formatMontant } from "@/lib/formatters";
import {
  pilotageAlerts,
  pilotageErrorMessage,
  sparkWindow,
  conversionRate,
  formatMonthLong,
  formatUpdatedAgo,
  librevilleMonth,
  missingReceipts,
  paymentSuccessRate,
  rateVariation,
  renewalRate,
  shiftMonth,
  variation,
  type KpiSeriesPoint,
  type MonthKpis,
} from "@/lib/adminKpis";
import { useAdminBusinessKpis, useAdminExpiringSubscriptions, useAdminKpiSeries } from "@/hooks/useAdminKpis";
import { AdminRevenueChart } from "@/components/admin/AdminRevenueChart";
import { AdminExpiringList } from "./AdminExpiringList";
import AdminUsageSection from "./AdminUsageSection";
import { AdminDetailModal } from "@/components/admin/AdminDetailModal";
import { AnimatedNumber, CompactKpiCard, IconBadge, InfoTip, PilotageCard, VariationBadge } from "./PilotageUi";
import { PilotageKpiDetail } from "./AdminPilotageDetails";
import { KPI_DETAIL_META, STATUS_STYLE, tint, type PilotageKpiKey } from "./pilotageStyle";

// Tableau de pilotage : 6 indicateurs business du mois, courbe des 12
// derniers mois, liste des formules à relancer (lot 1) et section « Usage et
// croissance » (lot 2). Chargé à la demande
// (React.lazy) depuis la page Admin pour ne pas alourdir le bundle principal.

type Period = "current" | "previous";

const fmtInt = (v: number) => v.toLocaleString("fr-FR");
const fmtXaf = (v: number) => formatMontant(Math.round(v));

/** Alertes qui ouvrent directement le détail d'une carte. */
const ALERT_KPI: Record<string, PilotageKpiKey> = { "kpi-paiements": "payments", "pilotage-kpis": "revenue" };

function scrollToId(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(t);
  }, [intervalMs]);
  return now;
}

// ---------------------------------------------------------------------------
// Les 6 cartes (compactes, détail au clic)
// ---------------------------------------------------------------------------

function KpiGrid({
  cur,
  prev,
  series,
  expiringCount,
  previousLabel,
  onOpen,
}: {
  cur: MonthKpis;
  prev: MonthKpis;
  series: KpiSeriesPoint[] | undefined;
  expiringCount: number;
  previousLabel: string;
  onOpen: (kpi: PilotageKpiKey) => void;
}) {
  const month = cur.month.slice(0, 7);

  const renewal = renewalRate(cur);
  const conv = conversionRate(cur);
  const success = paymentSuccessRate(cur);
  const missing = missingReceipts(cur);
  const p = cur.payments;
  const offered = cur.subscribers.offered ?? 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
      <CompactKpiCard
        highlight
        Icon={Wallet}
        color="var(--color-primary)"
        label="Chiffre d'affaires du mois"
        value={<AnimatedNumber value={cur.revenue.amount} format={fmtXaf} />}
        sparkValues={sparkWindow(series, month, (s) => s.revenue)}
        note={
          <>
            {cur.revenue.payments} paiement{cur.revenue.payments > 1 ? "s" : ""} · MRR{" "}
            <span className="font-semibold text-foreground">{fmtXaf(cur.subscribers.mrr)}</span>
          </>
        }
        variation={<VariationBadge variation={variation(cur.revenue.amount, prev.revenue.amount)} previousLabel={previousLabel} />}
        onOpen={() => onOpen("revenue")}
      />

      <CompactKpiCard
        Icon={Users}
        color="var(--color-secondary)"
        label="Abonnés payants actifs"
        value={<AnimatedNumber value={cur.subscribers.paid} format={fmtInt} />}
        sparkValues={sparkWindow(series, month, (s) => s.paid_subscribers)}
        note={offered > 0 ? `+ ${offered} formule${offered > 1 ? "s" : ""} offerte${offered > 1 ? "s" : ""}` : undefined}
        variation={<VariationBadge variation={variation(cur.subscribers.paid, prev.subscribers.paid)} previousLabel={previousLabel} />}
        onOpen={() => onOpen("subscribers")}
      />

      <CompactKpiCard
        Icon={Repeat}
        color="#0EA5E9"
        label="Taux de renouvellement"
        value={renewal == null ? "—" : <AnimatedNumber value={Math.round(renewal * 100)} format={(v) => `${v} %`} />}
        sparkValues={sparkWindow(series, month, (s) => (s.renewal_base >= 5 ? s.renewed / s.renewal_base : null))}
        note={`${cur.renewal.renewed} renouvelée${cur.renewal.renewed > 1 ? "s" : ""} sur ${cur.renewal.base} échéance${cur.renewal.base > 1 ? "s" : ""}`}
        variation={<VariationBadge variation={rateVariation(renewal, renewalRate(prev))} previousLabel={previousLabel} />}
        onOpen={() => onOpen("renewal")}
      />

      <CompactKpiCard
        Icon={Hourglass}
        color="#F59E0B"
        label="Formules à relancer"
        value={<AnimatedNumber value={expiringCount} format={(v) => `${fmtInt(v)} à relancer`} />}
        note="Échéance dans les 7 prochains jours"
        noteTone={expiringCount > 0 ? "warn" : undefined}
        onOpen={() => onOpen("expiring")}
      />

      <CompactKpiCard
        Icon={UserPlus}
        color="#A855F7"
        label="Conversion en payant"
        value={
          conv == null ? (
            "—"
          ) : (
            <AnimatedNumber value={Math.round(conv * 1000)} format={(v) => `${(v / 10).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`} />
          )
        }
        sparkValues={sparkWindow(series, month, (s) => (s.signups > 0 ? s.new_paid / s.signups : null))}
        note={`${cur.conversion.new_paid} payant${cur.conversion.new_paid > 1 ? "s" : ""} pour ${cur.conversion.signups} inscrit${cur.conversion.signups > 1 ? "s" : ""}`}
        variation={<VariationBadge variation={rateVariation(conv, conversionRate(prev))} previousLabel={previousLabel} />}
        onOpen={() => onOpen("conversion")}
      />

      <CompactKpiCard
        id="kpi-paiements"
        Icon={CreditCard}
        color="#EC4899"
        label="Santé des paiements"
        value={success == null ? "—" : <AnimatedNumber value={Math.round(success * 100)} format={(v) => `${v} % réussis`} />}
        note={
          missing > 0
            ? `${missing} reçu${missing > 1 ? "s" : ""} non envoyé${missing > 1 ? "s" : ""} sur ${p.paid}`
            : p.pending_stale > 0
              ? `${p.pending_stale} paiement${p.pending_stale > 1 ? "s" : ""} en attente depuis plus de 2 h`
              : `${p.paid} réussi${p.paid > 1 ? "s" : ""} sur ${p.created} lancé${p.created > 1 ? "s" : ""}`
        }
        noteTone={missing > 0 ? "bad" : p.pending_stale > 0 ? "warn" : undefined}
        variation={<VariationBadge variation={rateVariation(success, paymentSuccessRate(prev))} previousLabel={previousLabel} />}
        onOpen={() => onOpen("payments")}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bloc principal
// ---------------------------------------------------------------------------

function Skeleton() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3" aria-busy="true" aria-label="Chargement des indicateurs">
      {Array.from({ length: 6 }).map((_, i) => (
        <PilotageCard key={i} className="p-4 h-32 motion-safe:animate-pulse">
          <div className="h-4 w-1/2 rounded" style={{ background: "var(--divider)" }} />
          <div className="mt-4 h-7 w-2/3 rounded" style={{ background: "var(--divider)" }} />
          <div className="mt-6 h-2 w-full rounded" style={{ background: "var(--divider)" }} />
        </PilotageCard>
      ))}
    </div>
  );
}

export default function AdminPilotage({ onOpenClient }: { onOpenClient: (id: string) => void }) {
  const [period, setPeriod] = useState<Period>("current");
  const [openKpi, setOpenKpi] = useState<PilotageKpiKey | null>(null);
  const thisMonth = librevilleMonth();
  const month = period === "current" ? thisMonth : shiftMonth(thisMonth, -1);
  const previousLabel = formatMonthLong(shiftMonth(month, -1));

  const queryClient = useQueryClient();
  const kpis = useAdminBusinessKpis(month);
  const series = useAdminKpiSeries(12);
  const expiring = useAdminExpiringSubscriptions(7);
  const now = useNow();

  const error = pilotageErrorMessage(kpis.error);
  const refreshing = kpis.isFetching || series.isFetching || expiring.isFetching;
  const updatedAt = Math.max(kpis.dataUpdatedAt, series.dataUpdatedAt, expiring.dataUpdatedAt);
  const expiringCount = expiring.data?.length ?? kpis.data?.expiring_7d ?? 0;
  const alerts = kpis.data ? pilotageAlerts(kpis.data.current, expiringCount) : [];

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ["admin-kpis"] });

  return (
    <section aria-labelledby="pilotage-title" className="mb-8">
      {/* A — En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <IconBadge Icon={Gauge} color="var(--color-primary)" size={18} />
          <div className="min-w-0">
            <h2 id="pilotage-title" className="text-lg md:text-xl font-headings font-semibold text-foreground">
              Pilotage
            </h2>
            <p className="text-sm text-muted-foreground">
              <span className="capitalize">{formatMonthLong(month)}</span> · objectifs du plan financier
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg p-1" style={{ background: "var(--divider)" }} role="group" aria-label="Période">
            {(
              [
                ["current", "Ce mois-ci"],
                ["previous", "Mois dernier"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className={`min-h-10 px-3 rounded-md text-sm font-medium ${period === value ? "text-foreground shadow-sm" : "text-muted-foreground"}`}
                style={period === value ? { background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.95)" } : undefined}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {updatedAt > 0 ? formatUpdatedAgo(updatedAt, now) : ""}
          </span>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            aria-label="Actualiser les indicateurs"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground disabled:opacity-60"
            style={{ background: "var(--divider)" }}
          >
            <RefreshCw size={16} className={refreshing ? "motion-safe:animate-spin" : ""} aria-hidden="true" />
          </button>
        </div>
      </div>

      {alerts.length > 0 && (
        <ul className="flex flex-wrap gap-2 mb-4" aria-label="Alertes">
          {alerts.map((a) => {
            const style = a.tone === "bad" ? STATUS_STYLE.behind : STATUS_STYLE.on_track;
            return (
              <li key={a.key}>
                <button
                  type="button"
                  onClick={() => {
                    const kpi = ALERT_KPI[a.target];
                    if (kpi && kpis.data) setOpenKpi(kpi);
                    else scrollToId(a.target);
                  }}
                  className="min-h-10 inline-flex items-center gap-1.5 px-3 rounded-full text-xs font-semibold"
                  style={{ background: tint(style.fill, 14), border: `1px solid ${tint(style.fill, 32)}`, color: style.text }}
                >
                  <AlertTriangle size={13} aria-hidden="true" />
                  {a.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* B — Cartes */}
      <div id="pilotage-kpis" className="scroll-mt-24">
        {error ? (
          <PilotageCard className="p-5">
            <p className="text-sm inline-flex items-start gap-2" style={{ color: "var(--status-bad-text)" }}>
              <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              {error}
            </p>
          </PilotageCard>
        ) : kpis.isLoading || !kpis.data ? (
          <Skeleton />
        ) : (
          <KpiGrid
            cur={kpis.data.current}
            prev={kpis.data.previous}
            series={series.data}
            expiringCount={expiringCount}
            previousLabel={previousLabel}
            onOpen={setOpenKpi}
          />
        )}
      </div>

      {openKpi && kpis.data && (
        <AdminDetailModal
          {...KPI_DETAIL_META[openKpi]}
          subtitle={formatMonthLong(month).replace(/^./, (c) => c.toUpperCase())}
          onClose={() => setOpenKpi(null)}
        >
          <PilotageKpiDetail
            kpi={openKpi}
            cur={kpis.data.current}
            prev={kpis.data.previous}
            series={series.data}
            previousLabel={previousLabel}
            expiring={{ rows: expiring.data, isLoading: expiring.isLoading, error: pilotageErrorMessage(expiring.error) }}
            onOpenClient={(id) => {
              setOpenKpi(null);
              onOpenClient(id);
            }}
          />
        </AdminDetailModal>
      )}

      {/* C — Courbe 12 mois */}
      {!error && (
        <PilotageCard className="mt-4 p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <h3 className="flex-1 text-sm font-semibold text-foreground">Chiffre d&apos;affaires et abonnés · 12 derniers mois</h3>
            <InfoTip
              label="Courbe 12 mois"
              text="Barres : chiffre d'affaires encaissé chaque mois. Pointillés : objectif du plan financier. Ligne : abonnés payants actifs en fin de mois."
            />
          </div>
          {series.error ? (
            <p className="text-sm" style={{ color: "var(--status-bad-text)" }}>{pilotageErrorMessage(series.error)}</p>
          ) : series.isLoading || !series.data ? (
            <div className="h-56 rounded-lg motion-safe:animate-pulse" style={{ background: "var(--divider)" }} />
          ) : (
            <AdminRevenueChart series={series.data} />
          )}
        </PilotageCard>
      )}

      {/* D — À relancer cette semaine */}
      {!error && (
        <PilotageCard id="pilotage-relances" className="mt-4 overflow-hidden">
          <div className="flex items-center gap-2 px-4 sm:px-6 pt-4 sm:pt-5 pb-3">
            <IconBadge Icon={Hourglass} color="#F59E0B" />
            <h3 className="flex-1 text-sm font-semibold text-foreground">À relancer cette semaine</h3>
            {expiring.data && (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-foreground" style={{ background: tint("#F59E0B", 16) }}>
                {expiring.data.length} à relancer
              </span>
            )}
          </div>
          <AdminExpiringList
            rows={expiring.data}
            isLoading={expiring.isLoading}
            error={pilotageErrorMessage(expiring.error)}
            onOpenClient={onOpenClient}
          />
        </PilotageCard>
      )}

      {/* E — Usage et croissance */}
      <AdminUsageSection month={month} previousLabel={previousLabel} />
    </section>
  );
}
