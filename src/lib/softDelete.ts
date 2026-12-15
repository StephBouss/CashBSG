import { supabase } from "@/lib/supabase";

export type SoftDeletableTable = "expenses" | "incomes" | "goals" | "savings_accounts";

/**
 * Suppression logique (deleted_at) via la RPC soft_delete : un UPDATE direct
 * est refusé par RLS, car la nouvelle ligne ne passe plus la policy SELECT
 * (`deleted_at is null`). Cf. migration 20261215185839_soft_delete_rpc.sql.
 */
export async function softDelete(table: SoftDeletableTable, id: string): Promise<void> {
  const { error } = await supabase.rpc("soft_delete", { p_table: table, p_id: id });
  if (error) throw error;
}
