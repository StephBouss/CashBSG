import { useQuery } from "@tanstack/react-query";
import { formatISO, startOfMonth, subMonths } from "date-fns";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { useCategories } from "@/hooks/useCategories";
import { categoryTotalsFromAggregate } from "@/lib/expensesByCategory";
import { monthRange } from "@/lib/month";
import { VOLATILE_QUERY_OPTIONS } from "@/lib/queryConfig";

interface CategorySummaryRow {
  category_id: string | null;
  montant: number;
}

/**
 * Totaux de dépenses par catégorie sur les `months` derniers mois — IC-003 :
 * RPC canonique expense_category_summary (basis 'cash' = trésorerie réelle,
 * cohérent avec financial_summary), plus de ré-agrégation client d'une
 * liste brute de dépenses.
 */
export function useCategoryTotalsRange(months = 1, limit?: number) {
  const { user } = useAuth();
  const { data: categories = [] } = useCategories();

  const rangeStart = formatISO(startOfMonth(subMonths(new Date(), months - 1)), {
    representation: "date",
  });
  const rangeEnd = monthRange().end;

  const query = useQuery({
    queryKey: ["category-totals-range", user?.id, rangeStart, rangeEnd],
    enabled: !!user,
    ...VOLATILE_QUERY_OPTIONS,
    queryFn: async (): Promise<CategorySummaryRow[]> => {
      const { data, error } = await supabase.rpc("expense_category_summary", {
        p_start: rangeStart,
        p_end: rangeEnd,
        p_basis: "cash",
      });

      if (error) throw error;

      return data as CategorySummaryRow[];
    },
  });

  const totals = categoryTotalsFromAggregate(
    (query.data ?? []).map((row) => ({ categoryId: row.category_id, montant: Number(row.montant) })),
    categories,
    limit
  );

  return { ...query, totals };
}
