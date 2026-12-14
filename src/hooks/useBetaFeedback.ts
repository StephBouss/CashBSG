import { useMutation, useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import type { BetaFeedback } from "@/lib/betaMarketStudy";

export interface BetaFeedbackInput {
  name: string;
  country: string;
  impressions: string;
  improvements: string;
  rating: number | null;
  nps: number | null;
  profile: string | null;
  currentTools: string[];
  paymentMethods: string[];
  priceRange: string | null;
  currency: string;
  /** Champ piège invisible : rempli uniquement par les robots. */
  website: string;
}

/** Envoi d'un avis (avec ou sans compte) via la RPC submit_beta_feedback. */
export function useSubmitBetaFeedback() {
  return useMutation({
    mutationFn: async (input: BetaFeedbackInput) => {
      const { error } = await supabase.rpc("submit_beta_feedback", {
        p_name: input.name,
        p_country: input.country,
        p_impressions: input.impressions,
        p_improvements: input.improvements || null,
        p_rating: input.rating,
        p_nps: input.nps,
        p_profile: input.profile,
        p_current_tools: input.currentTools,
        p_payment_methods: input.paymentMethods,
        p_price_range: input.priceRange,
        p_currency: input.currency,
        p_website: input.website || null,
      });
      if (error) {
        if (error.message?.includes("beta_feedback_rate_limited")) {
          throw new Error("Vous avez déjà envoyé plusieurs avis. Merci ! Réessayez un peu plus tard si besoin.");
        }
        throw new Error("Votre avis n'a pas pu être envoyé. Vérifiez votre connexion et réessayez.");
      }
    },
  });
}

interface BetaFeedbackRow {
  id: string;
  created_at: string;
  user_id: string | null;
  source: "app" | "public";
  name: string;
  country: string;
  impressions: string;
  improvements: string | null;
  rating: number | null;
  nps: number | null;
  profile: string | null;
  current_tools: string[] | null;
  payment_methods: string[] | null;
  price_range: string | null;
  currency: string | null;
}

/** Tous les avis (réservé à l'admin, vérifié côté serveur). */
export function useAdminBetaFeedback() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["admin-beta-feedback", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<BetaFeedback[]> => {
      const { data, error } = await supabase.rpc("admin_list_beta_feedback");
      if (error) throw error;
      return ((data ?? []) as BetaFeedbackRow[]).map((r) => ({
        id: r.id,
        createdAt: r.created_at,
        userId: r.user_id,
        source: r.source,
        name: r.name,
        country: r.country,
        impressions: r.impressions,
        improvements: r.improvements,
        rating: r.rating,
        nps: r.nps,
        profile: r.profile,
        currentTools: r.current_tools ?? [],
        paymentMethods: r.payment_methods ?? [],
        priceRange: r.price_range,
        currency: r.currency,
      }));
    },
  });
}
