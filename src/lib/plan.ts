import type { Plan } from "@/types/budget";
import type { PlanCatalogEntry, ReportsLevel } from "@/hooks/usePlanCatalog";

export const PLAN_LABELS: Record<Plan, string> = {
  free: "Gratuit",
  start: "Start",
  essentiel: "Essentiel",
  pro: "Pro",
  duo: "Duo",
  business: "Business (ancien)",
};

/** Page de choix de la formule, juste après l'inscription. */
export const CHOOSE_PLAN_PATH = "/bienvenue";

/** Ordre croissant des formules en vente (Business est retiré de la vente). */
export const PLAN_ORDER: Plan[] = ["free", "start", "essentiel", "pro", "duo"];

/**
 * Ordre d'affichage sur la page Mise à niveau : la plus chère d'abord
 * (ancrage de prix), puis décroissant.
 */
export const UPGRADE_DISPLAY_ORDER: Plan[] = ["duo", "pro", "essentiel", "start", "free"];

/** Rang d'un plan (Business, retiré de la vente, est rangé au niveau de Pro). */
function rank(plan: Plan): number {
  return plan === "business" ? PLAN_ORDER.indexOf("pro") : PLAN_ORDER.indexOf(plan);
}

/** Offres au-dessus du plan actuel, en ordre croissant. */
export function upgradeOptions(plan: Plan): Plan[] {
  return PLAN_ORDER.filter((p) => rank(p) > rank(plan));
}

/** Le plan réellement actif compte tenu de l'expiration — même règle stricte
 * que has_paid_plan()/effective_plan() côté serveur (P0.9,
 * supabase/migrations/20260806101500_strict_plan_expiration.sql) : un plan
 * payant sans date d'expiration n'est PAS considéré comme actif (une mise à
 * niveau manuelle sans plan_expires_at ne doit jamais valoir un accès à
 * vie). */
export function effectivePlan(plan: Plan, planExpiresAt: string | null): Plan {
  if (plan !== "free" && (!planExpiresAt || new Date(planExpiresAt) <= new Date())) {
    return "free";
  }
  return plan;
}

/**
 * Limites d'un plan, lues dans le catalogue serveur (plan_catalog) : aucune
 * valeur codée en dur ici, le serveur reste seul juge (triggers, RLS, RPC).
 * Ces helpers ne servent qu'à l'affichage. `null` = illimité.
 */
export interface PlanLimits {
  aiQuota: number;
  aiDailyLimit: number | null;
  trackerLimit: number | null;
  savingsEpargne: number | null;
  savingsInvestissement: number | null;
  goals: number | null;
  historyDays: number | null;
  exportEnabled: boolean;
  reportsLevel: ReportsLevel;
  householdEnabled: boolean;
  accountsIncluded: number;
}

export function getPlanLimits(entry: PlanCatalogEntry): PlanLimits {
  return {
    aiQuota: entry.aiQuota,
    aiDailyLimit: entry.aiDailyLimit,
    trackerLimit: entry.trackerLimit,
    savingsEpargne: entry.savingsEpargneLimit,
    savingsInvestissement: entry.savingsInvestissementLimit,
    goals: entry.goalsLimit,
    historyDays: entry.historyDays,
    exportEnabled: entry.exportEnabled,
    reportsLevel: entry.reportsLevel,
    householdEnabled: entry.householdEnabled,
    accountsIncluded: entry.accountsIncluded,
  };
}

/** Export CSV des transactions (l'export JSON complet reste ouvert à tous). */
export function canExport(entry: PlanCatalogEntry | undefined): boolean {
  return entry?.exportEnabled ?? false;
}

/** Jours d'historique visibles ; null = historique complet. */
export function historyDays(entry: PlanCatalogEntry | undefined): number | null {
  return entry ? entry.historyDays : 30;
}

export function canUseHousehold(entry: PlanCatalogEntry | undefined): boolean {
  return entry?.householdEnabled ?? false;
}

/** Nombre de mois de rapports consultables selon le niveau de rapports. */
export function reportPeriodsFor(level: ReportsLevel): { key: string; label: string; months: number }[] {
  const periods = [{ key: "mois", label: "Mois", months: 1 }];
  if (level === "monthly" || level === "advanced") {
    periods.push({ key: "trimestre", label: "Trimestre", months: 3 }, { key: "annee", label: "Année", months: 12 });
  }
  if (level === "advanced") {
    periods.push({ key: "deux-ans", label: "2 ans", months: 24 });
  }
  return periods;
}

const fcfa = new Intl.NumberFormat("fr-FR");

/** Montant en FCFA, avec espaces insécables normalisés (ex. « 7 500 FCFA »). */
export function formatFcfa(amount: number): string {
  return `${fcfa.format(amount).replace(/[\u202f\u00a0]/g, " ")} FCFA`;
}

/**
 * Frais Mobile Money répercutés au client (décision du 7 décembre 2026) :
 * le montant réglé est tel qu'après prélèvement de l'opérateur (2,5 %),
 * Iwadu Cash reçoit au moins le prix de l'offre. Arrondi aux 5 FCFA
 * supérieurs. Ex. Essentiel 2 500 → 2 565 FCFA.
 */
export const MOBILE_MONEY_FEE_RATE = 0.025;

export function mobileMoneyAmount(price: number): number {
  if (price <= 0) return 0;
  return Math.ceil(price / (1 - MOBILE_MONEY_FEE_RATE) / 5) * 5;
}

function limitLabel(value: number | null, singular: string, plural: string): string {
  if (value === null) return `${plural} illimités`;
  return `${value} ${value > 1 ? plural : singular}`;
}

function historyLabel(days: number | null): string {
  if (days === null) return "Historique complet";
  if (days >= 365) return "Historique sur 12 mois";
  return `Historique des ${days} derniers jours`;
}

const REPORTS_LABELS: Record<ReportsLevel, string> = {
  summary: "Résumé du mois",
  monthly: "Rapports mensuels, trimestriels et annuels",
  advanced: "Rapports avancés sur 2 ans",
};

/**
 * IC-010 — description des entitlements d'un plan dérivée du catalogue
 * serveur (plan_catalog) reçu en argument, plus aucune table de valeurs
 * dupliquée côté client : impossible de faire diverger l'affichage de ce
 * que le serveur applique réellement.
 */
export function planFeatureList(entry: PlanCatalogEntry): string[] {
  const features: string[] = [];
  if (entry.householdEnabled) {
    features.push(`${entry.accountsIncluded} comptes : vous et votre partenaire, chacun avec ses données privées`);
    features.push("Espace commun « Notre foyer » : dépenses et objectifs partagés");
  }
  features.push(
    entry.trackerLimit === null ? "Tracker de dépenses illimité" : `Tracker : ${entry.trackerLimit} saisies/mois`,
    historyLabel(entry.historyDays),
    REPORTS_LABELS[entry.reportsLevel],
    entry.goalsLimit === null
      ? "Objectifs d'épargne illimités"
      : `${entry.goalsLimit} objectif${entry.goalsLimit > 1 ? "s" : ""} d'épargne`,
    entry.savingsEpargneLimit === null && entry.savingsInvestissementLimit === null
      ? "Comptes épargne & investissement illimités"
      : `${limitLabel(entry.savingsEpargneLimit, "compte épargne", "comptes épargne")} · ${limitLabel(entry.savingsInvestissementLimit, "compte investissement", "comptes investissement")}`,
    `Conseiller IA « Iwadu » : ${entry.aiQuota} questions/mois${entry.householdEnabled ? " chacun" : ""}`
  );
  if (entry.exportEnabled) features.push("Export CSV / Excel de vos transactions");
  return features;
}
