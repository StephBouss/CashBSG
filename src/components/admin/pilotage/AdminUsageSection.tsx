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
} from "lucide-react";
import { useState, type ReactNode } from "react";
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
import { AdminDetailModal } from "@/components/admin/AdminDetailModal";
import { AnimatedNumber, CompactKpiCard, Dash, IconBadge, PilotageCard, SubLine, VariationBadge } from "./PilotageUi";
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
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3" aria-busy="true" aria-label="Chargement des indicateurs d'usage">
      {Array.from({ length: 8 }).map((_, i) => (
        <PilotageCard key={i} className="p-4 h-32 motion-safe:animate-pulse">
          <div className="h-4 w-1/2 rounded" style={{ background: "var(--divider)" }} />
          <div className="mt-4 h-7 w-2/3 rounded" style={{ background: "var(--divider)" }} />
          <div className="mt-6 h-2 w-full rounded" style={{ background: "var(--divider)" }} />
        </PilotageCard>
      ))}
    </div>
  );
}

/** Contenu d'une fenêtre de détail : définition puis le détail de l'indicateur. */
function DetailBody({ definition, children }: { definition: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <p className="text-sm text-muted-foreground leading-relaxed">{definition}</p>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPI 7 : entonnoir d'activation
// ---------------------------------------------------------------------------

function FunnelDetail({ cur, prev, previousLabel }: { cur: UsageMonth; prev: UsageMonth; previousLabel: string }) {
  const mounted = useMounted();
  const steps = funnelSteps(cur);
  const rate = activationRate(cur);
  const top = Math.max(steps[0].value, 1);
  const colors = ["var(--color-primary)", "var(--color-secondary)", "#A855F7"];
  return (
    <DetailBody definition="Inscrits depuis 7 à 30 jours. Activé : au moins 3 opérations saisies (revenus ou dépenses, hors récurrences automatiques) dans ses 7 premiers jours. Payant : a payé une formule depuis.">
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
    </DetailBody>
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

function RetentionDetail({ cohorts }: { cohorts: RetentionCohort[] }) {
  const rows = [...cohorts].reverse(); // le plus récent en haut
  return (
    <DetailBody definition="Part des inscrits du mois revenus utiliser l'application (opération saisie ou question à l'IA) entre le 7e et le 13e jour (J7), puis entre le 30e et le 36e jour (J30). Une cellule s'affiche quand toute la cohorte a atteint ce délai.">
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
    </DetailBody>
  );
}

// ---------------------------------------------------------------------------
// KPI 9 et 11 : utilisateurs actifs, marge estimée
// ---------------------------------------------------------------------------

function DetailStat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-lg px-3 py-2.5 min-w-0" style={{ background: "var(--divider)" }}>
      <p className="text-xs text-muted-foreground leading-snug">{label}</p>
      <p className="mt-1 text-lg font-semibold font-headings text-foreground tabular-nums leading-tight break-words">{value}</p>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground leading-snug">{hint}</div>}
    </div>
  );
}

function ActiveDetail({ cur, prev, previousLabel }: { cur: UsageMonth; prev: UsageMonth; previousLabel: string }) {
  const a = cur.active;
  const p = prev.active;
  return (
    <DetailBody definition="Comptes ayant saisi au moins une opération (hors récurrences automatiques) ou posé une question à l'IA sur les 7 ou 30 derniers jours (jusqu'à la fin du mois pour un mois passé). Comptes admin exclus.">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <DetailStat
          label="Actifs sur 30 jours"
          value={fmtInt(a.active_30d)}
          hint={<VariationBadge variation={variation(a.active_30d, p.active_30d)} previousLabel={previousLabel} />}
        />
        <DetailStat label="Actifs sur 7 jours" value={fmtInt(a.active_7d)} hint={`${fmtInt(p.active_7d)} en ${previousLabel}`} />
        <DetailStat label="Actifs sur le mois" value={fmtInt(a.active_month)} hint={`${fmtInt(p.active_month)} en ${previousLabel}`} />
        <DetailStat label="Connexions sur 7 jours" value={a.signed_in_7d == null ? "—" : fmtInt(a.signed_in_7d)} />
        <DetailStat label="Connexions sur 30 jours" value={a.signed_in_30d == null ? "—" : fmtInt(a.signed_in_30d)} />
        <DetailStat
          label="Part active sur 7 jours"
          value={a.active_30d > 0 ? formatRate(a.active_7d / a.active_30d) : "—"}
          hint="des actifs sur 30 jours"
        />
      </div>
      {(a.signed_in_7d == null || a.signed_in_30d == null) && <SubLine>Connexions : non disponibles pour un mois passé.</SubLine>}
    </DetailBody>
  );
}

function MarginDetail({ cur, prev, previousLabel }: { cur: UsageMonth; prev: UsageMonth; previousLabel: string }) {
  const margin = estimatedMargin(cur);
  const marginPrev = estimatedMargin(prev);
  const positive = margin >= 0;
  const style = positive ? STATUS_STYLE.ahead : STATUS_STYLE.behind;
  const StatusIcon = positive ? TrendingUp : TrendingDown;
  const signed = (v: number) => `${v < 0 ? "−" : ""}${fmtXaf(Math.abs(v))}`;
  const rows: [string, number, number][] = [
    ["Chiffre d'affaires encaissé", cur.revenue, prev.revenue],
    ["Coût de l'IA", -usdToXaf(cur.ai.cost_usd), -usdToXaf(prev.ai.cost_usd)],
    ["Charges fixes", -FIXED_MONTHLY_COSTS_XAF, -FIXED_MONTHLY_COSTS_XAF],
  ];
  return (
    <DetailBody
      definition={`Estimation : chiffre d'affaires encaissé − coût de l'IA (converti à 600 FCFA le dollar) − charges fixes de ${fmtXaf(FIXED_MONTHLY_COSTS_XAF)} par mois. Hors frais variables non suivis.`}
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
        <DetailStat
          label="Marge estimée du mois"
          value={signed(margin)}
          hint={<VariationBadge variation={variation(margin, marginPrev)} previousLabel={previousLabel} />}
        />
        <DetailStat label={`Marge en ${previousLabel}`} value={signed(marginPrev)} />
        <DetailStat
          label="Situation"
          value={
            <span className="inline-flex items-center gap-1.5" style={{ color: style.text }}>
              <StatusIcon size={16} aria-hidden="true" />
              {positive ? "Bénéficiaire" : "Déficitaire"}
            </span>
          }
        />
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th scope="col" className="text-left font-medium pb-2 pr-3">Poste</th>
            <th scope="col" className="text-right font-medium pb-2 pl-3">Ce mois</th>
            <th scope="col" className="text-right font-medium pb-2 pl-3 capitalize">{previousLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, v, w]) => (
            <tr key={label} style={{ borderTop: "1px solid var(--divider)" }}>
              <th scope="row" className="text-left font-normal text-foreground py-2 pr-3">{label}</th>
              <td className="text-right tabular-nums text-foreground py-2 pl-3">{signed(v)}</td>
              <td className="text-right tabular-nums text-muted-foreground py-2 pl-3">{signed(w)}</td>
            </tr>
          ))}
          <tr style={{ borderTop: "1px solid var(--divider)" }}>
            <th scope="row" className="text-left font-semibold text-foreground py-2 pr-3">Marge estimée</th>
            <td className="text-right tabular-nums font-semibold text-foreground py-2 pl-3">{signed(margin)}</td>
            <td className="text-right tabular-nums text-muted-foreground py-2 pl-3">{signed(marginPrev)}</td>
          </tr>
        </tbody>
      </table>
    </DetailBody>
  );
}

// ---------------------------------------------------------------------------
// KPI 12 : inscriptions par jour (30 jours)
// ---------------------------------------------------------------------------

function SignupsDetail({ cur }: { cur: UsageMonth }) {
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
    <DetailBody definition="Nouveaux comptes créés chaque jour (heure de Libreville), hors comptes admin. La partie haute de chaque barre correspond aux inscriptions venues d'un lien de parrainage.">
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
    </DetailBody>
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

function ReferralDetail({ cur, monthLabel }: { cur: UsageMonth; monthLabel: string }) {
  const r = cur.referral;
  return (
    <DetailBody definition="Filleuls inscrits ce mois via un lien de parrainage, filleuls devenus payants ce mois et récompenses accordées aux parrains ce mois.">
      <dl className="grid grid-cols-3 gap-2">
        <Stat value={fmtInt(r.referred)} label={plural(r.referred, "filleul inscrit", "filleuls inscrits")} />
        <Stat value={fmtInt(r.converted)} label={plural(r.converted, "devenu payant", "devenus payants")} />
        <Stat value={fmtInt(r.rewarded)} label={plural(r.rewarded, "parrain récompensé", "parrains récompensés")} />
      </dl>
      <SubLine>Mouvements de {monthLabel}.</SubLine>
    </DetailBody>
  );
}

function ChallengeDetail({ cur }: { cur: UsageMonth }) {
  const c = cur.challenge;
  const completion = challengeCompletionRate(cur);
  const conversion = challengeConversionRate(cur);
  return (
    <DetailBody definition="Défis commencés ce mois, part terminée, et part des participants devenus payants pendant le défi ou dans les 14 jours après sa fin (mesurée une fois ce délai écoulé).">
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
    </DetailBody>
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

function SatisfactionDetail({ cur }: { cur: UsageMonth }) {
  const s = cur.satisfaction;
  const nps = npsScore(s);
  const rating = averageRating(s);
  const tone = nps == null ? null : npsTone(nps);
  return (
    <DetailBody definition="Avis laissés dans l'application et sur la page publique. NPS = % de notes 9-10 moins % de notes 0-6 à la question « recommanderiez-vous Iwadu Cash ? ». Affiché à partir de 5 réponses.">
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
    </DetailBody>
  );
}

// ---------------------------------------------------------------------------
// Section
// ---------------------------------------------------------------------------

type UsageKpiKey = "funnel" | "retention" | "active" | "margin" | "signups" | "referral" | "challenge" | "satisfaction";

const USAGE_DETAIL_META: Record<UsageKpiKey, { icon: string; color: string; title: string }> = {
  funnel: { icon: "trending-up", color: "#059669", title: "Activation" },
  retention: { icon: "repeat", color: "#059669", title: "Rétention par mois d'inscription" },
  active: { icon: "users", color: "#3B82F6", title: "Utilisateurs actifs" },
  margin: { icon: "pie-chart", color: "#0EA5E9", title: "Marge du mois" },
  signups: { icon: "file-bar-chart", color: "#059669", title: "Inscriptions" },
  referral: { icon: "gift", color: "#3B82F6", title: "Parrainage" },
  challenge: { icon: "zap", color: "#22C55E", title: "Défi 7 jours" },
  satisfaction: { icon: "star", color: "#F59E0B", title: "Satisfaction" },
};

/** Inscriptions regroupées par blocs de 5 jours, pour une mini-courbe lisible. */
function signupsBuckets(cur: UsageMonth): number[] {
  const out: number[] = [];
  cur.signups_daily.forEach((d, i) => {
    const k = Math.floor(i / 5);
    out[k] = (out[k] ?? 0) + d.signups;
  });
  return out;
}

const signedXaf = (v: number) => `${v < 0 ? "−" : ""}${fmtXaf(Math.abs(v))}`;

function UsageGrid({
  cur,
  prev,
  cohorts,
  previousLabel,
  onOpen,
}: {
  cur: UsageMonth;
  prev: UsageMonth;
  cohorts: RetentionCohort[];
  previousLabel: string;
  onOpen: (k: UsageKpiKey) => void;
}) {
  const steps = funnelSteps(cur);
  const activation = activationRate(cur);
  const latestD7 = [...cohorts].reverse().find((c) => c.d7 != null);
  const latestD30 = [...cohorts].reverse().find((c) => c.d30 != null);
  const d7 = latestD7 ? retentionRate(latestD7.d7, latestD7.signups) : null;
  const d30 = latestD30 ? retentionRate(latestD30.d30, latestD30.signups) : null;
  const margin = estimatedMargin(cur);
  const totals = signupsTotals(cur);
  const r = cur.referral;
  const c = cur.challenge;
  const sat = cur.satisfaction;
  const nps = npsScore(sat);
  const rating = averageRating(sat);
  const tone = nps == null ? null : npsTone(nps);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
      <CompactKpiCard
        Icon={Filter}
        color="var(--color-primary)"
        label="Activation"
        value={activation == null ? "—" : <AnimatedNumber value={Math.round(activation * 100)} format={(v) => `${v} % activés`} />}
        note={`${fmtInt(steps[0].value)} inscrits → ${fmtInt(steps[1].value)} activés → ${fmtInt(steps[2].value)} payants`}
        variation={<VariationBadge variation={rateVariation(activation, activationRate(prev))} previousLabel={previousLabel} />}
        onOpen={() => onOpen("funnel")}
      />
      <CompactKpiCard
        Icon={Grid3x3}
        color="var(--color-primary)"
        label="Rétention"
        value={d7 == null ? "—" : `J7 ${formatRate(d7)}`}
        note={
          latestD7
            ? `Cohorte ${formatMonthShort(latestD7.month.slice(0, 7))} · J30 ${d30 == null ? "à venir" : formatRate(d30)}`
            : "Aucune cohorte n'a encore atteint J7"
        }
        onOpen={() => onOpen("retention")}
      />
      <CompactKpiCard
        Icon={Activity}
        color="var(--color-secondary)"
        label="Utilisateurs actifs"
        value={<AnimatedNumber value={cur.active.active_30d} format={(v) => `${fmtInt(v)} sur 30 j`} />}
        note={`${fmtInt(cur.active.active_7d)} sur 7 jours · ${fmtInt(cur.active.active_month)} sur le mois`}
        variation={<VariationBadge variation={variation(cur.active.active_30d, prev.active.active_30d)} previousLabel={previousLabel} />}
        onOpen={() => onOpen("active")}
      />
      <CompactKpiCard
        Icon={Scale}
        color="#0EA5E9"
        label="Marge du mois"
        value={<AnimatedNumber value={margin} format={signedXaf} />}
        note={margin >= 0 ? "Bénéficiaire · estimation" : "Déficitaire · estimation"}
        noteTone={margin < 0 ? "bad" : undefined}
        variation={<VariationBadge variation={variation(margin, estimatedMargin(prev))} previousLabel={previousLabel} />}
        onOpen={() => onOpen("margin")}
      />
      <CompactKpiCard
        Icon={BarChart3}
        color="var(--color-primary)"
        label="Inscriptions"
        value={<AnimatedNumber value={totals.signups} format={fmtInt} />}
        sparkValues={signupsBuckets(cur)}
        note={`Sur 30 jours, dont ${fmtInt(totals.referred)} par parrainage${totals.referredShare != null ? ` (${formatRate(totals.referredShare)})` : ""}`}
        onOpen={() => onOpen("signups")}
      />
      <CompactKpiCard
        Icon={Gift}
        color="var(--color-secondary)"
        label="Parrainage"
        value={`${fmtInt(r.referred)} ${plural(r.referred, "filleul", "filleuls")}`}
        note={`${fmtInt(r.converted)} ${plural(r.converted, "devenu payant", "devenus payants")} · ${fmtInt(r.rewarded)} ${plural(r.rewarded, "parrain récompensé", "parrains récompensés")}`}
        onOpen={() => onOpen("referral")}
      />
      <CompactKpiCard
        Icon={Sprout}
        color="#22C55E"
        label="Défi 7 jours"
        value={`${fmtInt(c.started)} ${plural(c.started, "commencé", "commencés")}`}
        note={`${formatRate(challengeCompletionRate(cur))} terminés · ${formatRate(challengeConversionRate(cur))} devenus payants`}
        onOpen={() => onOpen("challenge")}
      />
      <CompactKpiCard
        Icon={Smile}
        color="#F59E0B"
        label="Satisfaction"
        value={nps == null ? "—" : `NPS ${nps > 0 ? "+" : nps < 0 ? "−" : ""}${Math.abs(nps)}`}
        note={
          nps == null
            ? `Pas encore assez d'avis (${sat.nps_count}/5 au NPS)`
            : `${tone?.label} · note ${rating == null ? "—" : rating.toLocaleString("fr-FR", { maximumFractionDigits: 1 }) + " / 5"}`
        }
        onOpen={() => onOpen("satisfaction")}
      />
    </div>
  );
}

function UsageDetail({ kpi, cur, prev, cohorts, month, previousLabel }: { kpi: UsageKpiKey; cur: UsageMonth; prev: UsageMonth; cohorts: RetentionCohort[]; month: string; previousLabel: string }) {
  switch (kpi) {
    case "funnel":
      return <FunnelDetail cur={cur} prev={prev} previousLabel={previousLabel} />;
    case "retention":
      return <RetentionDetail cohorts={cohorts} />;
    case "active":
      return <ActiveDetail cur={cur} prev={prev} previousLabel={previousLabel} />;
    case "margin":
      return <MarginDetail cur={cur} prev={prev} previousLabel={previousLabel} />;
    case "signups":
      return <SignupsDetail cur={cur} />;
    case "referral":
      return <ReferralDetail cur={cur} monthLabel={formatMonthLong(month)} />;
    case "challenge":
      return <ChallengeDetail cur={cur} />;
    case "satisfaction":
      return <SatisfactionDetail cur={cur} />;
  }
}

export default function AdminUsageSection({ month, previousLabel }: { month: string; previousLabel: string }) {
  const usage = useAdminUsageKpis(month);
  const [openKpi, setOpenKpi] = useState<UsageKpiKey | null>(null);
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
        <UsageGrid
          cur={usage.data.current}
          prev={usage.data.previous}
          cohorts={usage.data.retention}
          previousLabel={previousLabel}
          onOpen={setOpenKpi}
        />
      )}

      {openKpi && usage.data && (
        <AdminDetailModal
          {...USAGE_DETAIL_META[openKpi]}
          subtitle={formatMonthLong(month).replace(/^./, (ch) => ch.toUpperCase())}
          onClose={() => setOpenKpi(null)}
        >
          <UsageDetail
            kpi={openKpi}
            cur={usage.data.current}
            prev={usage.data.previous}
            cohorts={usage.data.retention}
            month={month}
            previousLabel={previousLabel}
          />
        </AdminDetailModal>
      )}
    </section>
  );
}
