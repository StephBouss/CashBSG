import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { isRecurrenceFrequence, type RecurrenceFrequence } from "@/lib/recurrence";
import type { CategoryType } from "@/types/budget";

/**
 * Modèles d'opérations récurrentes (table recurring_transactions, migration
 * 20261215191141). Les occurrences sont des lignes normales de
 * incomes/expenses qui portent `recurring_id` ; elles sont générées côté
 * serveur (pg_cron quotidien + rattrapage à l'ouverture des pages).
 */
export interface RecurringTransaction {
  id: string;
  type: CategoryType;
  nom: string;
  montant: number;
  categoryId: string | null;
  priorite: string | null;
  frequence: RecurrenceFrequence;
  dateDebut: string;
  dateFin: string | null;
  actif: boolean;
  genereJusquAu: string | null;
}

interface RecurringRow {
  id: string;
  type: CategoryType;
  nom: string;
  montant: number | string;
  category_id: string | null;
  priorite: string | null;
  frequence: string;
  date_debut: string;
  date_fin: string | null;
  actif: boolean;
  genere_jusqu_au: string | null;
}

function mapRow(row: RecurringRow): RecurringTransaction {
  return {
    id: row.id,
    type: row.type,
    nom: row.nom,
    montant: Number(row.montant),
    categoryId: row.category_id,
    priorite: row.priorite,
    frequence: isRecurrenceFrequence(row.frequence) ? row.frequence : "mensuel",
    dateDebut: row.date_debut,
    dateFin: row.date_fin,
    actif: row.actif,
    genereJusquAu: row.genere_jusqu_au,
  };
}

/** Table/fonction absente (migration pas encore appliquée sur cette base). */
function isMissingSchemaError(error: { code?: string } | null): boolean {
  return !!error && ["PGRST202", "PGRST205", "42P01", "42883"].includes(error.code ?? "");
}

export const RECURRING_QUERY_KEY = "recurring-transactions";

export function useRecurringTransactions(type?: CategoryType) {
  const { user } = useAuth();

  return useQuery({
    queryKey: [RECURRING_QUERY_KEY, user?.id],
    enabled: !!user,
    queryFn: async (): Promise<RecurringTransaction[]> => {
      const { data, error } = await supabase
        .from("recurring_transactions")
        .select("id, type, nom, montant, category_id, priorite, frequence, date_debut, date_fin, actif, genere_jusqu_au")
        .order("created_at", { ascending: false });

      if (isMissingSchemaError(error)) return [];
      if (error) throw error;
      return (data as RecurringRow[]).map(mapRow);
    },
    select: type ? (rows: RecurringTransaction[]) => rows.filter((r) => r.type === type) : undefined,
  });
}

const caughtUpUsers = new Set<string>();

/**
 * Rattrapage des occurrences dues (une fois par session) : complète le job
 * pg_cron quotidien, par exemple le 1er du mois avant son passage. Sans
 * effet si tout est déjà généré (génération idempotente côté serveur).
 */
export function useRecurringCatchUp() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user || caughtUpUsers.has(user.id)) return;
    caughtUpUsers.add(user.id);

    supabase.rpc("generate_my_recurring_occurrences").then(({ data, error }) => {
      if (error) {
        if (!isMissingSchemaError(error)) caughtUpUsers.delete(user.id);
        return;
      }
      if (typeof data === "number" && data > 0) {
        queryClient.invalidateQueries();
      }
    });
  }, [user, queryClient]);
}

export interface CreateRecurringInput {
  type: CategoryType;
  nom: string;
  montant: number;
  categoryId?: string | null;
  priorite?: string | null;
  frequence: RecurrenceFrequence;
  dateDebut: string;
  dateFin: string | null;
}

export async function createRecurringTransaction(input: CreateRecurringInput) {
  const { error } = await supabase.rpc("create_recurring_transaction", {
    p_type: input.type,
    p_nom: input.nom,
    p_montant: input.montant,
    p_category_id: input.categoryId || null,
    p_frequence: input.frequence,
    p_date_debut: input.dateDebut,
    p_date_fin: input.dateFin,
    p_priorite: input.priorite || null,
  });

  if (isMissingSchemaError(error)) {
    throw new Error("Les opérations récurrentes ne sont pas encore disponibles sur ce serveur.");
  }
  if (error) throw error;
}

export interface UpdateRecurringInput {
  nom: string;
  montant: number;
  categoryId: string | null;
  dateFin: string | null;
}

/**
 * Modifie le modèle : seules les occurrences FUTURES en héritent. Avec
 * `applyToPending` (dépenses), les échéances déjà créées, non payées et pas
 * encore échues sont alignées, et celles qui dépassent la nouvelle date de
 * fin sont retirées — le tout côté serveur, de façon atomique.
 */
export async function updateRecurringTransaction(id: string, input: UpdateRecurringInput, applyToPending = false) {
  const { error } = await supabase.rpc("update_recurring_transaction", {
    p_id: id,
    p_nom: input.nom,
    p_montant: input.montant,
    p_category_id: input.categoryId,
    p_date_fin: input.dateFin,
    p_apply_to_pending: applyToPending,
  });
  if (error) throw error;
}

/** Arrête la série ; `removePending` retire aussi les échéances non payées à venir. */
export async function stopRecurringTransaction(id: string, removePending = false) {
  const { error } = await supabase.rpc("stop_recurring_transaction", {
    p_id: id,
    p_remove_pending: removePending,
  });
  if (error) throw error;
}
