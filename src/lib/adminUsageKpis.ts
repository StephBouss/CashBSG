// Calculs purs du lot 2 du pilotage (usage et croissance) : activation,
// rétention, coût de l'IA, marge estimée, entonnoir, NPS. Aucune dépendance
// à React ni à Supabase.

import { FIXED_MONTHLY_COSTS_XAF, USD_TO_XAF } from "@/lib/adminTargets";
import { MIN_SAMPLE, safeRate } from "@/lib/adminKpis";

// ---------------------------------------------------------------------------
// Types renvoyés par admin_usage_kpis
// ---------------------------------------------------------------------------

export interface UsageMonth {
  month: string;
  as_of: string;
  is_current: boolean;
  activation: { eligible: number; activated: number; paid: number };
  active: {
    active_7d: number;
    active_30d: number;
    active_month: number;
    signed_in_7d: number | null;
    signed_in_30d: number | null;
  };
  ai: { cost_usd: number; paid_cost_usd: number; paid_users: number; free_cost_usd: number; free_active: number };
  revenue: number;
  signups_daily: { day: string; signups: number; referred: number }[];
  referral: { referred: number; converted: number; rewarded: number };
  challenge: { started: number; completed: number; conversion_base: number; converted: number };
  satisfaction: {
    responses: number;
    responses_month: number;
    rating_count: number;
    rating_avg: number | null;
    nps_count: number;
    promoters: number;
    detractors: number;
  };
}

export interface RetentionCohort {
  month: string;
  signups: number;
  /** null : cohorte trop jeune pour mesurer J7. */
  d7: number | null;
  /** null : cohorte trop jeune pour mesurer J30. */
  d30: number | null;
}

export interface UsageKpis {
  generated_at: string;
  current: UsageMonth;
  previous: UsageMonth;
  retention: RetentionCohort[];
}

// ---------------------------------------------------------------------------
// KPI 7 et entonnoir
// ---------------------------------------------------------------------------

/** Part des inscrits (7 à 30 jours) ayant saisi au moins 3 opérations en 7 jours. */
export function activationRate(u: UsageMonth): number | null {
  return safeRate(u.activation.activated, u.activation.eligible);
}

export interface FunnelStep {
  label: string;
  value: number;
  /** Taux de passage depuis l'étape précédente (null pour la première ou si l'étape précédente est vide). */
  passRate: number | null;
}

/** Inscrits → Activés → Payants, sur la même cohorte (inscrits depuis 7 à 30 jours). */
export function funnelSteps(u: UsageMonth): FunnelStep[] {
  const { eligible, activated, paid } = u.activation;
  return [
    { label: "Inscrits", value: eligible, passRate: null },
    { label: "Activés", value: activated, passRate: safeRate(activated, eligible) },
    { label: "Payants", value: paid, passRate: safeRate(paid, activated) },
  ];
}

// ---------------------------------------------------------------------------
// KPI 8 : rétention
// ---------------------------------------------------------------------------

/** Taux d'une cellule de rétention : null si la cohorte est trop jeune ou vide. */
export function retentionRate(retained: number | null, signups: number): number | null {
  if (retained == null) return null;
  return safeRate(retained, signups);
}

// ---------------------------------------------------------------------------
// KPI 10 et 11 : coût de l'IA et marge
// ---------------------------------------------------------------------------

export function usdToXaf(usd: number): number {
  return Number(usd) * USD_TO_XAF;
}

export interface AiCostSplit {
  totalXaf: number;
  /** Coût IA des abonnés payants ÷ nombre d'abonnés payants (FCFA). */
  perPaidXaf: number | null;
  /** Coût IA des gratuits ÷ nombre de gratuits actifs du mois (FCFA). */
  perFreeXaf: number | null;
}

export function aiCostSplit(u: UsageMonth): AiCostSplit {
  const ai = u.ai;
  return {
    totalXaf: usdToXaf(ai.cost_usd),
    perPaidXaf: ai.paid_users > 0 ? usdToXaf(ai.paid_cost_usd) / ai.paid_users : null,
    perFreeXaf: ai.free_active > 0 ? usdToXaf(ai.free_cost_usd) / ai.free_active : null,
  };
}

/** Revenu encaissé − coût IA (FCFA) − charges fixes mensuelles. */
export function estimatedMargin(u: UsageMonth): number {
  return Math.round(Number(u.revenue) - usdToXaf(u.ai.cost_usd) - FIXED_MONTHLY_COSTS_XAF);
}

// ---------------------------------------------------------------------------
// KPI 12 : inscriptions par jour
// ---------------------------------------------------------------------------

export function signupsTotals(u: UsageMonth): { signups: number; referred: number; referredShare: number | null } {
  const signups = u.signups_daily.reduce((s, d) => s + d.signups, 0);
  const referred = u.signups_daily.reduce((s, d) => s + d.referred, 0);
  return { signups, referred, referredShare: safeRate(referred, signups) };
}

// ---------------------------------------------------------------------------
// KPI 14 : défi 7 jours
// ---------------------------------------------------------------------------

export function challengeCompletionRate(u: UsageMonth): number | null {
  return safeRate(u.challenge.completed, u.challenge.started);
}

export function challengeConversionRate(u: UsageMonth): number | null {
  return safeRate(u.challenge.converted, u.challenge.conversion_base);
}

// ---------------------------------------------------------------------------
// KPI 15 : satisfaction
// ---------------------------------------------------------------------------

/** NPS = % de 9-10 − % de 0-6, entre −100 et +100 ; null sous 5 réponses. */
export function npsScore(s: UsageMonth["satisfaction"]): number | null {
  if (s.nps_count < MIN_SAMPLE) return null;
  return Math.round(((s.promoters - s.detractors) / s.nps_count) * 100);
}

/** Note moyenne sur 5 ; null sous 5 réponses. */
export function averageRating(s: UsageMonth["satisfaction"]): number | null {
  if (s.rating_count < MIN_SAMPLE || s.rating_avg == null) return null;
  return Number(s.rating_avg);
}

/**
 * Point de la jauge demi-cercle pour un NPS (−100 à gauche, +100 à droite),
 * sur un cercle de centre (cx, cy) et de rayon r, arc supérieur.
 */
export function npsGaugePoint(nps: number, cx: number, cy: number, r: number): { x: number; y: number } {
  const clamped = Math.max(-100, Math.min(100, nps));
  const angle = Math.PI * (1 - (clamped + 100) / 200); // π (gauche) → 0 (droite)
  return { x: cx + r * Math.cos(angle), y: cy - r * Math.sin(angle) };
}
