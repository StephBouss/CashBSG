import { useMemo, useState } from "react";
import { useExpenses, useOverdueExpenses } from "@/hooks/useExpenses";
import { useCategories } from "@/hooks/useCategories";
import { ExpensesTable } from "@/components/expenses/ExpensesTable";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";

export default function ExpensesPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const { data: monthExpenses = [], refetch } = useExpenses(undefined, { source: "facture" });
  // IC-004 — les impayés anciens (hors fenêtre d'historique Free) viennent
  // d'un RPC canonique séparé qui reste exact quel que soit le plan ; fusion
  // sans doublon avec le mois courant (une échéance en retard datée du mois
  // en cours apparaît dans les deux requêtes).
  const { data: overdueExpenses = [], refetch: refetchOverdue } = useOverdueExpenses();
  const { data: categories = [] } = useCategories();

  const expenses = useMemo(() => {
    const byId = new Map(monthExpenses.map((e) => [e.id, e]));
    for (const e of overdueExpenses) byId.set(e.id, e);
    return [...byId.values()].sort((a, b) => a.dateEcheance.localeCompare(b.dateEcheance));
  }, [monthExpenses, overdueExpenses]);

  const refetchAll = () => {
    refetch();
    refetchOverdue();
  };

  return (
    <div className="flex flex-col min-w-0">
      <div className="mb-6">
        <h1 className="text-2xl font-headings font-semibold text-foreground">Dépenses</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Suivi des dépenses du mois et des impayés en retard, quelle que soit leur ancienneté. Pour un
          pointage rapide d'une dépense déjà réglée, utilisez le Tracker.
        </p>
      </div>

      <ExpensesTable
        expenses={expenses}
        categories={categories}
        onChanged={refetchAll}
        onAddClick={() => setModalOpen(true)}
      />

      {modalOpen && (
        <AddTransactionModal
          onClose={() => setModalOpen(false)}
          onCreated={refetchAll}
          defaultType="depense"
        />
      )}
    </div>
  );
}
