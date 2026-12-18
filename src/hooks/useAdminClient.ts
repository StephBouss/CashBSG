import { FunctionsHttpError } from "@supabase/supabase-js";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { AdminPlan } from "@/hooks/useAdminDashboard";

/**
 * Fiche client de l'espace administrateur. Toutes les fonctions côté base
 * revérifient que l'appelant est administrateur : ces hooks ne sont que
 * des raccourcis d'interface.
 */

export interface AdminClientProfile {
  id: string;
  nom: string | null;
  prenom: string | null;
  nom_famille: string | null;
  terms_accepted_at: string | null;
  email: string | null;
  pays: string | null;
  devise: string;
  whatsapp: string | null;
  plan: AdminPlan;
  plan_expires_at: string | null;
  is_admin: boolean;
  founder_price_locked: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
}

export interface AdminClientData {
  profile: AdminClientProfile;
  activity: {
    incomes: number;
    expenses: number;
    goals: number;
    ai_questions: number;
    last_income_at: string | null;
    last_expense_at: string | null;
  };
  payments: {
    id: string;
    plan: AdminPlan;
    billing_period: "monthly" | "yearly";
    months: number;
    amount_xaf: number;
    offer_code: string | null;
    status: string;
    created_at: string;
    paid_at: string | null;
    plan_expires_at: string | null;
  }[];
  upgrade_requests: {
    id: string;
    requested_plan: AdminPlan;
    billing_period: "monthly" | "yearly";
    status: string;
    created_at: string;
    processed_at: string | null;
  }[];
  free_months: { id: string; source: string; reason: string | null; created_at: string; applied_at: string | null }[];
  referral: { referred_by: string | null; referrals: number };
  notes: { id: string; note: string; created_at: string; admin: string | null }[];
  audit: { action: string; created_at: string; admin: string | null }[];
}

export interface AdminClientUpdate {
  prenom: string;
  nomFamille: string;
  pays: string;
  devise: string;
  whatsapp: string;
  plan: AdminPlan;
  planExpiresAt: string | null;
}

const clientKey = (userId: string | null) => ["admin-client", userId] as const;

export function useAdminClient(userId: string | null) {
  return useQuery({
    queryKey: clientKey(userId),
    enabled: !!userId,
    queryFn: async (): Promise<AdminClientData> => {
      const { data, error } = await supabase.rpc("admin_get_client", { p_user_id: userId });
      if (error) throw error;
      if (!data) throw new Error("Fiche client vide.");
      return data as AdminClientData;
    },
  });
}

/** Rafraîchit la fiche et le tableau de bord (liste des comptes, KPI). */
function useRefreshClient(userId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: clientKey(userId) }),
      queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] }),
    ]);
}

export function useUpdateAdminClient(userId: string) {
  const refresh = useRefreshClient(userId);
  return useMutation({
    mutationFn: async (input: AdminClientUpdate) => {
      const { error } = await supabase.rpc("admin_update_client", {
        p_user_id: userId,
        p_prenom: input.prenom,
        p_nom_famille: input.nomFamille,
        p_pays: input.pays,
        p_devise: input.devise,
        p_whatsapp: input.whatsapp,
        p_plan: input.plan,
        p_plan_expires_at: input.planExpiresAt,
      });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

export function useAddClientNote(userId: string) {
  const refresh = useRefreshClient(userId);
  return useMutation({
    mutationFn: async (note: string) => {
      const { error } = await supabase.rpc("admin_add_client_note", { p_user_id: userId, p_note: note });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

export function useDeleteClientNote(userId: string) {
  const refresh = useRefreshClient(userId);
  return useMutation({
    mutationFn: async (noteId: string) => {
      const { error } = await supabase.rpc("admin_delete_client_note", { p_note_id: noteId });
      if (error) throw error;
    },
    onSuccess: refresh,
  });
}

/** Suppression définitive (fonction serveur admin-delete-user, email du client en confirmation). */
export function useAdminDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, confirmEmail }: { userId: string; confirmEmail: string }) => {
      const { error } = await supabase.functions.invoke("admin-delete-user", { body: { userId, confirmEmail } });
      if (error) {
        if (error instanceof FunctionsHttpError) {
          const body = await error.context.json().catch(() => null);
          throw new Error(body?.error ?? error.message);
        }
        throw error;
      }
    },
    onSuccess: (_data, { userId }) => {
      queryClient.removeQueries({ queryKey: clientKey(userId) });
      return queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
    },
  });
}
