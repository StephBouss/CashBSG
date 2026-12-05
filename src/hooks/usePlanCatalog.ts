import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { REFERENCE_QUERY_OPTIONS } from "@/lib/queryConfig";
import type { Plan } from "@/types/budget";

export interface PlanCatalogEntry {
  plan: Plan;
  sortOrder: number;
  label: string;
  priceDisplay: string;
  priceMonthlyXaf: number;
  priceAnnualXaf: number;
  aiQuota: number;
  trackerLimit: number | null;
  savingsEpargneLimit: number | null;
  savingsInvestissementLimit: number | null;
  goalsLimit: number | null;
  /** Jours d'historique visibles ligne à ligne ; null = complet. */
  historyDays: number | null;
  aiDailyLimit: number | null;
  /** Export CSV des transactions (l'export JSON complet reste ouvert à tous). */
  exportEnabled: boolean;
  reportsLevel: ReportsLevel;
  householdEnabled: boolean;
  accountsIncluded: number;
  commercialisable: boolean;
}

export type ReportsLevel = "summary" | "monthly" | "advanced";

interface PlanCatalogRow {
  plan: Plan;
  sort_order: number;
  label: string;
  price_display: string;
  price_monthly_xaf: number;
  price_annual_xaf: number;
  ai_quota: number;
  tracker_limit: number | null;
  savings_epargne_limit: number | null;
  savings_investissement_limit: number | null;
  goals_limit: number | null;
  history_days: number | null;
  ai_daily_limit: number | null;
  export_enabled: boolean;
  reports_level: ReportsLevel;
  household_enabled: boolean;
  accounts_included: number;
  commercialisable: boolean;
}

/**
 * IC-010 — catalogue serveur des plans
 * (supabase/migrations/20260806120000_plan_catalog.sql,
 * 20260807130000_plan_catalog_single_source.sql,
 * 20260811100000_goals_limit.sql,
 * 20261206090000_pricing_v2_duo.sql) : seule source de vérité
 * exécutable des prix/quotas/limites. `src/lib/plan.ts` ne conserve plus
 * que des types et helpers purs (aucune table de valeurs dupliquée) — tout
 * affichage de prix/quota consomme ce hook directement.
 */
export function usePlanCatalog() {
  return useQuery({
    queryKey: ["plan-catalog"],
    ...REFERENCE_QUERY_OPTIONS,
    queryFn: async (): Promise<PlanCatalogEntry[]> => {
      const { data, error } = await supabase.rpc("get_plan_catalog");
      if (error) throw error;

      return (data as PlanCatalogRow[]).map((row) => ({
        plan: row.plan,
        sortOrder: row.sort_order,
        label: row.label,
        priceDisplay: row.price_display,
        priceMonthlyXaf: Number(row.price_monthly_xaf),
        priceAnnualXaf: Number(row.price_annual_xaf),
        aiQuota: row.ai_quota,
        trackerLimit: row.tracker_limit,
        savingsEpargneLimit: row.savings_epargne_limit,
        savingsInvestissementLimit: row.savings_investissement_limit,
        goalsLimit: row.goals_limit,
        historyDays: row.history_days,
        aiDailyLimit: row.ai_daily_limit,
        exportEnabled: row.export_enabled,
        reportsLevel: row.reports_level,
        householdEnabled: row.household_enabled,
        accountsIncluded: row.accounts_included,
        commercialisable: row.commercialisable,
      }));
    },
  });
}

/** Entrée du catalogue pour un plan donné (undefined tant que le catalogue charge). */
export function findPlanEntry(catalog: PlanCatalogEntry[] | undefined, plan: Plan): PlanCatalogEntry | undefined {
  return catalog?.find((c) => c.plan === plan);
}
