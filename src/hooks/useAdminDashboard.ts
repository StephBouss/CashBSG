import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { LIVE_QUERY_OPTIONS } from "@/lib/queryConfig";

export type AdminPlan = "free" | "essentiel" | "pro" | "duo" | "business";
export type AdminStatus = "actif" | "inactif";

export interface AdminUserRow {
  id: string;
  nom: string | null;
  email: string | null;
  pays: string | null;
  /** Téléphone (format international) ; absent tant que la fonction admin-dashboard n'est pas à jour. */
  whatsapp?: string | null;
  devise: string;
  plan: AdminPlan;
  isAdmin: boolean;
  status: AdminStatus;
  createdAt: string;
  lastSignInAt: string | null;
  revenusMois: number;
  depensesMois: number;
  messagesIaMois: number;
  tokensIaTotal: number;
  objectifs: number;
  objectifsAtteints: number;
}

export interface AdminGoalRow {
  id: string;
  userId: string;
  userNom: string | null;
  userEmail: string | null;
  label: string;
  icone: string;
  montantCible: number;
  montantEpargne: number;
  dateCible: string | null;
  atteint: boolean;
}

export interface AdminUpgradeRequestRow {
  id: string;
  userId: string;
  userNom: string | null;
  userEmail: string | null;
  currentPlan: AdminPlan;
  requestedPlan: AdminPlan;
  billingPeriod: "monthly" | "yearly";
  /** Offre de fin de test (« beta30 » = -30 %), fixée côté serveur ; absente sur les anciennes versions. */
  offerCode?: string | null;
  planExpiresAt: string | null;
  createdAt: string;
}

/** Coût IA du mois (journal ai_usage), calculé par admin-dashboard. */
export interface AdminAiCosts {
  totalCostUsd: number;
  calls: number;
  questions: number;
  reviews: number;
  users: number;
  avgCostPerUserUsd: number;
  byPlan: { plan: string; users: number; calls: number; costUsd: number; avgCostPerUserUsd: number }[];
  topConsumers: {
    userId: string;
    nom: string | null;
    email: string | null;
    plan: string;
    calls: number;
    tokens: number;
    costUsd: number;
  }[];
}

export interface AdminDashboardData {
  kpis: {
    totalComptes: number;
    totalRevenusMois: number;
    totalDepensesMois: number;
    totalMessagesIaMois: number;
    totalTokensIa: number;
    totalObjectifs: number;
    objectifsAtteints: number;
    activeCount: number;
    inactiveCount: number;
  };
  /** Comptes clients uniquement : les comptes admin en sont exclus. */
  users: AdminUserRow[];
  /** Identifiants des comptes admin (absent avec l'ancienne version d'admin-dashboard). */
  adminIds?: string[];
  recentSignups: AdminUserRow[];
  deviseBreakdown: { devise: string; count: number }[];
  planBreakdown: { plan: AdminPlan; count: number }[];
  goalsDetail: AdminGoalRow[];
  upgradeRequests?: AdminUpgradeRequestRow[];
  /** Absent tant que la nouvelle version d'admin-dashboard n'est pas déployée. */
  aiCosts?: AdminAiCosts;
}

export function useAdminDashboard() {
  const { user } = useAuth();
  const { data: profile } = useProfile();

  return useQuery({
    queryKey: ["admin-dashboard", user?.id],
    enabled: !!user && !!profile?.isAdmin,
    // Pas d'abonnement realtime (agrégation coûteuse côté Edge Function,
    // cf. C7.7) : on réutilise le palier LIVE pour éviter de la relancer à
    // chaque focus d'onglet, la fraîcheur à la minute près n'étant pas
    // critique pour des KPIs administrateur.
    ...LIVE_QUERY_OPTIONS,
    queryFn: async (): Promise<AdminDashboardData> => {
      const { data, error } = await supabase.functions.invoke<AdminDashboardData>("admin-dashboard");
      if (error) throw error;
      if (!data) throw new Error("Réponse vide du tableau de bord administrateur.");
      return data;
    },
  });
}

/**
 * Activation manuelle d'une formule après encaissement hors application
 * (Mobile Money). Le contrôle « est administrateur » est refait côté base
 * par admin_activate_upgrade() : ce hook n'est qu'un raccourci d'UI.
 */
export function useActivateUpgrade() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ requestId, months }: { requestId: string; months: number }): Promise<string> => {
      const { data, error } = await supabase.rpc("admin_activate_upgrade", { p_request_id: requestId, p_months: months });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-dashboard", user?.id] }),
  });
}

export function useRejectUpgrade() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (requestId: string) => {
      const { error } = await supabase.rpc("admin_reject_upgrade", { p_request_id: requestId });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-dashboard", user?.id] }),
  });
}

/**
 * Mois offert manuel (garantie ou geste commercial), crédité au prochain
 * renouvellement. Le contrôle administrateur est refait par
 * admin_grant_free_month() côté base.
 */
export function useGrantFreeMonth() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      source,
      reason,
    }: {
      userId: string;
      source: "admin" | "guarantee";
      reason: string;
    }) => {
      const { error } = await supabase.rpc("admin_grant_free_month", {
        p_user_id: userId,
        p_reason: reason,
        p_source: source,
      });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-dashboard", user?.id] }),
  });
}
