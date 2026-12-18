import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { BusinessKpis, ExpiringSubscription, KpiSeriesPoint } from "@/lib/adminKpis";
import { monthToDate } from "@/lib/adminKpis";

const STALE_TIME = 5 * 60 * 1000;

/** Indicateurs du mois demandé (« AAAA-MM ») et du mois précédent. */
export function useAdminBusinessKpis(month: string) {
  return useQuery({
    queryKey: ["admin-kpis", "business", month],
    staleTime: STALE_TIME,
    queryFn: async (): Promise<BusinessKpis> => {
      const { data, error } = await supabase.rpc("admin_business_kpis", { p_month: monthToDate(month) });
      if (error) throw error;
      return data as BusinessKpis;
    },
  });
}

/** Séries mensuelles (du plus ancien au plus récent) pour les graphiques. */
export function useAdminKpiSeries(months = 12) {
  return useQuery({
    queryKey: ["admin-kpis", "series", months],
    staleTime: STALE_TIME,
    queryFn: async (): Promise<KpiSeriesPoint[]> => {
      const { data, error } = await supabase.rpc("admin_kpi_series", { p_months: months });
      if (error) throw error;
      return (data ?? []) as KpiSeriesPoint[];
    },
  });
}

/** Formules qui expirent dans les `days` prochains jours (liste de relance). */
export function useAdminExpiringSubscriptions(days = 7) {
  return useQuery({
    queryKey: ["admin-kpis", "expiring", days],
    staleTime: STALE_TIME,
    queryFn: async (): Promise<ExpiringSubscription[]> => {
      const { data, error } = await supabase.rpc("admin_expiring_subscriptions", { p_days: days });
      if (error) throw error;
      return (data ?? []) as ExpiringSubscription[];
    },
  });
}
