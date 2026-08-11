import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { Goal } from "@/types/budget";
import { useAuth } from "@/hooks/useAuth";
import { LIVE_QUERY_OPTIONS } from "@/lib/queryConfig";

export function useGoals() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = ["goals", user?.id];

  const query = useQuery({
    queryKey,
    enabled: !!user,
    ...LIVE_QUERY_OPTIONS,
    queryFn: async (): Promise<Goal[]> => {
      const { data, error } = await supabase
        .from("goals")
        .select(
          "id, user_id, label, icone, couleur, montant_cible, montant_epargne, date_cible, contribution_mensuelle"
        )
        .order("created_at", { ascending: false });

      if (error) throw error;

      return data.map((row) => ({
        id: row.id,
        userId: row.user_id,
        label: row.label,
        icone: row.icone,
        couleur: row.couleur,
        montantCible: row.montant_cible,
        montantEpargne: row.montant_epargne,
        dateCible: row.date_cible,
        contributionMensuelle: row.contribution_mensuelle,
      }));
    },
  });

  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel(`goals-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "goals", filter: `user_id=eq.${user.id}` },
        () => queryClient.invalidateQueries({ queryKey: ["goals", user.id] })
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient]);

  return query;
}

export interface CreateGoalInput {
  label: string;
  icone: string;
  couleur: string;
  montantCible: number;
  dateCible?: string | null;
  contributionMensuelle?: number;
}

/**
 * Crée l'objectif à montant_epargne = 0, puis enregistre le "déjà épargné"
 * comme un solde déclaré tracé (is_opening_balance) plutôt que comme une
 * valeur d'insertion directe — montant_epargne doit toujours être dérivable
 * de goal_contributions (P0.5/IC-002). Ce solde de départ n'est rattaché à
 * aucun compte d'épargne réel tant que l'utilisateur ne le rapproche pas
 * explicitement (voir reconcileGoalOpeningBalance).
 */
export async function createGoal(userId: string, input: CreateGoalInput, soldeDepart?: number) {
  const { data, error } = await supabase
    .from("goals")
    .insert({
      user_id: userId,
      label: input.label,
      icone: input.icone,
      couleur: input.couleur,
      montant_cible: input.montantCible,
      date_cible: input.dateCible || null,
      contribution_mensuelle: input.contributionMensuelle ?? 0,
    })
    .select("id")
    .single();

  if (error) throw error;

  if (soldeDepart && soldeDepart > 0) {
    await declareGoalOpeningBalance(data.id, soldeDepart, "Solde de départ déclaré à la création");
  }
}

/** montant_epargne n'est plus modifiable ici : voir contributeToGoal(). */
export async function updateGoal(goalId: string, input: CreateGoalInput) {
  const { error } = await supabase
    .from("goals")
    .update({
      label: input.label,
      icone: input.icone,
      couleur: input.couleur,
      montant_cible: input.montantCible,
      date_cible: input.dateCible || null,
      contribution_mensuelle: input.contributionMensuelle ?? 0,
    })
    .eq("id", goalId);

  if (error) throw error;
}

/** P1.5 — suppression logique : goal_contributions référence goals en
 * cascade, un hard delete effacerait tout l'historique de contributions. */
export async function deleteGoal(goalId: string) {
  const { error } = await supabase
    .from("goals")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", goalId);
  if (error) throw error;
}

/** IC-002 — contribution réelle : exige un compte d'épargne actif de
 * l'appelant, crée son mouvement de dépôt puis la contribution liée, dans
 * la même transaction (contribute_to_goal, SECURITY DEFINER). La clé
 * d'idempotence évite qu'une résoumission réseau ne crée deux fois la même
 * contribution. */
export async function contributeToGoal(
  goalId: string,
  savingsAccountId: string,
  amount: number,
  note?: string,
  idempotencyKey?: string
) {
  const { error } = await supabase.rpc("contribute_to_goal", {
    p_goal_id: goalId,
    p_savings_account_id: savingsAccountId,
    p_amount: amount,
    p_note: note ?? null,
    p_idempotency_key: idempotencyKey ?? null,
  });

  if (error) throw error;
}

/** Retrait/correction : mouvement et contribution négatifs liés, sans
 * jamais réécrire une ligne historique existante. */
export async function withdrawFromGoal(
  goalId: string,
  savingsAccountId: string,
  amount: number,
  note?: string
) {
  const { error } = await supabase.rpc("withdraw_from_goal", {
    p_goal_id: goalId,
    p_savings_account_id: savingsAccountId,
    p_amount: amount,
    p_note: note ?? null,
  });

  if (error) throw error;
}

/** Solde déclaré non rattaché à un compte réel (ex: "déjà épargné" saisi à
 * la création). Reste marqué "à rapprocher" côté UI jusqu'à reconciliation. */
export async function declareGoalOpeningBalance(goalId: string, amount: number, note?: string) {
  const { error } = await supabase.rpc("declare_goal_opening_balance", {
    p_goal_id: goalId,
    p_amount: amount,
    p_note: note ?? null,
  });

  if (error) throw error;
}

export interface UnreconciledOpeningBalance {
  id: string;
  goalId: string;
  montant: number;
}

/** Soldes déclarés (is_opening_balance) jamais rattachés à un compte réel —
 * sert à afficher "Solde à rapprocher" tant que l'utilisateur n'a pas
 * explicitement choisi le compte d'épargne correspondant. */
export function useUnreconciledOpeningBalances() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["goal-opening-balances", user?.id],
    enabled: !!user,
    ...LIVE_QUERY_OPTIONS,
    queryFn: async (): Promise<UnreconciledOpeningBalance[]> => {
      const { data, error } = await supabase
        .from("goal_contributions")
        .select("id, goal_id, montant")
        .eq("is_opening_balance", true)
        .is("savings_movement_id", null);

      if (error) throw error;

      return data.map((row) => ({ id: row.id, goalId: row.goal_id, montant: row.montant }));
    },
  });
}

/** Rattache a posteriori un solde déclaré à un compte réel : crée le
 * mouvement manquant pour le même montant que la ligne d'origine, sans
 * jamais modifier ce montant historique. */
export async function reconcileGoalOpeningBalance(contributionId: string, savingsAccountId: string) {
  const { error } = await supabase.rpc("reconcile_goal_opening_balance", {
    p_contribution_id: contributionId,
    p_savings_account_id: savingsAccountId,
  });

  if (error) throw error;
}
