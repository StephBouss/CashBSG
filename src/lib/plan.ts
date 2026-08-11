import type { Plan } from "@/types/budget";
import type { PlanCatalogEntry } from "@/hooks/usePlanCatalog";

export const PLAN_LABELS: Record<Plan, string> = {
  free: "Iwadu Free",
  essentiel: "Iwadu Essentiel",
  pro: "Iwadu Pro",
  business: "Iwadu Business",
};

export const PLAN_ORDER: Plan[] = ["free", "essentiel", "pro", "business"];

/** Offres au-dessus du plan actuel, dans l'ordre. */
export function upgradeOptions(plan: Plan): Plan[] {
  return PLAN_ORDER.slice(PLAN_ORDER.indexOf(plan) + 1);
}

/** Objectifs financiers illimités : réservé aux offres payantes (voir tarifs).
 * Temporairement désactivé à la demande — accessible à tous les plans pour
 * l'instant. Remettre `return plan !== "free";` pour réactiver le gating. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canAccessGoals(_plan: Plan): boolean {
  return true;
}

/** Historique complet (rapports sur plusieurs mois) : réservé aux offres payantes. */
export function canAccessFullHistory(plan: Plan): boolean {
  return plan !== "free";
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
 * IC-010 — description des entitlements d'un plan dérivée du catalogue
 * serveur (plan_catalog) reçu en argument, plus aucune table de valeurs
 * dupliquée côté client : impossible de faire diverger l'affichage de ce
 * que le serveur applique réellement.
 */
export function planFeatureList(entry: PlanCatalogEntry): string[] {
  const features = [
    entry.trackerLimit === null
      ? "Tracker de dépenses illimité"
      : `Tracker de dépenses : ${entry.trackerLimit} entrées/mois`,
    entry.savingsEpargneLimit === null && entry.savingsInvestissementLimit === null
      ? "Comptes épargne & investissement illimités"
      : `Comptes épargne (${entry.savingsEpargneLimit ?? "illimité"}) et investissement (${entry.savingsInvestissementLimit ?? "illimité"})`,
  ];
  if (canAccessFullHistory(entry.plan)) {
    features.push("Historique complet & rapports détaillés");
  }
  features.push(`Conseiller IA « Iwadu » : ${entry.aiQuota} questions/mois`);
  return features;
}
