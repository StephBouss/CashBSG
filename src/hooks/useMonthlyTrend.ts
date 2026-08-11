import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { VOLATILE_QUERY_OPTIONS } from "@/lib/queryConfig";

export interface MonthlyTrendPoint {
  label: string;
  monthStart: string;
  totalRevenus: number;
  totalDepenses: number;
  solde: number;
  /** Dépôts − retraits d'épargne réels du mois (P0.4) — à ne pas confondre
   * avec `solde`, qui reste une différence revenus/dépenses payées. */
  epargneNette: number;
}

interface FinancialTrendRow {
  month_start: string;
  total_revenus: number;
  total_depenses: number;
  solde: number;
  epargne_nette: number;
}

const monthLabelFormatter = new Intl.DateTimeFormat("fr-FR", { month: "short" });

/**
 * Revenus/dépenses/solde des `months` derniers mois (mois courant inclus) —
 * IC-003 : un seul RPC canonique (financial_trend, cohérent avec
 * financial_summary : dépenses payées par `date_paiement`), plus aucune
 * formule financière dupliquée côté client.
 */
export function useMonthlyTrend(months = 6) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["monthly-trend", user?.id, months],
    enabled: !!user,
    ...VOLATILE_QUERY_OPTIONS,
    queryFn: async (): Promise<MonthlyTrendPoint[]> => {
      const { data, error } = await supabase.rpc("financial_trend", { p_months: months });

      if (error) throw error;

      return (data as FinancialTrendRow[]).map((row) => ({
        label: monthLabelFormatter.format(new Date(`${row.month_start}T00:00:00`)),
        monthStart: row.month_start,
        totalRevenus: Number(row.total_revenus),
        totalDepenses: Number(row.total_depenses),
        solde: Number(row.solde),
        epargneNette: Number(row.epargne_nette),
      }));
    },
  });
}
