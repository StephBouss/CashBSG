import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CreditCard,
  Gauge,
  Hourglass,
  Mail,
  RefreshCw,
  Repeat,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { formatMontant } from "@/lib/formatters";
import { PLAN_LABELS } from "@/lib/plan";
import type { Plan } from "@/types/budget";
import { TARGET_CONVERSION, TARGET_RENEWAL } from "@/lib/adminTargets";
import {
  cohortConversionRate,
  pilotageAlerts,
  pilotageErrorMessage,
  sparkWindow,
  conversionRate,
  formatMonthLong,
  formatRate,
  formatUpdatedAgo,
  librevilleMonth,
  missingReceipts,
  monthlyGoals,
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
import {
  AnimatedNumber,
  IconBadge,
  InfoTip,
  PilotageCard,
  Sparkline,
  TargetBar,
  VariationBadge,
} from "./PilotageUi";
import { STATUS_STYLE, tint } from "./pilotageStyle";

// Tableau de pilotage (lot 1) : 6 indicateurs business du mois, courbe des
// 12 derniers mois et liste des formules à relancer. Chargé à la demande
// (React.lazy) depuis la page Admin pour ne pas alourdir le bundle principal.

type Period = "current" | "previous";

const PLAN_ORDER = ["start", "essentiel", "pro", "duo"];

const fmtInt = (v: number) => v.toLocaleString("fr-FR");
const fmtXaf = (v: number) => formatMontant(Math.round(v));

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
// Carte KPI générique
// ---------------------------------------------------------------------------

function KpiCard({
  id,
  Icon,
  color,
  label,
  definition,
  value,
  footer,
  children,
  sparkValues,
  highlight = false,
}: {
  id?: string;
  Icon: LucideIcon;
  color: string;
  label: string;
  definition: string;
  value: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  sparkValues?: (number | null)[];
  highlight?: boolean;
}) {
  return (
    <PilotageCard id={id} highlight={highlight} className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <IconBadge Icon={Icon} color={color} />
        <h3 className="flex-1 min-w-0 text-sm font-semibold text-foreground leading-tight">{label}</h3>
        <InfoTip label={label} text={definition} />
      </div>
      <div className="text-2xl sm:text-[1.7rem] font-semibold font-headings text-foreground leading-tight tabular-nums break-words">
        {value}
      </div>
      {children}
      {footer}
      {sparkValues && sparkValues.length > 1 && (
        <div className="mt-auto pt-1">
          <Sparkline values={sparkValues} color={color} label={`Évolution sur 6 mois : ${label}`} />
        </div>
      )}
    </PilotageCard>
  );
}

function Dash({ note }: { note: string }) {
  return (
    <span className="flex flex-col">
      <span aria-hidden="true">—</span>
      <span className="text-xs font-normal font-sans text-muted-foreground mt-1">{note}</span>
    </span>
  );
}

function SubLine({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground leading-relaxed">{children}</p>;
}

// ---------------------------------------------------------------------------
// Les 6 cartes
// ---------------------------------------------------------------------------

function KpiGrid({
  cur,
  prev,
  series,
  expiringCount,
  previousLabel,
}: {
  cur: MonthKpis;
  prev: MonthKpis;
  series: KpiSeriesPoint[] | undefined;
  expiringCount: number;
  previousLabel: string;
}) {
  const month = cur.month.slice(0, 7);
  const goals = monthlyGoals(month);

  // 3 — Renouvellement
  const renewal = renewalRate(cur);
  const renewalPrev = renewalRate(prev);
  // 5 — Conversion
  const conv = conversionRate(cur);
  const convPrev = conversionRate(prev);
  const cohortRate = cohortConversionRate(cur);
  // 6 — Paiements
  const success = paymentSuccessRate(cur);
  const successPrev = paymentSuccessRate(prev);
  const missing = missingReceipts(cur);
  const p = cur.payments;
  const settled = p.paid + p.failed + p.expired + p.cancelled + p.pending;

  const plans = PLAN_ORDER.map((plan) => cur.subscribers.by_plan.find((b) => b.plan === plan) ?? { plan, paid: 0, offered: 0 }).filter(
    (b) => b.paid > 0 || (b.offered ?? 0) > 0,
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
      {/* 1 — Chiffre d'affaires */}
      <KpiCard
        highlight
        Icon={Wallet}
        color="var(--color-primary)"
        label="Chiffre d'affaires du mois"
        definition="Somme encaissée (net des frais Mobile Money) sur les paiements réussis du mois, hors paiements de test et comptes admin."
        value={<AnimatedNumber value={cur.revenue.amount} format={fmtXaf} />}
        sparkValues={sparkWindow(series, month, (s) => s.revenue)}
        footer={
          <>
            <VariationBadge variation={variation(cur.revenue.amount, prev.revenue.amount)} previousLabel={previousLabel} />
            <TargetBar value={cur.revenue.amount} target={goals?.revenueXaf ?? null} formatTarget={fmtXaf} />
          </>
        }
      >
        <SubLine>
          {cur.revenue.payments} paiement{cur.revenue.payments > 1 ? "s" : ""} · revenu mensuel récurrent{" "}
          <span className="font-semibold text-foreground">{fmtXaf(cur.subscribers.mrr)}</span>
          {cur.subscribers.offered != null && cur.subscribers.offered > 0 && (
            <> · dont {cur.subscribers.offered} offert{cur.subscribers.offered > 1 ? "s" : ""} hors revenu</>
          )}
        </SubLine>
      </KpiCard>

      {/* 2 — Abonnés payants */}
      <KpiCard
        Icon={Users}
        color="var(--color-secondary)"
        label="Abonnés payants actifs"
        definition="Comptes dont le dernier paiement réussi couvre encore la date du jour (ou la fin du mois pour un mois passé). Les formules offertes sont comptées à part."
        value={<AnimatedNumber value={cur.subscribers.paid} format={fmtInt} />}
        sparkValues={sparkWindow(series, month, (s) => s.paid_subscribers)}
        footer={
          <>
            <VariationBadge variation={variation(cur.subscribers.paid, prev.subscribers.paid)} previousLabel={previousLabel} />
            <TargetBar value={cur.subscribers.paid} target={goals?.activeSubscribers ?? null} formatTarget={fmtInt} />
          </>
        }
      >
        {cur.subscribers.offered != null && <SubLine>+ {cur.subscribers.offered} formule{cur.subscribers.offered > 1 ? "s" : ""} offerte{cur.subscribers.offered > 1 ? "s" : ""}</SubLine>}
        {plans.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Répartition par formule">
            {plans.map((b) => (
              <li
                key={b.plan}
                className="text-xs px-2 py-1 rounded-md text-foreground"
                style={{ background: tint("var(--color-secondary)", 10), border: `1px solid ${tint("var(--color-secondary)", 22)}` }}
              >
                <span className="font-semibold">{PLAN_LABELS[b.plan as Plan] ?? b.plan}</span> {b.paid} payé{b.paid > 1 ? "s" : ""}
                {b.offered != null && b.offered > 0 && <span className="text-muted-foreground"> · {b.offered} offert{b.offered > 1 ? "s" : ""}</span>}
              </li>
            ))}
          </ul>
        )}
      </KpiCard>

      {/* 3 — Renouvellement */}
      <KpiCard
        Icon={Repeat}
        color="#0EA5E9"
        label="Taux de renouvellement"
        definition="Part des formules arrivées à échéance ce mois qui ont été renouvelées par un nouveau paiement entre 7 jours avant et 7 jours après l'échéance."
        value={
          renewal == null ? (
            <Dash note="Pas encore assez d'échéances (5 minimum) pour un taux fiable." />
          ) : (
            <AnimatedNumber value={Math.round(renewal * 100)} format={(v) => `${v} %`} />
          )
        }
        sparkValues={sparkWindow(series, month, (s) => (s.renewal_base >= 5 ? s.renewed / s.renewal_base : null))}
        footer={
          <>
            <VariationBadge variation={rateVariation(renewal, renewalPrev)} previousLabel={previousLabel} />
            <TargetBar value={renewal} target={goals ? TARGET_RENEWAL : null} formatTarget={(t) => formatRate(t)} />
          </>
        }
      >
        <SubLine>
          {cur.renewal.renewed} renouvelée{cur.renewal.renewed > 1 ? "s" : ""} sur {cur.renewal.base} échéance{cur.renewal.base > 1 ? "s" : ""}
          {cur.renewal.pending > 0 && <> · {cur.renewal.pending} encore dans le délai de 7 jours</>}
        </SubLine>
      </KpiCard>

      {/* 4 — À relancer */}
      <KpiCard
        Icon={Hourglass}
        color="#F59E0B"
        label="Formules à relancer"
        definition="Formules (payées ou offertes) qui arrivent à échéance dans les 7 prochains jours : à relancer par WhatsApp avant expiration."
        value={<AnimatedNumber value={expiringCount} format={(v) => `${fmtInt(v)} à relancer`} />}
      >
        <SubLine>Échéance dans les 7 prochains jours, toutes formules confondues.</SubLine>
        <button
          type="button"
          onClick={() => scrollToId("pilotage-relances")}
          className="self-start min-h-10 px-4 rounded-lg text-sm font-semibold text-white"
          style={{ background: "var(--primary-gradient)" }}
        >
          Voir la liste
        </button>
      </KpiCard>

      {/* 5 — Conversion */}
      <KpiCard
        Icon={UserPlus}
        color="#A855F7"
        label="Conversion en payant"
        definition="Nouveaux abonnés payants du mois divisés par les inscrits du mois. La cohorte du mois précédent mesure qui a payé dans les 30 jours suivant son inscription."
        value={
          conv == null ? (
            <Dash note="Aucune inscription sur la période." />
          ) : (
            <AnimatedNumber value={Math.round(conv * 1000)} format={(v) => `${(v / 10).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`} />
          )
        }
        sparkValues={sparkWindow(series, month, (s) => (s.signups > 0 ? s.new_paid / s.signups : null))}
        footer={
          <>
            <VariationBadge variation={rateVariation(conv, convPrev)} previousLabel={previousLabel} />
            <TargetBar value={conv} target={goals ? TARGET_CONVERSION : null} formatTarget={(t) => formatRate(t)} />
          </>
        }
      >
        <SubLine>
          {cur.conversion.new_paid} nouveau{cur.conversion.new_paid > 1 ? "x" : ""} payant{cur.conversion.new_paid > 1 ? "s" : ""} pour {cur.conversion.signups} inscrit
          {cur.conversion.signups > 1 ? "s" : ""}
        </SubLine>
        <SubLine>
          Cohorte {formatMonthLong(cur.conversion.cohort.month.slice(0, 7))} :{" "}
          {cohortRate == null ? "—" : <span className="font-semibold text-foreground">{formatRate(cohortRate)}</span>} ({cur.conversion.cohort.converted}/
          {cur.conversion.cohort.signups} en 30 jours{cur.conversion.cohort.complete ? "" : ", en cours"})
        </SubLine>
      </KpiCard>

      {/* 6 — Santé des paiements */}
      <KpiCard
        id="kpi-paiements"
        Icon={CreditCard}
        color="#EC4899"
        label="Santé des paiements"
        definition="Taux de réussite des paiements lancés ce mois (réussis ÷ paiements terminés, hors attente) et part des reçus envoyés par email."
        value={
          success == null ? (
            <Dash note="Aucun paiement terminé ce mois-ci." />
          ) : (
            <AnimatedNumber value={Math.round(success * 100)} format={(v) => `${v} % réussis`} />
          )
        }
        footer={<VariationBadge variation={rateVariation(success, successPrev)} previousLabel={previousLabel} />}
      >
        <PaymentsBar payments={p} total={settled} />
        {p.pending_stale > 0 && (
          <p className="text-xs inline-flex items-start gap-1.5" style={{ color: "var(--status-warn-text)" }}>
            <AlertTriangle size={13} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
            {p.pending_stale} paiement{p.pending_stale > 1 ? "s" : ""} en attente depuis plus de 2 h
          </p>
        )}
        {missing > 0 ? (
          <p className="text-xs inline-flex items-start gap-1.5 font-medium" style={{ color: "var(--status-bad-text)" }}>
            <Mail size={13} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
            Alerte : {missing} reçu{missing > 1 ? "s" : ""} non envoyé{missing > 1 ? "s" : ""} sur {p.paid} (vérifier RESEND_API_KEY et EMAIL_FROM)
          </p>
        ) : (
          p.paid > 0 && <SubLine>Reçus envoyés : {p.receipts_sent}/{p.paid}</SubLine>
        )}
      </KpiCard>
    </div>
  );
}

function PaymentsBar({ payments: p, total }: { payments: MonthKpis["payments"]; total: number }) {
  const segments = [
    { key: "paid", label: "Réussis", value: p.paid, color: "var(--status-good)" },
    { key: "failed", label: "Échoués", value: p.failed, color: "var(--status-bad)" },
    { key: "expired", label: "Expirés ou annulés", value: p.expired + p.cancelled, color: "var(--color-muted-foreground)" },
    { key: "pending", label: "En attente", value: p.pending, color: "var(--status-warn)" },
  ];
  return (
    <div>
      <div className="flex h-2.5 rounded-full overflow-hidden" style={{ background: "var(--divider)" }} role="img" aria-label={`${p.created} paiements lancés : ${segments.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(", ")}`}>
        {total > 0 &&
          segments.map((s) =>
            s.value > 0 ? <div key={s.key} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} /> : null,
          )}
      </div>
      <ul className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        {segments.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: s.color }} />
            {s.label} <span className="font-semibold text-foreground tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">{p.created} paiement{p.created > 1 ? "s" : ""} lancé{p.created > 1 ? "s" : ""} ce mois</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bloc principal
// ---------------------------------------------------------------------------

function Skeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4" aria-busy="true" aria-label="Chargement des indicateurs">
      {Array.from({ length: 6 }).map((_, i) => (
        <PilotageCard key={i} className="p-5 h-44 motion-safe:animate-pulse">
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
                  onClick={() => scrollToId(a.target)}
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
          />
        )}
      </div>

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
    </section>
  );
}
