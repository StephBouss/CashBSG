import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { REFERENCE_QUERY_OPTIONS, VOLATILE_QUERY_OPTIONS } from "@/lib/queryConfig";
import type { Plan } from "@/types/budget";

export type BillingPeriod = "monthly" | "yearly";

interface UpgradeRequest {
  id: string;
  requested_plan: Plan;
  billing_period: BillingPeriod;
  status: string;
  created_at: string;
}

export function usePendingUpgradeRequest() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["upgrade_requests", user?.id],
    enabled: !!user,
    ...VOLATILE_QUERY_OPTIONS,
    queryFn: async (): Promise<UpgradeRequest | null> => {
      const { data, error } = await supabase
        .from("upgrade_requests")
        .select("id, requested_plan, billing_period, status, created_at")
        .eq("status", "en_attente")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function useCreateUpgradeRequest() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      currentPlan,
      requestedPlan,
      billingPeriod,
    }: {
      currentPlan: Plan;
      requestedPlan: Plan;
      billingPeriod: BillingPeriod;
    }) => {
      if (!user) throw new Error("Non authentifié.");
      const { error } = await supabase.from("upgrade_requests").insert({
        user_id: user.id,
        current_plan: currentPlan,
        requested_plan: requestedPlan,
        billing_period: billingPeriod,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["upgrade_requests", user?.id] });
    },
  });
}

export interface FounderOffer {
  enabled: boolean;
  totalSlots: number;
  remainingSlots: number;
}

/** Tarif fondateur (app_settings.founder_pricing) : activable/désactivable côté base. */
export function useFounderOffer() {
  return useQuery({
    queryKey: ["founder-offer"],
    ...REFERENCE_QUERY_OPTIONS,
    queryFn: async (): Promise<FounderOffer | null> => {
      const { data, error } = await supabase.rpc("get_founder_offer");
      if (error) throw error;
      const row = (data as { enabled: boolean; total_slots: number; remaining_slots: number }[] | null)?.[0];
      return row ? { enabled: row.enabled, totalSlots: row.total_slots, remainingSlots: row.remaining_slots } : null;
    },
  });
}
