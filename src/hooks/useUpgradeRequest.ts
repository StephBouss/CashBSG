import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { REFERENCE_QUERY_OPTIONS } from "@/lib/queryConfig";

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
