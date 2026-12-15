import { useMemo, useState } from "react";
import { useExpenses, useOverdueExpenses } from "@/hooks/useExpenses";
import { useCategories } from "@/hooks/useCategories";
import { useProfile } from "@/hooks/useProfile";
import { useRecurringCatchUp, useRecurringTransactions } from "@/hooks/useRecurringTransactions";
import { ExpensesTable } from "@/components/expenses/ExpensesTable";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { RecurringList } from "@/components/recurrence/RecurringList";
import { RecurrenceManageModal } from "@/components/recurrence/RecurrenceManageModal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Link } from "react-router-dom";

export default function ExpensesPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [managedId, setManagedId] = useState<string | null>(null);
  useRecurringCatchUp();
  const { data: monthExpenses = [], refetch } = useExpenses(undefined, { source: "facture" });
  // IC-004 — les impayés anciens (hors fenêtre d'historique Free) viennent
  // d'un RPC canonique séparé qui reste exact quel que soit le plan ; fusion
  // sans doublon avec le mois courant (une échéance en retard datée du mois
  // en cours apparaît dans les deux requêtes).
  const { data: overdueExpenses = [], refetch: refetchOverdue } = useOverdueExpenses();
  const { data: categories = [] } = useCategories();
  const { data: profile } = useProfile();
  const { data: recurring = [], refetch: refetchRecurring } = useRecurringTransactions("depense");

  const expenses = useMemo(() => {
    const byId = new Map(monthExpenses.map((e) => [e.id, e]));
    for (const e of overdueExpenses) {
      // Le RPC des impayés ne renvoie pas recurring_id : on garde celui du mois.
      byId.set(e.id, { ...e, recurringId: byId.get(e.id)?.recurringId ?? e.recurringId ?? null });
    }
    return [...byId.values()].sort((a, b) => a.dateEcheance.localeCompare(b.dateEcheance));
  }, [monthExpenses, overdueExpenses]);

  const managed = recurring.find((t) => t.id === managedId) ?? null;

  const refetchAll = () => {
    refetch();
    refetchOverdue();
    refetchRecurring();
  };

  return (
    <div className="flex flex-col min-w-0">
      <PageHeader
        title={
          <>
            Vos <PageHeader.Highlight>dépenses</PageHeader.Highlight> du mois
          </>
        }
        subtitle={
          <>
            Factures et charges du mois, plus les impayés en retard. Une dépense déjà réglée ?{" "}
            <Link to="/app/tracker" className="font-semibold underline" style={{ color: "var(--attention-text)" }}>
              Notez-la dans le Tracker
            </Link>
            .
          </>
        }
        action={
          <Button onClick={() => setModalOpen(true)}>
            <Icon i="plus" size={16} />
            Ajouter une dépense
          </Button>
        }
      />

      <ExpensesTable
        expenses={expenses}
        categories={categories}
        onChanged={refetchAll}
        onManageRecurrence={setManagedId}
      />

      <div className="mt-6">
        <RecurringList
          templates={recurring}
          devise={profile?.devise ?? "FCFA"}
          onManage={(t) => setManagedId(t.id)}
        />
      </div>

      {modalOpen && (
        <AddTransactionModal
          onClose={() => setModalOpen(false)}
          onCreated={refetchAll}
          defaultType="depense"
        />
      )}

      {managed && (
        <RecurrenceManageModal
          template={managed}
          categories={categories}
          onClose={() => setManagedId(null)}
          onChanged={refetchAll}
        />
      )}
    </div>
  );
}
