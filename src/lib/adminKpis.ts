// Calculs purs du tableau de pilotage admin : variations, statut par rapport
// à l'objectif, taux protégés contre les petits effectifs, formats courts et
// message de relance WhatsApp. Aucune dépendance à React ni à Supabase.

import { isBeforeLaunch, monthTarget, PLAN_TARGETS_START } from "@/lib/adminTargets";

// ---------------------------------------------------------------------------
// Types renvoyés par les fonctions SQL (admin_business_kpis, admin_kpi_series)
// ---------------------------------------------------------------------------

export interface KpiPlanSplit {
  plan: string;
  paid: number;
  offered: number | null;
}

export interface MonthKpis {
  month: string;
  as_of: string;
  is_current: boolean;
  revenue: { amount: number; payments: number };
  subscribers: { mrr: number; paid: number; offered: number | null; by_plan: KpiPlanSplit[] };
  renewal: { base: number; renewed: number; pending: number };
  conversion: {
    signups: number;
    new_paid: number;
    cohort: { month: string; signups: number; converted: number; complete: boolean };
  };
  payments: {
    created: number;
    paid: number;
    failed: number;
    expired: number;
    cancelled: number;
    pending: number;
    pending_stale: number;
    receipts_sent: number;
  };
}

export interface BusinessKpis {
  generated_at: string;
  current: MonthKpis;
  previous: MonthKpis;
  expiring_7d: number;
}

export interface KpiSeriesPoint {
  month: string;
  revenue: number;
  payments: number;
  mrr: number;
  paid_subscribers: number;
  signups: number;
  new_paid: number;
  renewal_base: number;
  renewed: number;
}

export interface ExpiringSubscription {
  user_id: string;
  nom: string | null;
  email: string | null;
  whatsapp: string | null;
  plan: string;
  plan_expires_at: string;
  days_left: number;
  last_amount_xaf: number | null;
  is_paid: boolean;
}

// ---------------------------------------------------------------------------
// Taux et seuils
// ---------------------------------------------------------------------------

/** Effectif minimal pour afficher un taux de renouvellement ou une satisfaction. */
export const MIN_SAMPLE = 5;

/** Ratio sûr : null si le dénominateur est nul ou si l'effectif est trop petit. */
export function safeRate(numerator: number, denominator: number, minDenominator = 1): number | null {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null;
  if (denominator <= 0 || denominator < minDenominator) return null;
  return numerator / denominator;
}

export function renewalRate(k: MonthKpis): number | null {
  return safeRate(k.renewal.renewed, k.renewal.base, MIN_SAMPLE);
}

export function conversionRate(k: MonthKpis): number | null {
  return safeRate(k.conversion.new_paid, k.conversion.signups);
}

export function cohortConversionRate(k: MonthKpis): number | null {
  return safeRate(k.conversion.cohort.converted, k.conversion.cohort.signups);
}

/** Payées ÷ (payées + échouées + expirées + annulées) ; les sessions en attente n'entrent pas. */
export function paymentSuccessRate(k: MonthKpis): number | null {
  const p = k.payments;
  return safeRate(p.paid, p.paid + p.failed + p.expired + p.cancelled);
}

/** Reçus non envoyés parmi les paiements payés du mois. */
export function missingReceipts(k: MonthKpis): number {
  return Math.max(0, k.payments.paid - k.payments.receipts_sent);
}

// ---------------------------------------------------------------------------
// Variation par rapport au mois précédent
// ---------------------------------------------------------------------------

export type VariationKind = "up" | "down" | "flat" | "none";

export interface Variation {
  kind: VariationKind;
  /** Texte prêt à afficher : « +12 % », « −3 pts », « = », ou « » si inconnu. */
  label: string;
}

const pctFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/**
 * Variation relative entre deux valeurs. Mois précédent à 0 : « nouveau » si
 * la valeur courante est positive (pas de pourcentage infini), « = » sinon.
 */
export function variation(current: number | null, previous: number | null): Variation {
  if (current == null || previous == null || !Number.isFinite(current) || !Number.isFinite(previous)) {
    return { kind: "none", label: "" };
  }
  if (current === previous) return { kind: "flat", label: "=" };
  if (previous === 0) return { kind: current > 0 ? "up" : "down", label: current > 0 ? "nouveau" : "" };
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const rounded = Math.round(pct);
  if (rounded === 0) return { kind: "flat", label: "=" };
  return { kind: rounded > 0 ? "up" : "down", label: `${rounded > 0 ? "+" : "−"}${pctFormatter.format(Math.abs(rounded))} %` };
}

/** Variation d'un taux, en points de pourcentage. */
export function rateVariation(current: number | null, previous: number | null): Variation {
  if (current == null || previous == null) return { kind: "none", label: "" };
  const pts = Math.round((current - previous) * 100);
  if (pts === 0) return { kind: "flat", label: "=" };
  return { kind: pts > 0 ? "up" : "down", label: `${pts > 0 ? "+" : "−"}${Math.abs(pts)} pt${Math.abs(pts) > 1 ? "s" : ""}` };
}

// ---------------------------------------------------------------------------
// Statut par rapport à l'objectif du plan
// ---------------------------------------------------------------------------

export type TargetStatus = "ahead" | "on_track" | "behind";

export const TARGET_STATUS_LABELS: Record<TargetStatus, string> = {
  ahead: "En avance",
  on_track: "Dans la cible",
  behind: "En retard",
};

export interface TargetProgress {
  /** Réalisé ÷ objectif (inversé pour les coûts : objectif ÷ réalisé). */
  ratio: number;
  status: TargetStatus;
}

/**
 * ≥ 100 % : en avance ; 70 à 99 % : dans la cible ; < 70 % : en retard.
 * `lowerIsBetter` pour les coûts : dépasser l'objectif est mauvais.
 */
export function targetProgress(value: number | null, target: number | null, lowerIsBetter = false): TargetProgress | null {
  if (value == null || target == null || !Number.isFinite(value) || !Number.isFinite(target) || target <= 0) return null;
  let ratio: number;
  if (lowerIsBetter) ratio = value <= 0 ? 1 : target / value;
  else ratio = value / target;
  const status: TargetStatus = ratio >= 1 ? "ahead" : ratio >= 0.7 ? "on_track" : "behind";
  return { ratio, status };
}

/** Objectifs chiffrés du mois, ou null avant février 2027. */
export function monthlyGoals(month: string) {
  if (isBeforeLaunch(month)) return null;
  return monthTarget(month);
}

export function targetsStartLabel(): string {
  return `Objectifs à partir de ${formatMonthLong(PLAN_TARGETS_START)}`;
}

// ---------------------------------------------------------------------------
// Mois et formats
// ---------------------------------------------------------------------------

const LIBREVILLE = "Africa/Libreville";

/** Mois « AAAA-MM » en heure de Libreville. */
export function librevilleMonth(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: LIBREVILLE, year: "numeric", month: "2-digit" }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  return `${y}-${m}`;
}

/** Décale un mois « AAAA-MM » de `delta` mois. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Premier jour du mois, pour les appels SQL (p_month date). */
export function monthToDate(month: string): string {
  return `${month}-01`;
}

function monthDate(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 15));
}

const monthLongFormatter = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const monthShortFormatter = new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "UTC" });

/** « décembre 2026 ». */
export function formatMonthLong(month: string): string {
  return monthLongFormatter.format(monthDate(month));
}

/** « févr. 27 ». */
export function formatMonthShort(month: string): string {
  return `${monthShortFormatter.format(monthDate(month))} ${month.slice(2, 4)}`;
}

const dayLibrevilleFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: LIBREVILLE,
});

/** « 21 décembre 2026 », jour calendaire de Libreville. */
export function formatDayLibreville(iso: string): string {
  return dayLibrevilleFormatter.format(new Date(iso));
}

const compactFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** Montant abrégé pour les axes : « 950 », « 62,5 k », « 1,2 M ». */
export function formatCompactXaf(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${compactFormatter.format(value / 1_000_000)} M`;
  if (abs >= 1_000) return `${compactFormatter.format(value / 1_000)} k`;
  return compactFormatter.format(Math.round(value));
}

/** Taux affiché « 42 % », ou « — » si inconnu. */
export function formatRate(rate: number | null): string {
  if (rate == null || !Number.isFinite(rate)) return "—";
  return `${pctFormatter.format(Math.round(rate * 100))} %`;
}

/** « il y a 3 min », « à l'instant », « il y a 2 h ». */
export function formatUpdatedAgo(updatedAt: number, now: number = Date.now()): string {
  const minutes = Math.floor((now - updatedAt) / 60_000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  return `il y a ${Math.floor(minutes / 60)} h`;
}

// ---------------------------------------------------------------------------
// Relances
// ---------------------------------------------------------------------------

export type DaysLeftTone = "urgent" | "soon" | "later";

/** Rouge J-1/J-2, ambre J-3 à J-5, gris J-6/J-7. */
export function daysLeftTone(daysLeft: number): DaysLeftTone {
  if (daysLeft <= 2) return "urgent";
  if (daysLeft <= 5) return "soon";
  return "later";
}

export function daysLeftLabel(daysLeft: number): string {
  return daysLeft <= 0 ? "Aujourd'hui" : `J-${daysLeft}`;
}

/** Prénom = premier mot du nom. */
export function firstName(nom: string | null): string {
  return (nom ?? "").trim().split(/\s+/)[0] ?? "";
}

export function relanceMessage(opts: { nom: string | null; planLabel: string; expiresOn: string; link: string }): string {
  const prenom = firstName(opts.nom);
  return (
    `Bonjour${prenom ? ` ${prenom}` : ""}, votre formule ${opts.planLabel} Iwadu Cash arrive à échéance le ${opts.expiresOn}. ` +
    `Vous pouvez la renouveler en 1 minute depuis l'application : ${opts.link}. Merci de votre confiance !`
  );
}

/** Lien wa.me (chiffres seuls), ou null si le numéro est inexploitable. */
export function whatsappLink(phone: string | null, message: string): string | null {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (digits.length < 8) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/** Repère du message libre de l'admin, remplacé par le prénom de chaque compte. */
export const PRENOM_PLACEHOLDER = "{prénom}";

/** Message WhatsApp personnalisé ; sans prénom connu, le repère disparaît. */
export function personalizeMessage(template: string, nom: string | null): string {
  const prenom = firstName(nom);
  const text = prenom
    ? template.split(PRENOM_PLACEHOLDER).join(prenom)
    : template.replace(/[ \u00a0]?\{prénom\}/g, "");
  return text.trim();
}

// ---------------------------------------------------------------------------
// Tableau de pilotage : axe, erreurs, mini-courbes, alertes
// ---------------------------------------------------------------------------

/** Plafond « rond » de l'axe : 1, 2, 2,5 ou 5 × 10^n, jamais 0. */
export function niceMax(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (m * magnitude >= value) return m * magnitude;
  }
  return 10 * magnitude;
}

/** Message lisible pour les erreurs Supabase (fonction absente, accès refusé). */
export function pilotageErrorMessage(error: unknown): string | null {
  if (!error) return null;
  const e = error as { code?: string; message?: string };
  if (e.code === "PGRST202" || e.code === "42883") {
    return "Le tableau de pilotage n'est pas encore installé en production (migration à appliquer).";
  }
  if (e.code === "42501") return "Accès réservé aux administrateurs.";
  return e.message || "Impossible de charger les indicateurs de pilotage.";
}

/** Les 6 derniers mois de la série jusqu'au mois affiché (inclus). */
export function sparkWindow(series: KpiSeriesPoint[] | undefined, month: string, pick: (p: KpiSeriesPoint) => number | null) {
  if (!series) return [];
  return series.filter((p) => p.month <= month).slice(-6).map(pick);
}

export interface PilotageAlert {
  key: string;
  label: string;
  target: string;
  tone: "bad" | "warn";
}

export function pilotageAlerts(cur: MonthKpis, expiringCount: number): PilotageAlert[] {
  const alerts: PilotageAlert[] = [];
  const missing = missingReceipts(cur);
  if (missing > 0) alerts.push({ key: "receipts", label: `${missing} reçu${missing > 1 ? "s" : ""} non envoyé${missing > 1 ? "s" : ""}`, target: "kpi-paiements", tone: "bad" });
  if (cur.payments.pending_stale > 0)
    alerts.push({ key: "stale", label: `${cur.payments.pending_stale} paiement${cur.payments.pending_stale > 1 ? "s" : ""} bloqué${cur.payments.pending_stale > 1 ? "s" : ""}`, target: "kpi-paiements", tone: "warn" });
  if (expiringCount > 0) alerts.push({ key: "expiring", label: `${expiringCount} à relancer cette semaine`, target: "pilotage-relances", tone: "warn" });
  const goals = monthlyGoals(cur.month.slice(0, 7));
  const rev = targetProgress(cur.revenue.amount, goals?.revenueXaf ?? null);
  if (rev?.status === "behind") alerts.push({ key: "revenue", label: "Chiffre d'affaires en retard sur l'objectif", target: "pilotage-kpis", tone: "bad" });
  return alerts;
}
