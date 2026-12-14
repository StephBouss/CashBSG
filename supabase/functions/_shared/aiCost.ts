// Calculs purs partagés par la fonction Edge ai-advisor et testés par Vitest
// (src/lib/aiCost.test.ts). Aucune API Deno ici : ce fichier doit rester
// importable tel quel des deux côtés.

/** Tarifs DeepSeek en USD par million de tokens. */
export interface AiPrices {
  input: number;
  cachedInput: number;
  output: number;
}

/** Bloc `usage` renvoyé par l'API DeepSeek (compatible OpenAI). */
export interface DeepSeekUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  prompt_cache_hit_tokens?: number;
  prompt_cache_miss_tokens?: number;
}

export interface NormalizedUsage {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  costUsd: number;
}

/**
 * Tarifs par défaut (DeepSeek, modèle Flash, USD / million de tokens), à
 * surcharger par les secrets DEEPSEEK_PRICE_* sans redéployer le code.
 */
export const DEFAULT_PRICES: AiPrices = { input: 0.28, cachedInput: 0.028, output: 0.42 };

export const DEFAULT_MAX_OUTPUT_TOKENS = 700;

function readNumber(raw: string | undefined | null, fallback: number, { min = 0 } = {}): number {
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value >= min ? value : fallback;
}

export function readPrices(getEnv: (name: string) => string | undefined): AiPrices {
  return {
    input: readNumber(getEnv("DEEPSEEK_PRICE_INPUT"), DEFAULT_PRICES.input),
    cachedInput: readNumber(getEnv("DEEPSEEK_PRICE_CACHED_INPUT"), DEFAULT_PRICES.cachedInput),
    output: readNumber(getEnv("DEEPSEEK_PRICE_OUTPUT"), DEFAULT_PRICES.output),
  };
}

export function readMaxOutputTokens(raw: string | undefined): number {
  return Math.floor(readNumber(raw, DEFAULT_MAX_OUTPUT_TOKENS, { min: 1 }));
}

function nonNegativeInt(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Tokens et coût d'un appel. Les tokens servis depuis le cache DeepSeek sont
 * facturés au tarif « cached » ; le reste de l'entrée au tarif plein.
 */
export function normalizeUsage(usage: DeepSeekUsage | null | undefined, prices: AiPrices): NormalizedUsage {
  const promptTokens = nonNegativeInt(usage?.prompt_tokens);
  const completionTokens = nonNegativeInt(usage?.completion_tokens);
  const cachedTokens = Math.min(nonNegativeInt(usage?.prompt_cache_hit_tokens), promptTokens);
  const missTokens =
    usage?.prompt_cache_miss_tokens != null
      ? Math.min(nonNegativeInt(usage.prompt_cache_miss_tokens), promptTokens - cachedTokens)
      : promptTokens - cachedTokens;

  const costUsd =
    (missTokens * prices.input + cachedTokens * prices.cachedInput + completionTokens * prices.output) / 1_000_000;

  return { promptTokens, completionTokens, cachedTokens, costUsd: Math.round(costUsd * 1e6) / 1e6 };
}

export type QuotaReason = "month" | "day" | "week";

/** Message 429 affiché à l'utilisateur quand un plafond est atteint. */
export function quotaExceededMessage(reason: QuotaReason, limit: number | null, canUpgrade: boolean): string {
  const upgrade = canUpgrade ? " Passez à une formule supérieure pour en obtenir davantage." : "";
  if (reason === "week") {
    return `Pendant la phase de test, vous avez droit à ${limit ?? ""} questions par semaine à Iwadu. Vos questions reviennent lundi.`.replace("  ", " ");
  }
  if (reason === "day") {
    return `Vous avez posé vos ${limit ?? ""} questions du jour à Iwadu.${upgrade} Vos questions reviennent demain.`.replace("  ", " ");
  }
  return `Vous avez utilisé vos ${limit ?? ""} questions de ce mois-ci.${upgrade} Votre quota se renouvelle le 1er du mois.`.replace("  ", " ");
}

/** Décalage de l'heure d'Afrique centrale (Africa/Libreville, UTC+1, sans heure d'été). */
const LIBREVILLE_OFFSET_MS = 60 * 60 * 1000;

function isoDate(y: number, m: number, d: number): string {
  return new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
}

/** Mois en cours, en heure de Libreville : bornes incluses au format AAAA-MM-JJ. */
export function currentMonthPeriod(now: Date): { start: string; end: string } {
  const local = new Date(now.getTime() + LIBREVILLE_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  return { start: isoDate(y, m, 1), end: isoDate(y, m + 1, 0) };
}

/**
 * Période analysée par le Bilan Iwadu : le dernier mois complet, en heure de
 * Libreville (le 1er décembre à 00 h 30 locale, c'est novembre).
 */
export function previousMonthPeriod(now: Date): { start: string; end: string } {
  const local = new Date(now.getTime() + LIBREVILLE_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth() - 1;
  return { start: isoDate(y, m, 1), end: isoDate(y, m + 1, 0) };
}

export interface FreeRecommendation {
  text: string;
  plan: "essentiel";
}

/**
 * Recommandation finale du bilan pour un compte Free : une fonction payante
 * utile au vu de ses données (choix déterministe, pas laissé à l'IA).
 */
export function freePlanRecommendation(input: { hasGoals: boolean; hasData: boolean }): FreeRecommendation {
  if (!input.hasGoals) {
    return {
      text: "Prochaine étape : fixez un objectif d'épargne et suivez-le mois après mois avec la formule Essentiel.",
      plan: "essentiel",
    };
  }
  return {
    text: "Prochaine étape : comparez vos mois sur un an et exportez vos rapports avec la formule Essentiel.",
    plan: "essentiel",
  };
}

/** Jour du défi 7 jours (1 = jour du lancement), en heure de Libreville. */
export function challengeDay(startDate: string, now: Date): number {
  const local = new Date(now.getTime() + LIBREVILLE_OFFSET_MS);
  const today = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const [y, m, d] = startDate.split("-").map(Number);
  return Math.floor((today - Date.UTC(y, m - 1, d)) / 86_400_000) + 1;
}

/** Les 7 jours couverts par le défi, bornes incluses. */
export function challengeWindow(startDate: string): { start: string; end: string } {
  const [y, m, d] = startDate.split("-").map(Number);
  return { start: isoDate(y, m - 1, d), end: isoDate(y, m - 1, d + 6) };
}

export interface ChallengeNextStep {
  text: string;
  /** Formule proposée, ou null si l'étape suivante est gratuite. */
  plan: "essentiel" | null;
}

/**
 * Étape suivante proposée à la fin du défi, choisie de façon déterministe
 * (pas par l'IA) : un objectif si l'utilisateur n'en a pas, la formule
 * Essentiel s'il est en Free, sinon un budget sur le premier poste.
 */
export function challengeNextStep(input: { plan: string; hasGoals: boolean; topCategory: string | null }): ChallengeNextStep {
  const poste = input.topCategory ? `« ${input.topCategory} »` : "votre premier poste";
  if (input.plan === "free") {
    return {
      text: input.hasGoals
        ? `Prochaine étape : fixez un plafond mensuel sur ${poste} et suivez-le mois après mois avec la formule Essentiel.`
        : `Prochaine étape : transformez ce que vous économiserez sur ${poste} en objectif d'épargne, suivi chaque mois avec la formule Essentiel.`,
      plan: "essentiel",
    };
  }
  if (!input.hasGoals) {
    return {
      text: `Prochaine étape : créez un objectif d'épargne alimenté par ce que vous économiserez sur ${poste}.`,
      plan: null,
    };
  }
  return {
    text: `Prochaine étape : continuez à noter vos dépenses et comparez ${poste} d'un mois sur l'autre dans vos rapports.`,
    plan: null,
  };
}

/** Début du mois en cours en heure de Libreville, au format ISO avec fuseau. */
export function currentMonthStartTimestamp(now: Date): string {
  return `${currentMonthPeriod(now).start}T00:00:00+01:00`;
}

export interface AiUsageRow {
  user_id: string;
  kind: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number | string;
}

export interface AiCostStats {
  totalCostUsd: number;
  calls: number;
  questions: number;
  reviews: number;
  /** Utilisateurs ayant fait au moins un appel IA sur la période. */
  users: number;
  avgCostPerUserUsd: number;
  byPlan: { plan: string; users: number; calls: number; costUsd: number; avgCostPerUserUsd: number }[];
  topConsumers: { userId: string; plan: string; calls: number; tokens: number; costUsd: number }[];
}

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Coût IA d'une période pour l'admin : total, moyenne par utilisateur ayant
 * consommé, détail par formule (formule effective) et 10 plus gros consommateurs.
 */
export function aggregateAiCosts(rows: AiUsageRow[], planOf: (userId: string) => string, top = 10): AiCostStats {
  const perUser = new Map<string, { calls: number; tokens: number; cost: number }>();
  let total = 0;
  let questions = 0;
  for (const r of rows) {
    const cost = Number(r.cost_usd) || 0;
    total += cost;
    if (r.kind === "question") questions += 1;
    const u = perUser.get(r.user_id) ?? { calls: 0, tokens: 0, cost: 0 };
    u.calls += 1;
    u.tokens += (Number(r.prompt_tokens) || 0) + (Number(r.completion_tokens) || 0);
    u.cost += cost;
    perUser.set(r.user_id, u);
  }

  const plans = new Map<string, { users: number; calls: number; cost: number }>();
  for (const [userId, u] of perUser) {
    const plan = planOf(userId);
    const p = plans.get(plan) ?? { users: 0, calls: 0, cost: 0 };
    p.users += 1;
    p.calls += u.calls;
    p.cost += u.cost;
    plans.set(plan, p);
  }

  return {
    totalCostUsd: round6(total),
    calls: rows.length,
    questions,
    reviews: rows.length - questions,
    users: perUser.size,
    avgCostPerUserUsd: perUser.size ? round6(total / perUser.size) : 0,
    byPlan: [...plans.entries()]
      .map(([plan, p]) => ({
        plan,
        users: p.users,
        calls: p.calls,
        costUsd: round6(p.cost),
        avgCostPerUserUsd: round6(p.cost / p.users),
      }))
      .sort((a, b) => b.costUsd - a.costUsd),
    topConsumers: [...perUser.entries()]
      .map(([userId, u]) => ({ userId, plan: planOf(userId), calls: u.calls, tokens: u.tokens, costUsd: round6(u.cost) }))
      .sort((a, b) => b.costUsd - a.costUsd || b.calls - a.calls)
      .slice(0, top),
  };
}
