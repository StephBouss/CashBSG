import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { monthRange } from "@/lib/month";
import type { Expense } from "@/types/budget";
import { useAuth } from "@/hooks/useAuth";
import { LIVE_QUERY_OPTIONS } from "@/lib/queryConfig";
import { softDelete } from "@/lib/softDelete";
import { todayLocal } from "@/lib/timezones";

export interface UseExpensesOptions {
  /** Désactivez pour les appels secondaires (ex: mois de comparaison) afin
   * d'éviter deux abonnements realtime simultanés sur le même canal. */
  realtime?: boolean;
  /**
   * P0.1 — `source` est une provenance de saisie (facture planifiée vs
   * pointage Tracker), pas un critère d'inclusion dans les totaux : par
   * défaut, on renvoie TOUTES les dépenses du mois, quelle que soit leur
   * provenance (nécessaire pour que Dashboard/Rapports/IA partent de la
   * même vérité financière). Seule la page Dépenses (échéances planifiées)
   * a une raison fonctionnelle de restreindre explicitement à `"facture"`.
   */
  source?: "facture" | "tracker";
}

/**
 * IC-004 — le backlog d'impayés (au-delà du mois courant, quel que soit le
 * plan) vient désormais exclusivement de useOverdueExpenses() ci-dessous
 * (RPC canonique, non borné par la fenêtre d'historique Free) : cette
 * requête reste un simple filtre "mois courant".
 */
export function useExpenses(month: Date = new Date(), options: UseExpensesOptions = {}) {
  const { realtime = true, source } = options;
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { start, end } = monthRange(month);
  const queryKey = ["expenses", user?.id, start, source ?? "all"];

  const query = useQuery({
    queryKey,
    enabled: !!user,
    ...LIVE_QUERY_OPTIONS,
    queryFn: async (): Promise<Expense[]> => {
      let request = supabase
        .from("expenses")
        // "*" plutôt qu'une liste : inclut recurring_id une fois la migration
        // 20261215191141 appliquée, sans casser la requête avant.
        .select("*")
        .gte("date_echeance", start)
        .lte("date_echeance", end);

      if (source) {
        request = request.eq("source", source);
      }

      const { data, error } = await request.order("date_echeance");

      if (error) throw error;

      return data.map((row) => ({
        id: row.id,
        userId: row.user_id,
        categoryId: row.category_id,
        nom: row.nom,
        montant: row.montant,
        dateEcheance: row.date_echeance,
        priorite: row.priorite,
        statut: row.statut,
        datePaiement: row.date_paiement,
        recurringId: row.recurring_id ?? null,
      }));
    },
  });

  useEffect(() => {
    if (!user || !realtime) return;

    const channel = supabase
      .channel(`expenses-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `user_id=eq.${user.id}` },
        () => queryClient.invalidateQueries({ queryKey: ["expenses", user.id] })
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, queryClient, realtime]);

  return query;
}

/**
 * IC-004 — impayés toujours visibles, quel que soit le plan : RPC canonique
 * (list_overdue_expenses, SECURITY DEFINER) qui n'applique pas la fenêtre
 * d'historique par plan (RLS `expenses_history_by_plan`) — un impayé Free
 * vieux de plusieurs mois ne doit jamais disparaître silencieusement de la
 * liste des retards.
 */
interface OverdueExpenseRow {
  id: string;
  category_id: string | null;
  nom: string;
  montant: number;
  date_echeance: string;
  priorite: string | null;
  statut: Expense["statut"];
  date_paiement: string | null;
}

export function useOverdueExpenses(limit = 100) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ["overdue-expenses", user?.id, limit],
    enabled: !!user,
    ...LIVE_QUERY_OPTIONS,
    queryFn: async (): Promise<Expense[]> => {
      const { data, error } = await supabase.rpc("list_overdue_expenses", { p_limit: limit, p_offset: 0 });

      if (error) throw error;

      return (data as OverdueExpenseRow[]).map((row) => ({
        id: row.id,
        userId: user!.id,
        categoryId: row.category_id,
        nom: row.nom,
        montant: row.montant,
        dateEcheance: row.date_echeance,
        priorite: row.priorite,
        statut: row.statut,
        datePaiement: row.date_paiement,
      }));
    },
  });
}

/** IC-001 — passage par RPC atomique : seul chemin autorisé pour faire
 * transiter `statut`/`date_paiement` sur une ligne existante (trigger de
 * garde protect_expense_payment_fields), propriétaire vérifié côté serveur. */
export async function markExpensePaid(expenseId: string, paidAt?: string) {
  const { error } = await supabase.rpc("mark_expense_paid", {
    p_expense_id: expenseId,
    p_paid_at: paidAt ?? todayLocal(),
  });

  if (error) throw error;
}

export async function markExpenseUnpaid(expenseId: string) {
  const { error } = await supabase.rpc("mark_expense_unpaid", { p_expense_id: expenseId });

  if (error) throw error;
}

export interface CreateExpenseInput {
  nom: string;
  montant: number;
  categoryId?: string | null;
  dateEcheance: string;
  priorite?: string | null;
}

export async function createExpense(userId: string, input: CreateExpenseInput) {
  const { error } = await supabase.from("expenses").insert({
    user_id: userId,
    nom: input.nom,
    montant: input.montant,
    category_id: input.categoryId || null,
    date_echeance: input.dateEcheance,
    priorite: input.priorite || null,
  });

  if (error) throw error;
}

export async function deleteExpense(expenseId: string) {
  await softDelete("expenses", expenseId);
}

export interface UpdateExpenseInput {
  nom: string;
  montant: number;
  dateEcheance: string;
}

export async function updateExpense(expenseId: string, input: UpdateExpenseInput) {
  const { error } = await supabase
    .from("expenses")
    .update({ nom: input.nom, montant: input.montant, date_echeance: input.dateEcheance })
    .eq("id", expenseId);

  if (error) throw error;
}
