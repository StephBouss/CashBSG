import type { ReactNode } from "react";
import { AlertTriangle, Mail } from "lucide-react";
import { formatMontant } from "@/lib/formatters";
import { PLAN_LABELS } from "@/lib/plan";
import type { Plan } from "@/types/budget";
import { TARGET_CONVERSION, TARGET_RENEWAL } from "@/lib/adminTargets";
import {
  MIN_SAMPLE,
  cohortConversionRate,
  conversionRate,
  formatMonthLong,
  formatMonthShort,
  formatRate,
  missingReceipts,
  monthlyGoals,
  paymentSuccessRate,
  rateVariation,
  renewalRate,
  safeRate,
  variation,
  type ExpiringSubscription,
  type KpiSeriesPoint,
  type MonthKpis,
} from "@/lib/adminKpis";
import { AdminExpiringList } from "./AdminExpiringList";
import { TargetBar, VariationBadge } from "./PilotageUi";
import type { PilotageKpiKey } from "./pilotageStyle";

// Contenu des fenêtres de détail des 6 cartes du pilotage : définition,
// chiffres du mois comparés au mois précédent, objectif et historique.

const PLAN_ORDER = ["start", "essentiel", "pro", "duo"];

const fmtInt = (v: number) => v.toLocaleString("fr-FR");
const fmtXaf = (v: number) => formatMontant(Math.round(v));
const ROW_BORDER = { borderTop: "1px solid var(--divider)" };

// ---------------------------------------------------------------------------
// Briques
// ---------------------------------------------------------------------------

function Definition({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground leading-relaxed">{children}</p>;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="text-sm font-semibold text-foreground mb-3">{title}</h3>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg px-3 py-2.5 min-w-0" style={{ background: "var(--divider)" }}>
      <p className="text-xs text-muted-foreground leading-snug">{label}</p>
      <p className="mt-1 text-lg font-semibold font-headings text-foreground tabular-nums leading-tight break-words">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground leading-snug">{hint}</p>}
    </div>
  );
}

function StatGrid({ children }: { children: ReactNode }) {
  return <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2">{children}</div>;
}

/** Tableau d'historique : 6 derniers mois jusqu'au mois affiché, le plus récent en haut. */
function HistoryTable({
  series,
  month,
  columns,
}: {
  series: KpiSeriesPoint[] | undefined;
  month: string;
  columns: { label: string; cell: (p: KpiSeriesPoint) => ReactNode }[];
}) {
  if (!series) return <p className="text-sm text-muted-foreground">Historique en cours de chargement…</p>;
  const rows = series
    .filter((p) => p.month.slice(0, 7) <= month)
    .slice(-6)
    .reverse();
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">Pas encore d&apos;historique.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="text-left font-medium pb-2 pr-3">
              Mois
            </th>
            {columns.map((c) => (
              <th key={c.label} scope="col" className="text-right font-medium pb-2 pl-3 whitespace-nowrap">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.month} style={ROW_BORDER}>
              <th scope="row" className="text-left font-medium text-foreground py-2 pr-3 capitalize whitespace-nowrap">
                {formatMonthShort(p.month.slice(0, 7))}
              </th>
              {columns.map((c) => (
                <td key={c.label} className="text-right tabular-nums text-foreground py-2 pl-3 whitespace-nowrap">
                  {c.cell(p)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function rateCell(num: number, den: number, min = 1) {
  const r = safeRate(num, den, min);
  return r == null ? <span className="text-muted-foreground">—</span> : formatRate(r);
}

// ---------------------------------------------------------------------------
// Barre de répartition des paiements (aussi utilisée par la carte)
// ---------------------------------------------------------------------------

export function PaymentsBar({ payments: p }: { payments: MonthKpis["payments"] }) {
  const total = p.paid + p.failed + p.expired + p.cancelled + p.pending;
  const segments = [
    { key: "paid", label: "Réussis", value: p.paid, color: "var(--status-good)" },
    { key: "failed", label: "Échoués", value: p.failed, color: "var(--status-bad)" },
    { key: "expired", label: "Expirés ou annulés", value: p.expired + p.cancelled, color: "var(--color-muted-foreground)" },
    { key: "pending", label: "En attente", value: p.pending, color: "var(--status-warn)" },
  ];
  return (
    <div>
      <div
        className="flex h-2.5 rounded-full overflow-hidden"
        style={{ background: "var(--divider)" }}
        role="img"
        aria-label={`${p.created} paiements lancés : ${segments.map((s) => `${s.value} ${s.label.toLowerCase()}`).join(", ")}`}
      >
        {total > 0 &&
          segments.map((s) => (s.value > 0 ? <div key={s.key} style={{ width: `${(s.value / total) * 100}%`, background: s.color }} /> : null))}
      </div>
      <ul className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        {segments.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: s.color }} />
            {s.label} <span className="font-semibold text-foreground tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Détails par indicateur
// ---------------------------------------------------------------------------

interface DetailProps {
  cur: MonthKpis;
  prev: MonthKpis;
  series: KpiSeriesPoint[] | undefined;
  previousLabel: string;
}

function RevenueDetail({ cur, prev, series, previousLabel }: DetailProps) {
  const month = cur.month.slice(0, 7);
  const goals = monthlyGoals(month);
  const avg = cur.revenue.payments > 0 ? cur.revenue.amount / cur.revenue.payments : null;
  return (
    <>
      <Definition>
        Somme encaissée (net des frais Mobile Money) sur les paiements réussis du mois, hors paiements de test et comptes admin.
      </Definition>
      <StatGrid>
        <Stat label="Encaissé ce mois" value={fmtXaf(cur.revenue.amount)} hint={<VariationBadge variation={variation(cur.revenue.amount, prev.revenue.amount)} previousLabel={previousLabel} />} />
        <Stat label={`Encaissé en ${previousLabel}`} value={fmtXaf(prev.revenue.amount)} />
        <Stat label="Paiements réussis" value={fmtInt(cur.revenue.payments)} hint={`${fmtInt(prev.revenue.payments)} en ${previousLabel}`} />
        <Stat label="Montant moyen par paiement" value={avg == null ? "—" : fmtXaf(avg)} />
        <Stat label="Revenu mensuel récurrent (MRR)" value={fmtXaf(cur.subscribers.mrr)} hint={`${fmtXaf(prev.subscribers.mrr)} en ${previousLabel}`} />
        <Stat label="Formules offertes (hors revenu)" value={cur.subscribers.offered == null ? "—" : fmtInt(cur.subscribers.offered)} />
      </StatGrid>
      <Section title="Objectif du mois">
        <TargetBar value={cur.revenue.amount} target={goals?.revenueXaf ?? null} formatTarget={fmtXaf} />
      </Section>
      <Section title="Historique (6 mois)">
        <HistoryTable
          series={series}
          month={month}
          columns={[
            { label: "Encaissé", cell: (p) => fmtXaf(p.revenue) },
            { label: "Paiements", cell: (p) => fmtInt(p.payments) },
            { label: "MRR", cell: (p) => fmtXaf(p.mrr) },
          ]}
        />
      </Section>
    </>
  );
}

function SubscribersDetail({ cur, prev, series, previousLabel }: DetailProps) {
  const month = cur.month.slice(0, 7);
  const goals = monthlyGoals(month);
  const plans = PLAN_ORDER.map((plan) => cur.subscribers.by_plan.find((b) => b.plan === plan) ?? { plan, paid: 0, offered: 0 }).filter(
    (b) => b.paid > 0 || (b.offered ?? 0) > 0,
  );
  const prevByPlan = (plan: string) => prev.subscribers.by_plan.find((b) => b.plan === plan)?.paid ?? 0;
  return (
    <>
      <Definition>
        Comptes dont le dernier paiement réussi couvre encore la date du jour (ou la fin du mois pour un mois passé). Les formules offertes sont comptées à part.
      </Definition>
      <StatGrid>
        <Stat label="Abonnés payants" value={fmtInt(cur.subscribers.paid)} hint={<VariationBadge variation={variation(cur.subscribers.paid, prev.subscribers.paid)} previousLabel={previousLabel} />} />
        <Stat label={`Payants en ${previousLabel}`} value={fmtInt(prev.subscribers.paid)} />
        <Stat label="Formules offertes" value={cur.subscribers.offered == null ? "—" : fmtInt(cur.subscribers.offered)} />
        <Stat label="Nouveaux payants du mois" value={fmtInt(cur.conversion.new_paid)} />
        <Stat label="MRR" value={fmtXaf(cur.subscribers.mrr)} />
        <Stat label="MRR moyen par abonné" value={cur.subscribers.paid > 0 ? fmtXaf(cur.subscribers.mrr / cur.subscribers.paid) : "—"} />
      </StatGrid>
      <Section title="Par formule">
        {plans.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun abonné sur la période.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th scope="col" className="text-left font-medium pb-2 pr-3">Formule</th>
                  <th scope="col" className="text-right font-medium pb-2 pl-3">Payés</th>
                  <th scope="col" className="text-right font-medium pb-2 pl-3">Offerts</th>
                  <th scope="col" className="text-right font-medium pb-2 pl-3 whitespace-nowrap">Part des payés</th>
                  <th scope="col" className="text-right font-medium pb-2 pl-3 whitespace-nowrap">Payés en {previousLabel}</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((b) => (
                  <tr key={b.plan} style={ROW_BORDER}>
                    <th scope="row" className="text-left font-medium text-foreground py-2 pr-3">{PLAN_LABELS[b.plan as Plan] ?? b.plan}</th>
                    <td className="text-right tabular-nums text-foreground py-2 pl-3">{fmtInt(b.paid)}</td>
                    <td className="text-right tabular-nums text-foreground py-2 pl-3">{b.offered == null ? "—" : fmtInt(b.offered)}</td>
                    <td className="text-right tabular-nums text-foreground py-2 pl-3">{rateCell(b.paid, cur.subscribers.paid)}</td>
                    <td className="text-right tabular-nums text-muted-foreground py-2 pl-3">{fmtInt(prevByPlan(b.plan))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
      <Section title="Objectif du mois">
        <TargetBar value={cur.subscribers.paid} target={goals?.activeSubscribers ?? null} formatTarget={fmtInt} />
      </Section>
      <Section title="Historique (6 mois, fin de mois)">
        <HistoryTable
          series={series}
          month={month}
          columns={[
            { label: "Abonnés payants", cell: (p) => fmtInt(p.paid_subscribers) },
            { label: "Nouveaux payants", cell: (p) => fmtInt(p.new_paid) },
            { label: "MRR", cell: (p) => fmtXaf(p.mrr) },
          ]}
        />
      </Section>
    </>
  );
}

function RenewalDetail({ cur, prev, series, previousLabel }: DetailProps) {
  const month = cur.month.slice(0, 7);
  const goals = monthlyGoals(month);
  const renewal = renewalRate(cur);
  const renewalPrev = renewalRate(prev);
  const lapsed = Math.max(cur.renewal.base - cur.renewal.renewed - cur.renewal.pending, 0);
  return (
    <>
      <Definition>
        Part des formules arrivées à échéance ce mois qui ont été renouvelées par un nouveau paiement entre 7 jours avant et 7 jours après
        l&apos;échéance. Le taux n&apos;est affiché qu&apos;à partir de {MIN_SAMPLE} échéances, pour rester fiable.
      </Definition>
      <StatGrid>
        <Stat label="Taux de renouvellement" value={renewal == null ? "—" : formatRate(renewal)} hint={<VariationBadge variation={rateVariation(renewal, renewalPrev)} previousLabel={previousLabel} />} />
        <Stat label="Échéances du mois" value={fmtInt(cur.renewal.base)} />
        <Stat label="Renouvelées" value={fmtInt(cur.renewal.renewed)} />
        <Stat label="Encore dans le délai de 7 jours" value={fmtInt(cur.renewal.pending)} />
        <Stat label="Non renouvelées" value={fmtInt(lapsed)} />
        <Stat label={`Taux en ${previousLabel}`} value={renewalPrev == null ? "—" : formatRate(renewalPrev)} hint={`${prev.renewal.renewed} sur ${prev.renewal.base} échéance${prev.renewal.base > 1 ? "s" : ""}`} />
      </StatGrid>
      <Section title="Objectif du mois">
        <TargetBar value={renewal} target={goals ? TARGET_RENEWAL : null} formatTarget={(t) => formatRate(t)} />
      </Section>
      <Section title="Historique (6 mois)">
        <HistoryTable
          series={series}
          month={month}
          columns={[
            { label: "Échéances", cell: (p) => fmtInt(p.renewal_base) },
            { label: "Renouvelées", cell: (p) => fmtInt(p.renewed) },
            { label: "Taux", cell: (p) => rateCell(p.renewed, p.renewal_base, MIN_SAMPLE) },
          ]}
        />
      </Section>
    </>
  );
}

function ConversionDetail({ cur, prev, series, previousLabel }: DetailProps) {
  const month = cur.month.slice(0, 7);
  const goals = monthlyGoals(month);
  const conv = conversionRate(cur);
  const convPrev = conversionRate(prev);
  const cohort = cur.conversion.cohort;
  const cohortRate = cohortConversionRate(cur);
  return (
    <>
      <Definition>
        Nouveaux abonnés payants du mois divisés par les inscrits du mois. La cohorte du mois précédent mesure qui a payé dans les 30 jours
        suivant son inscription.
      </Definition>
      <StatGrid>
        <Stat label="Taux de conversion" value={conv == null ? "—" : formatRate(conv)} hint={<VariationBadge variation={rateVariation(conv, convPrev)} previousLabel={previousLabel} />} />
        <Stat label="Inscrits du mois" value={fmtInt(cur.conversion.signups)} hint={`${fmtInt(prev.conversion.signups)} en ${previousLabel}`} />
        <Stat label="Nouveaux payants" value={fmtInt(cur.conversion.new_paid)} hint={`${fmtInt(prev.conversion.new_paid)} en ${previousLabel}`} />
        <Stat
          label={`Cohorte ${formatMonthLong(cohort.month.slice(0, 7))}`}
          value={cohortRate == null ? "—" : formatRate(cohortRate)}
          hint={`${cohort.converted} sur ${cohort.signups} en 30 jours${cohort.complete ? "" : ", en cours"}`}
        />
        <Stat label={`Taux en ${previousLabel}`} value={convPrev == null ? "—" : formatRate(convPrev)} />
      </StatGrid>
      <Section title="Objectif du mois">
        <TargetBar value={conv} target={goals ? TARGET_CONVERSION : null} formatTarget={(t) => formatRate(t)} />
      </Section>
      <Section title="Historique (6 mois)">
        <HistoryTable
          series={series}
          month={month}
          columns={[
            { label: "Inscrits", cell: (p) => fmtInt(p.signups) },
            { label: "Nouveaux payants", cell: (p) => fmtInt(p.new_paid) },
            { label: "Taux", cell: (p) => rateCell(p.new_paid, p.signups) },
          ]}
        />
      </Section>
    </>
  );
}

function PaymentsDetail({ cur, prev, previousLabel }: DetailProps) {
  const p = cur.payments;
  const q = prev.payments;
  const success = paymentSuccessRate(cur);
  const missing = missingReceipts(cur);
  const rows: [string, number, number][] = [
    ["Paiements lancés", p.created, q.created],
    ["Réussis", p.paid, q.paid],
    ["Échoués", p.failed, q.failed],
    ["Expirés", p.expired, q.expired],
    ["Annulés", p.cancelled, q.cancelled],
    ["En attente", p.pending, q.pending],
    ["dont en attente depuis plus de 2 h", p.pending_stale, q.pending_stale],
    ["Reçus envoyés par email", p.receipts_sent, q.receipts_sent],
  ];
  return (
    <>
      <Definition>
        Taux de réussite des paiements lancés ce mois (réussis ÷ paiements terminés, hors attente) et part des reçus envoyés par email.
      </Definition>
      <StatGrid>
        <Stat label="Taux de réussite" value={success == null ? "—" : formatRate(success)} hint={<VariationBadge variation={rateVariation(success, paymentSuccessRate(prev))} previousLabel={previousLabel} />} />
        <Stat label="Paiements lancés" value={fmtInt(p.created)} />
        <Stat label="Reçus envoyés" value={`${fmtInt(p.receipts_sent)} / ${fmtInt(p.paid)}`} />
      </StatGrid>
      {(missing > 0 || p.pending_stale > 0) && (
        <div className="mt-4 flex flex-col gap-2">
          {missing > 0 && (
            <p className="text-sm inline-flex items-start gap-2 font-medium" style={{ color: "var(--status-bad-text)" }}>
              <Mail size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              {missing} reçu{missing > 1 ? "s" : ""} non envoyé{missing > 1 ? "s" : ""} sur {p.paid} : vérifier RESEND_API_KEY et EMAIL_FROM.
            </p>
          )}
          {p.pending_stale > 0 && (
            <p className="text-sm inline-flex items-start gap-2" style={{ color: "var(--status-warn-text)" }}>
              <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
              {p.pending_stale} paiement{p.pending_stale > 1 ? "s" : ""} en attente depuis plus de 2 h.
            </p>
          )}
        </div>
      )}
      <Section title="Répartition des paiements du mois">
        <PaymentsBar payments={p} />
      </Section>
      <Section title={`Comparaison avec ${previousLabel}`}>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="text-left font-medium pb-2 pr-3">Statut</th>
              <th scope="col" className="text-right font-medium pb-2 pl-3">Ce mois</th>
              <th scope="col" className="text-right font-medium pb-2 pl-3 capitalize">{previousLabel}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, a, b]) => (
              <tr key={label} style={ROW_BORDER}>
                <th scope="row" className="text-left font-normal text-foreground py-2 pr-3">{label}</th>
                <td className="text-right tabular-nums font-semibold text-foreground py-2 pl-3">{fmtInt(a)}</td>
                <td className="text-right tabular-nums text-muted-foreground py-2 pl-3">{fmtInt(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>
    </>
  );
}

function ExpiringDetail({
  expiring,
  onOpenClient,
}: {
  expiring: { rows: ExpiringSubscription[] | undefined; isLoading: boolean; error: string | null };
  onOpenClient: (id: string) => void;
}) {
  const rows = expiring.rows ?? [];
  const paid = rows.filter((r) => r.is_paid).length;
  const atStake = rows.reduce((sum, r) => sum + (r.is_paid ? r.last_amount_xaf ?? 0 : 0), 0);
  return (
    <>
      <Definition>
        Formules (payées ou offertes) qui arrivent à échéance dans les 7 prochains jours : à relancer par WhatsApp avant expiration.
      </Definition>
      <StatGrid>
        <Stat label="À relancer" value={fmtInt(rows.length)} />
        <Stat label="Formules payées" value={fmtInt(paid)} hint={`${fmtInt(rows.length - paid)} offerte${rows.length - paid > 1 ? "s" : ""}`} />
        <Stat label="Montant à renouveler" value={fmtXaf(atStake)} hint="dernier paiement des formules payées" />
      </StatGrid>
      <div className="mt-4 -mx-6">
        <AdminExpiringList rows={expiring.rows} isLoading={expiring.isLoading} error={expiring.error} onOpenClient={onOpenClient} />
      </div>
    </>
  );
}

export function PilotageKpiDetail({
  kpi,
  expiring,
  onOpenClient,
  ...props
}: DetailProps & {
  kpi: PilotageKpiKey;
  expiring: { rows: ExpiringSubscription[] | undefined; isLoading: boolean; error: string | null };
  onOpenClient: (id: string) => void;
}) {
  switch (kpi) {
    case "revenue":
      return <RevenueDetail {...props} />;
    case "subscribers":
      return <SubscribersDetail {...props} />;
    case "renewal":
      return <RenewalDetail {...props} />;
    case "conversion":
      return <ConversionDetail {...props} />;
    case "payments":
      return <PaymentsDetail {...props} />;
    case "expiring":
      return <ExpiringDetail expiring={expiring} onOpenClient={onOpenClient} />;
  }
}
