import {
  Activity,
  AlertTriangle,
  BarChart3,
  CalendarCheck,
  Filter,
  Gift,
  Grid3x3,
  Scale,
  Smile,
  Sprout,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { formatMontant } from "@/lib/formatters";
import { FIXED_MONTHLY_COSTS_XAF } from "@/lib/adminTargets";
import {
  formatMonthLong,
  formatMonthShort,
  formatRate,
  niceMax,
  pilotageErrorMessage,
  rateVariation,
  variation,
} from "@/lib/adminKpis";
import {
  activationRate,
  averageRating,
  challengeCompletionRate,
  challengeConversionRate,
  estimatedMargin,
  funnelSteps,
  npsGaugePoint,
  npsScore,
  retentionRate,
  signupsTotals,
  usdToXaf,
  type RetentionCohort,
  type UsageMonth,
} from "@/lib/adminUsageKpis";
import { useAdminUsageKpis } from "@/hooks/useAdminKpis";
import { AnimatedNumber, Dash, IconBadge, InfoTip, KpiCard, PilotageCard, SubLine, VariationBadge } from "./PilotageUi";
import { STATUS_STYLE, tint, useMounted } from "./pilotageStyle";

// Section E du pilotage (lot 2) : usage et croissance. KPI 7 à 15, sauf le
// coût de l'IA par utilisateur (KPI 10), affiché dans le bloc « Coût IA ».

const fmtInt = (v: number) => v.toLocaleString("fr-FR");
const fmtXaf = (v: number) => formatMontant(Math.round(v));
const plural = (n: number, one: string, many: string) => (n > 1 ? many : one);

const dayShortFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLongFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
/** « 2026-12-18 » → « 18 déc. » (date calendaire déjà calculée à Libreville). */
const dayShort = (day: string) => dayShortFormatter.format(new Date(`${day}T12:00:00Z`));
const dayLong = (day: string) => dayLongFormatter.format(new Date(`${day}T12:00:00Z`));

function SectionError({ message }: { message: string }) {
  return (
    <PilotageCard className="p-5">
      <p className="text-sm inline-flex items-start gap-2" style={{ color: "var(--status-bad-text)" }}>
        <AlertTriangle size={16} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
        {message}
      </p>
    </PilotageCard>
  );
}

function SectionSkeleton() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4" aria-busy="true" aria-label="Chargement des indicateurs d'usage">
      {Array.from({ length: 4 }).map((_, i) => (
        <PilotageCard key={i} className="p-5 h-48 motion-safe:animate-pulse">
          <div className="h-4 w-1/2 rounded" style={{ background: "var(--divider)" }} />
          <div className="mt-4 h-7 w-2/3 rounded" style={{ background: "var(--divider)" }} />
          <div className="mt-6 h-2 w-full rounded" style={{ background: "var(--divider)" }} />
        </PilotageCard>
      ))}
    </div>
  );
}

/** Titre de carte : pastille + titre + définition. */
function CardTitle({ Icon, color, label, definition }: { Icon: LucideIcon; color: string; label: string; definition: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <IconBadge Icon={Icon} color={color} />
      <h4 className="flex-1 min-w-0 text-sm font-semibold text-foreground leading-tight">{label}</h4>
      <InfoTip label={label} text={definition} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI 7 : entonnoir d'activation
// ---------------------------------------------------------------------------

function FunnelCard({ cur, prev, previousLabel }: { cur: UsageMonth; prev: UsageMonth; previousLabel: string }) {
  const mounted = useMounted();
  const steps = funnelSteps(cur);
  const rate = activationRate(cur);
  const top = Math.max(steps[0].value, 1);
  const colors = ["var(--color-primary)", "var(--color-secondary)", "#A855F7"];
  return (
    <PilotageCard className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <CardTitle
        Icon={Filter}
        color="var(--color-primary)"
        label="Activation : inscrits → activés → payants"
        definition="Inscrits depuis 7 à 30 jours. Activé : au moins 3 opérations saisies (revenus ou dépenses, hors récurrences automatiques) dans ses 7 premiers jours. Payant : a payé une formule depuis."
      />
      <div className="text-2xl sm:text-[1.7rem] font-semibold font-headings text-foreground leading-tight tabular-nums">
        {rate == null ? (
          <Dash note="Aucun inscrit âgé de 7 à 30 jours." />
        ) : (
          <>
            <AnimatedNumber value={Math.round(rate * 100)} format={(v) => `${v} %`} />
            <span className="text-sm font-normal font-sans text-muted-foreground"> activés</span>
          </>
        )}
      </div>
      <ol className="flex flex-col gap-1" aria-label="Entonnoir d'activation">
        {steps.map((s, i) => (
          <li key={s.label} className="flex flex-col gap-1">
            {i > 0 && (
              <p className="text-xs text-muted-foreground pl-1">
                ↓ {s.passRate == null ? "—" : formatRate(s.passRate)} passent à l&apos;étape « {s.label.toLowerCase()} »
              </p>
            )}
            <div className="flex items-center gap-3">
              <div className="flex-1 min-w-0 h-8 rounded-md overflow-hidden" style={{ background: "var(--divider)" }}>
                <div
                  className="h-full rounded-md motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out"
                  style={{ width: `${mounted ? Math.max((s.value / top) * 100, s.value > 0 ? 3 : 0) : 0}%`, background: colors[i] }}
                />
              </div>
              <span className="w-28 flex-shrink-0 text-sm text-foreground">
                <span className="font-semibold tabular-nums">{fmtInt(s.value)}</span> {s.label.toLowerCase()}
              </span>
            </div>
          </li>
        ))}
      </ol>
      <VariationBadge variation={rateVariation(rate, activationRate(prev))} previousLabel={previousLabel} />
    </PilotageCard>
  );
}

// ---------------------------------------------------------------------------
// KPI 8 : rétention par cohorte (heatmap)
// ---------------------------------------------------------------------------

function RetentionCell({ retained, signups, label }: { retained: number | null; signups: number; label: string }) {
  const rate = retentionRate(retained, signups);
  if (retained == null) {
    return (
      <td className="p-1">
        <div className="h-10 rounded-md flex items-center justify-center text-xs text-muted-foreground" style={{ border: "1px dashed var(--divider)" }}>
          à venir<span className="sr-only"> : cohorte trop récente pour mesurer {label}</span>
        </div>
      </td>
    );
  }
  const intensity = rate == null ? 0 : Math.round(8 + rate * 62);
  return (
    <td className="p-1">
      <div
        className="h-10 rounded-md flex flex-col items-center justify-center text-foreground leading-tight"
        style={{ background: tint("var(--color-primary)", intensity), border: `1px solid ${tint("var(--color-primary)", intensity + 10)}` }}
      >
        <span className="text-sm font-semibold tabular-nums">{formatRate(rate)}</span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {retained}/{signups}
        </span>
      </div>
    </td>
  );
}

function RetentionCard({ cohorts }: { cohorts: RetentionCohort[] }) {
  const rows = [...cohorts].reverse(); // le plus récent en haut
  return (
    <PilotageCard className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <CardTitle
        Icon={Grid3x3}
        color="var(--color-primary)"
        label="Rétention par mois d'inscription"
        definition="Part des inscrits du mois revenus utiliser l'application (opération saisie ou question à l'IA) entre le 7e et le 13e jour (J7), puis entre le 30e et le 36e jour (J30). Une cellule s'affiche quand toute la cohorte a atteint ce délai."
      />
      <table className="w-full table-fixed text-xs border-separate border-spacing-0">
        <caption className="sr-only">Rétention à J7 et J30 par mois d&apos;inscription</caption>
        <thead>
          <tr className="text-muted-foreground">
            <th scope="col" className="text-left font-medium pb-1 w-[34%]">
              Mois
            </th>
            <th scope="col" className="text-center font-medium pb-1">
              J7
            </th>
            <th scope="col" className="text-center font-medium pb-1">
              J30
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={c.month}>
              <th scope="row" className="text-left font-normal pr-2 min-w-0">
                <span className="block font-semibold text-foreground capitalize truncate">{formatMonthShort(c.month.slice(0, 7))}</span>
                <span className="block text-muted-foreground">
                  {fmtInt(c.signups)} {plural(c.signups, "inscrit", "inscrits")}
                </span>
              </th>
              <RetentionCell retained={c.d7} signups={c.signups} label="J7" />
              <RetentionCell retained={c.d30} signups={c.signups} label="J30" />
            </tr>
          ))}
        </tbody>
      </table>
      <SubLine>Plus la case est foncée, plus la cohorte revient. « à venir » : délai pas encore atteint.</SubLine>
    </PilotageCard>
  );
}

// ---------------------------------------------------------------------------
// KPI 9 et 11 : utilisateurs actifs, marge estimée
// ---------------------------------------------------------------------------

function ActiveCard({ cur, prev, previousLabel }: { cur: UsageMonth; prev: UsageMonth; previousLabel: string }) {
  const a = cur.active;
  return (
    <KpiCard
      Icon={Activity}
      color="var(--color-secondary)"
      label="Utilisateurs actifs"
      definition="Comptes ayant saisi au moins une opération (hors récurrences automatiques) ou posé une question à l'IA sur les 7 ou 30 derniers jours (jusqu'à la fin du mois pour un mois passé). Comptes admin exclus."
      value={
        <>
          <AnimatedNumber value={a.active_30d} format={fmtInt} />
          <span className="text-sm font-normal font-sans text-muted-foreground"> sur 30 jours</span>
        </>
      }
      footer={<VariationBadge variation={variation(a.active_30d, prev.active.active_30d)} previousLabel={previousLabel} />}
    >
      <SubLine>
        <span className="font-semibold text-foreground">{fmtInt(a.active_7d)}</span> sur 7 jours ·{" "}
        <span className="font-semibold text-foreground">{fmtInt(a.active_month)}</span> sur le mois
      </SubLine>
      <SubLine>
        Connexions :{" "}
        {a.signed_in_7d == null || a.signed_in_30d == null ? (
          "non disponible pour un mois passé"
        ) : (
          <>
            {fmtInt(a.signed_in_7d)} sur 7 jours · {fmtInt(a.signed_in_30d)} sur 30 jours
          </>
        )}
      </SubLine>
    </KpiCard>
  );
}

function MarginCard({ cur, prev, previousLabel }: { cur: UsageMonth; prev: UsageMonth; previousLabel: string }) {
  const margin = estimatedMargin(cur);
  const positive = margin >= 0;
  const style = positive ? STATUS_STYLE.ahead : STATUS_STYLE.behind;
  const StatusIcon = positive ? TrendingUp : TrendingDown;
  return (
    <KpiCard
      Icon={Scale}
      color="#0EA5E9"
      label="Marge du mois"
      definition={`Estimation : chiffre d'affaires encaissé − coût de l'IA (converti à 600 FCFA le dollar) − charges fixes de ${fmtXaf(FIXED_MONTHLY_COSTS_XAF)} par mois. Hors frais variables non suivis.`}
      value={<AnimatedNumber value={margin} format={(v) => `${v < 0 ? "−" : ""}${fmtXaf(Math.abs(v))}`} />}
      footer={<VariationBadge variation={variation(margin, estimatedMargin(prev))} previousLabel={previousLabel} />}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="text-xs font-semibold px-2 py-0.5 rounded-full text-foreground"
          style={{ background: tint("#0EA5E9", 14), border: `1px solid ${tint("#0EA5E9", 28)}` }}
        >
          estimation
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: style.text }}>
          <StatusIcon size={13} aria-hidden="true" />
          {positive ? "Bénéficiaire" : "Déficitaire"}
        </span>
      </div>
      <SubLine>
        {fmtXaf(cur.revenue)} encaissés − {fmtXaf(usdToXaf(cur.ai.cost_usd))} d&apos;IA − {fmtXaf(FIXED_MONTHLY_COSTS_XAF)} de charges fixes
      </SubLine>
    </KpiCard>
  );
}

// ---------------------------------------------------------------------------
// KPI 12 : inscriptions par jour (30 jours)
// ---------------------------------------------------------------------------

function SignupsChart({ cur }: { cur: UsageMonth }) {
  const mounted = useMounted();
  const days = cur.signups_daily;
  const totals = signupsTotals(cur);
  const max = niceMax(Math.max(0, ...days.map((d) => d.signups)), 4);
  const H = 100;
  const slot = 100 / Math.max(days.length, 1);
  const barW = slot * 0.7;
  const first = days[0]?.day;
  const last = days[days.length - 1]?.day;
  const mid = days[Math.floor(days.length / 2)]?.day;
  const summary =
    first && last
      ? `Inscriptions par jour du ${dayLong(first)} au ${dayLong(last)} : ${totals.signups} au total, dont ${totals.referred} par parrainage.`
      : "Aucune donnée d'inscription.";

  return (
    <PilotageCard className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <CardTitle
        Icon={BarChart3}
        color="var(--color-primary)"
        label="Inscriptions par jour · 30 derniers jours"
        definition="Nouveaux comptes créés chaque jour (heure de Libreville), hors comptes admin. La partie haute de chaque barre correspond aux inscriptions venues d'un lien de parrainage."
      />
      <p className="text-sm text-foreground">
        <span className="text-xl font-semibold font-headings tabular-nums">{fmtInt(totals.signups)}</span>{" "}
        {plural(totals.signups, "inscription", "inscriptions")}
        <span className="text-muted-foreground">
          {" "}
          · dont {fmtInt(totals.referred)} par parrainage{totals.referredShare != null && ` (${formatRate(totals.referredShare)})`}
        </span>
      </p>
      <div className="flex gap-2 min-w-0">
        <div className="flex flex-col justify-between text-[11px] text-muted-foreground tabular-nums h-28 text-right" aria-hidden="true">
          <span>{max}</span>
          <span>0</span>
        </div>
        <div className="flex-1 min-w-0">
          <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="w-full h-28 block" role="img" aria-label={summary}>
            <line x1={0} x2={100} y1={H / 2} y2={H / 2} stroke="var(--divider)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <line x1={0} x2={100} y1={H - 0.5} y2={H - 0.5} stroke="var(--divider)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            {days.map((d, i) => {
              const direct = d.signups - d.referred;
              const hDirect = mounted ? (direct / max) * H : 0;
              const hRef = mounted ? (d.referred / max) * H : 0;
              const x = i * slot + (slot - barW) / 2;
              return (
                <g key={d.day}>
                  <title>
                    {`${dayLong(d.day)} : ${d.signups} ${plural(d.signups, "inscription", "inscriptions")}${d.referred > 0 ? `, dont ${d.referred} par parrainage` : ""}`}
                  </title>
                  <rect
                    x={x}
                    width={barW}
                    y={H - hDirect}
                    height={hDirect}
                    fill="var(--color-primary)"
                    className="motion-safe:transition-[y,height] motion-safe:duration-700"
                  />
                  <rect
                    x={x}
                    width={barW}
                    y={H - hDirect - hRef}
                    height={hRef}
                    fill="var(--color-secondary)"
                    className="motion-safe:transition-[y,height] motion-safe:duration-700"
                  />
                </g>
              );
            })}
          </svg>
          <div className="flex justify-between text-[11px] text-muted-foreground mt-1" aria-hidden="true">
            <span>{first ? dayShort(first) : ""}</span>
            <span>{mid ? dayShort(mid) : ""}</span>
            <span>{last ? dayShort(last) : ""}</span>
          </div>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-hidden="true">
        <li className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: "var(--color-primary)" }} />
          Inscription directe
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: "var(--color-secondary)" }} />
          Via parrainage
        </li>
      </ul>
      <div className="sr-only">
        <table>
          <caption>Inscriptions par jour</caption>
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Inscriptions</th>
              <th scope="col">Dont parrainage</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <th scope="row">{dayLong(d.day)}</th>
                <td>{d.signups}</td>
                <td>{d.referred}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </PilotageCard>
  );
}

// ---------------------------------------------------------------------------
// KPI 13, 14, 15 : cartes compactes
// ---------------------------------------------------------------------------

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0 flex flex-col-reverse justify-end">
      <dt className="text-xs text-muted-foreground leading-snug">{label}</dt>
      <dd className="text-xl font-semibold font-headings text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

function ReferralCard({ cur, monthLabel }: { cur: UsageMonth; monthLabel: string }) {
  const r = cur.referral;
  return (
    <PilotageCard className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <CardTitle
        Icon={Gift}
        color="var(--color-secondary)"
        label="Parrainage"
        definition="Filleuls inscrits ce mois via un lien de parrainage, filleuls devenus payants ce mois et récompenses accordées aux parrains ce mois."
      />
      <dl className="grid grid-cols-3 gap-2">
        <Stat value={fmtInt(r.referred)} label={plural(r.referred, "filleul inscrit", "filleuls inscrits")} />
        <Stat value={fmtInt(r.converted)} label={plural(r.converted, "devenu payant", "devenus payants")} />
        <Stat value={fmtInt(r.rewarded)} label={plural(r.rewarded, "parrain récompensé", "parrains récompensés")} />
      </dl>
      <SubLine>Mouvements de {monthLabel}.</SubLine>
    </PilotageCard>
  );
}

function ChallengeCard({ cur }: { cur: UsageMonth }) {
  const c = cur.challenge;
  const completion = challengeCompletionRate(cur);
  const conversion = challengeConversionRate(cur);
  return (
    <PilotageCard className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <CardTitle
        Icon={Sprout}
        color="#22C55E"
        label="Défi 7 jours"
        definition="Défis commencés ce mois, part terminée, et part des participants devenus payants pendant le défi ou dans les 14 jours après sa fin (mesurée une fois ce délai écoulé)."
      />
      <dl className="grid grid-cols-3 gap-2">
        <Stat value={fmtInt(c.started)} label={plural(c.started, "commencé", "commencés")} />
        <Stat value={formatRate(completion)} label={`${c.completed} ${plural(c.completed, "terminé", "terminés")}`} />
        <Stat value={formatRate(conversion)} label="devenus payants" />
      </dl>
      <SubLine>
        {c.conversion_base === 0
          ? "Conversion : aucun défi du mois n'a encore dépassé 14 jours après sa fin."
          : `Conversion mesurée sur ${c.conversion_base} ${plural(c.conversion_base, "participant", "participants")} (${c.converted} ${plural(c.converted, "payant", "payants")}).`}
      </SubLine>
    </PilotageCard>
  );
}

function npsTone(nps: number) {
  if (nps >= 30) return { style: STATUS_STYLE.ahead, label: "Bon" };
  if (nps >= 0) return { style: STATUS_STYLE.on_track, label: "Correct" };
  return { style: STATUS_STYLE.behind, label: "À améliorer" };
}

function NpsGauge({ nps }: { nps: number }) {
  const cx = 60;
  const cy = 60;
  const r = 48;
  const p = (v: number) => npsGaugePoint(v, cx, cy, r);
  const left = p(-100);
  const right = p(100);
  const top = p(0);
  const end = p(nps);
  const tone = npsTone(nps);
  const valueArc =
    nps >= 0
      ? `M ${top.x} ${top.y} A ${r} ${r} 0 0 1 ${end.x} ${end.y}`
      : `M ${end.x} ${end.y} A ${r} ${r} 0 0 1 ${top.x} ${top.y}`;
  const needle = npsGaugePoint(nps, cx, cy, r - 14);
  return (
    <svg viewBox="0 0 120 70" className="w-full max-w-[180px] h-auto block mx-auto" role="img" aria-label={`NPS ${nps > 0 ? "+" : ""}${nps} sur une échelle de −100 à +100 : ${tone.label.toLowerCase()}`}>
      <path d={`M ${left.x} ${left.y} A ${r} ${r} 0 0 1 ${right.x} ${right.y}`} fill="none" stroke="var(--divider)" strokeWidth={10} strokeLinecap="round" />
      {nps !== 0 && <path d={valueArc} fill="none" stroke={tone.style.fill} strokeWidth={10} strokeLinecap="round" />}
      <line x1={cx} y1={cy} x2={needle.x} y2={needle.y} stroke="var(--color-foreground)" strokeWidth={2.5} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={4} fill="var(--color-foreground)" />
      <text x={left.x} y={69} textAnchor="middle" fontSize={8} fill="var(--color-muted-foreground)">
        −100
      </text>
      <text x={right.x} y={69} textAnchor="middle" fontSize={8} fill="var(--color-muted-foreground)">
        +100
      </text>
    </svg>
  );
}

function SatisfactionCard({ cur }: { cur: UsageMonth }) {
  const s = cur.satisfaction;
  const nps = npsScore(s);
  const rating = averageRating(s);
  const tone = nps == null ? null : npsTone(nps);
  return (
    <PilotageCard className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <CardTitle
        Icon={Smile}
        color="#F59E0B"
        label="Satisfaction"
        definition="Avis laissés dans l'application et sur la page publique. NPS = % de notes 9-10 moins % de notes 0-6 à la question « recommanderiez-vous Iwadu Cash ? ». Affiché à partir de 5 réponses."
      />
      {nps == null ? (
        <p className="text-sm text-muted-foreground">
          Pas encore assez d&apos;avis ({s.nps_count}/5 réponses au NPS).
        </p>
      ) : (
        <div className="flex flex-col items-center gap-1">
          <NpsGauge nps={nps} />
          <p className="text-xl font-semibold font-headings text-foreground tabular-nums">
            NPS {nps > 0 ? "+" : nps < 0 ? "−" : ""}
            {Math.abs(nps)}
          </p>
          {tone && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold" style={{ color: tone.style.text }}>
              <tone.style.Icon size={13} aria-hidden="true" />
              {tone.label}
            </span>
          )}
        </div>
      )}
      <SubLine>
        Note moyenne :{" "}
        {rating == null ? (
          `pas encore assez d'avis (${s.rating_count}/5)`
        ) : (
          <span className="font-semibold text-foreground">{rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} / 5</span>
        )}{" "}
        · {fmtInt(s.responses)} {plural(s.responses, "réponse", "réponses")} au total, dont {fmtInt(s.responses_month)} ce mois
      </SubLine>
    </PilotageCard>
  );
}

// ---------------------------------------------------------------------------
// Section
// ---------------------------------------------------------------------------

export default function AdminUsageSection({ month, previousLabel }: { month: string; previousLabel: string }) {
  const usage = useAdminUsageKpis(month);
  const error = pilotageErrorMessage(usage.error);

  return (
    <section aria-labelledby="pilotage-usage-title" id="pilotage-usage" className="mt-8 scroll-mt-24">
      <div className="flex items-center gap-3 mb-4">
        <IconBadge Icon={CalendarCheck} color="var(--color-secondary)" size={18} />
        <div className="min-w-0">
          <h3 id="pilotage-usage-title" className="text-base md:text-lg font-headings font-semibold text-foreground">
            Usage et croissance
          </h3>
          <p className="text-sm text-muted-foreground">
            Activation, rétention, engagement et satisfaction · <span>{formatMonthLong(month)}</span>
          </p>
        </div>
      </div>

      {error ? (
        <SectionError message={error} />
      ) : usage.isLoading || !usage.data ? (
        <SectionSkeleton />
      ) : (
        <div className="flex flex-col gap-3 sm:gap-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            <FunnelCard cur={usage.data.current} prev={usage.data.previous} previousLabel={previousLabel} />
            <RetentionCard cohorts={usage.data.retention} />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            <ActiveCard cur={usage.data.current} prev={usage.data.previous} previousLabel={previousLabel} />
            <MarginCard cur={usage.data.current} prev={usage.data.previous} previousLabel={previousLabel} />
          </div>
          <SignupsChart cur={usage.data.current} />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4">
            <ReferralCard cur={usage.data.current} monthLabel={formatMonthLong(month)} />
            <ChallengeCard cur={usage.data.current} />
            <SatisfactionCard cur={usage.data.current} />
          </div>
        </div>
      )}
    </section>
  );
}
