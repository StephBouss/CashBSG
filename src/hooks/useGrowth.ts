import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { invokeAdvisorAction } from "@/hooks/useAiUsage";
import { clearPendingReferral, readPendingReferral, type ClaimResult } from "@/lib/referral";

export interface GrowthOverview {
  referralCode: string;
  signedUp: number;
  converted: number;
  rewarded: number;
  pendingFreeMonths: number;
  appliedFreeMonths: number;
}

/** Code de parrainage (créé au premier affichage) et compteurs. */
export function useGrowthOverview() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["growth-overview", user?.id],
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async (): Promise<GrowthOverview> => {
      const { data: code, error: codeError } = await supabase.rpc("get_my_referral_code");
      if (codeError) throw codeError;
      const { data, error } = await supabase.rpc("my_growth_overview");
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as
        | {
            referrals_signed_up: number;
            referrals_converted: number;
            referrals_rewarded: number;
            pending_free_months: number;
            applied_free_months: number;
          }
        | undefined;
      return {
        referralCode: code as string,
        signedUp: row?.referrals_signed_up ?? 0,
        converted: row?.referrals_converted ?? 0,
        rewarded: row?.referrals_rewarded ?? 0,
        pendingFreeMonths: row?.pending_free_months ?? 0,
        appliedFreeMonths: row?.applied_free_months ?? 0,
      };
    },
  });
}

/**
 * Transmet le code de parrainage mémorisé à l'inscription, une fois le compte
 * connecté. Le code est effacé dès que la base a répondu (accepté ou refusé) ;
 * en cas d'erreur réseau, il sera retenté à la prochaine visite.
 */
export function useClaimPendingReferral() {
  const { user } = useAuth();
  const done = useRef(false);
  useEffect(() => {
    if (!user || done.current) return;
    const code = readPendingReferral();
    if (!code) return;
    done.current = true;
    void supabase.rpc("claim_referral", { p_code: code }).then(({ data, error }) => {
      if (error) {
        done.current = false;
        return;
      }
      if ((data as ClaimResult) !== "ok") console.info("Parrainage non appliqué :", data);
      clearPendingReferral();
    });
  }, [user]);
}

export interface SpendingChallenge {
  startDate: string;
  status: "active" | "completed";
}

export function useSpendingChallenge() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["spending-challenge", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<SpendingChallenge | null> => {
      const { data, error } = await supabase
        .from("spending_challenges")
        .select("start_date, status")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data ? { startDate: data.start_date as string, status: data.status as SpendingChallenge["status"] } : null;
    },
  });
}

export function useStartSpendingChallenge() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("start_spending_challenge");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spending-challenge", user?.id] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export interface ChallengeReview {
  status: "ready" | "pending" | "empty" | "not_ready" | "none";
  startDate?: string;
  day?: number;
  content?: string;
  upgradeUrl?: string | null;
}

/** Bilan du défi : généré au premier accès dès le jour 7, puis relu. */
export function useChallengeReview(enabled: boolean) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ["challenge-review", user?.id],
    enabled: !!user && enabled,
    staleTime: 60 * 60 * 1000,
    retry: 1,
    refetchInterval: (query) => (query.state.data?.status === "pending" ? 5000 : false),
    queryFn: async (): Promise<ChallengeReview> => {
      const data = await invokeAdvisorAction<ChallengeReview>("challenge_review");
      if (data.status === "ready") queryClient.invalidateQueries({ queryKey: ["spending-challenge", user?.id] });
      return data;
    },
  });
}
