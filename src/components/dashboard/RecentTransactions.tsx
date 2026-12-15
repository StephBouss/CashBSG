import { Icon } from "@/components/ui/Icon";
import { categoryColor, categoryIcon } from "@/lib/categoryStyle";
import { tint } from "@/lib/dashboardInsights";
import { formatMontant } from "@/lib/formatters";
import type { Category, Expense, Income } from "@/types/budget";
import { DashboardCard } from "./DashboardCard";

interface RecentTransactionsProps {
  incomes: Income[];
  expenses: Expense[];
  categories: Category[];
  devise: string;
  order?: number;
}

interface TxRow {
  id: string;
  nom: string;
  categoryNom: string;
  amount: number;
  date: string;
  couleur: string;
  icone: string;
}

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

export function RecentTransactions({ incomes, expenses, categories, devise, order = 4 }: RecentTransactionsProps) {
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const rows: TxRow[] = [
    ...incomes.map((income) => {
      const category = categoryById.get(income.categoryId ?? "");
      const nom = category?.nom ?? "Revenus";
      return {
        id: `income-${income.id}`,
        nom: income.nom,
        categoryNom: nom,
        amount: income.montant,
        date: income.date,
        couleur: categoryColor(nom, category?.couleur),
        icone: categoryIcon(nom, category?.icone),
      };
    }),
    ...expenses.map((expense) => {
      const category = categoryById.get(expense.categoryId ?? "");
      const nom = category?.nom ?? "Autres";
      return {
        id: `expense-${expense.id}`,
        nom: expense.nom,
        categoryNom: nom,
        amount: -expense.montant,
        date: expense.dateEcheance,
        couleur: categoryColor(nom, category?.couleur),
        icone: categoryIcon(nom, category?.icone),
      };
    }),
  ]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 5);

  return (
    <DashboardCard
      title="Dernières opérations"
      action={rows.length > 0 ? { label: "Tout voir", to: "/app/depenses" } : undefined}
      order={order}
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucune opération ce mois-ci.</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {rows.map((tx) => (
            <li
              key={tx.id}
              className="flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-black/[0.025]"
            >
              <span
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
                style={{ background: tint(tx.couleur, 14), color: tx.couleur }}
              >
                <Icon i={tx.icone} size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium leading-tight text-foreground">{tx.nom}</p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {tx.categoryNom} · {dateFormatter.format(new Date(tx.date))}
                </p>
              </div>
              <p
                className="flex-shrink-0 text-sm font-semibold tabular-nums"
                style={{ color: tx.amount < 0 ? "var(--color-foreground)" : "var(--color-primary)" }}
              >
                {tx.amount < 0 ? "−" : "+"} {formatMontant(Math.abs(tx.amount), devise)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
