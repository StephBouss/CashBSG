import { useQuery } from "@tanstack/react-query";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";

/** Compteurs de questions IA lus depuis le journal ai_usage (pas ai_messages). */
export interface AiUsageStatus {
  monthUsed: number;
  monthLimit: number | null;
  dayUsed: number;
  dayLimit: number | null;
  /** Plafond hebdomadaire de la phase de test (null hors test). */
  weekUsed: number;
  weekLimit: number | null;
}

export function useAiUsageStatus() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["ai-usage-status", user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async (): Promise<AiUsageStatus> => {
      const { data, error } = await supabase.rpc("ai_usage_status");
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as
        | {
            month_used: number;
            month_limit: number | null;
            day_used: number;
            day_limit: number | null;
            week_used?: number;
            week_limit?: number | null;
          }
        | undefined;
      return {
        monthUsed: row?.month_used ?? 0,
        monthLimit: row?.month_limit ?? null,
        dayUsed: row?.day_used ?? 0,
        dayLimit: row?.day_limit ?? null,
        weekUsed: row?.week_used ?? 0,
        weekLimit: row?.week_limit ?? null,
      };
    },
  });
}

export type QuotaBlock = { reason: "month" | "day" | "week"; limit: number } | null;

/** Plafond atteint d'après les compteurs (le serveur reste seul juge). */
export function quotaBlock(status: AiUsageStatus | undefined): QuotaBlock {
  if (!status) return null;
  if (status.weekLimit != null && status.weekUsed >= status.weekLimit) {
    return { reason: "week", limit: status.weekLimit };
  }
  if (status.monthLimit != null && status.monthUsed >= status.monthLimit) {
    return { reason: "month", limit: status.monthLimit };
  }
  if (status.dayLimit != null && status.dayUsed >= status.dayLimit) {
    return { reason: "day", limit: status.dayLimit };
  }
  return null;
}

export interface MonthlyReview {
  status: "ready" | "pending" | "empty";
  periodStart: string;
  periodLabel: string;
  content?: string;
}

/**
 * Appel d'une action de l'Edge Function ai-advisor (bilan mensuel, bilan du
 * défi) : le message d'erreur renvoyé par la fonction remonte tel quel.
 */
export async function invokeAdvisorAction<T>(action: "monthly_review" | "challenge_review"): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>("ai-advisor", { body: { action } });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null);
      throw new Error(body?.error ?? error.message);
    }
    throw error;
  }
  if (!data) throw new Error("Réponse vide du conseiller IA.");
  return data;
}

/**
 * Bilan Iwadu du dernier mois complet. Le premier appel du mois le génère
 * (hors quota de questions) ; les suivants le relisent. Tant qu'un autre
 * onglet le prépare, on réinterroge toutes les 5 s.
 */
export function useMonthlyReview(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["ai-monthly-review", user?.id],
    enabled: !!user && enabled,
    staleTime: 60 * 60 * 1000,
    retry: 1,
    queryFn: () => invokeAdvisorAction<MonthlyReview>("monthly_review"),
    refetchInterval: (query) => (query.state.data?.status === "pending" ? 5000 : false),
  });
}
