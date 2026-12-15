import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { RecurringBadge, RecurringList } from "@/components/recurrence/RecurringList";
import { RecurrenceManageModal } from "@/components/recurrence/RecurrenceManageModal";
import { useIncomes } from "@/hooks/useIncomes";
import { useCategories } from "@/hooks/useCategories";
import { useProfile } from "@/hooks/useProfile";
import { useRecurringCatchUp, useRecurringTransactions } from "@/hooks/useRecurringTransactions";
import { formatDate, formatMontant } from "@/lib/formatters";
import { FREQUENCE_LABELS, isRecurrenceFrequence } from "@/lib/recurrence";

export default function IncomesPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [managedId, setManagedId] = useState<string | null>(null);
  useRecurringCatchUp();
  const { data: incomes = [], refetch } = useIncomes();
  const { data: categories = [] } = useCategories();
  const { data: profile } = useProfile();
  const { data: recurring = [], refetch: refetchRecurring } = useRecurringTransactions("revenu");
  const devise = profile?.devise ?? "FCFA";
  const recurringById = new Map(recurring.map((t) => [t.id, t]));
  const managed = managedId ? recurringById.get(managedId) ?? null : null;

  const refetchAll = () => {
    refetch();
    refetchRecurring();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-headings font-semibold text-foreground">Revenus</h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
          style={{
            background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
            boxShadow: "0 4px 16px rgba(16,185,129,0.25)",
          }}
        >
          <Icon i="plus" size={14} className="text-white" />
          Ajouter un revenu
        </button>
      </div>

      <div className="flex flex-col gap-3">
        {incomes.map((income) => {
          const template = income.recurringId ? recurringById.get(income.recurringId) : undefined;
          const frequence = template?.frequence ?? income.frequence;
          const isRecurring = !!income.recurringId || !!income.frequence;
          return (
            <GlassCard key={income.id} className="flex items-center justify-between gap-4 py-4">
              <div className="min-w-0">
                <div className="font-medium text-foreground flex items-center gap-2 flex-wrap">
                  {income.nom}
                  {isRecurring && (
                    <RecurringBadge
                      label={isRecurrenceFrequence(frequence) ? FREQUENCE_LABELS[frequence] : "Récurrent"}
                      onClick={template ? () => setManagedId(template.id) : undefined}
                    />
                  )}
                </div>
                <div className="text-sm text-muted-foreground">{formatDate(income.date)}</div>
              </div>
              <div className="font-semibold text-primary whitespace-nowrap">{formatMontant(income.montant, devise)}</div>
            </GlassCard>
          );
        })}
        {incomes.length === 0 && <p className="text-muted-foreground">Aucun revenu ce mois-ci.</p>}
      </div>

      <RecurringList templates={recurring} devise={devise} onManage={(t) => setManagedId(t.id)} />

      {modalOpen && (
        <AddTransactionModal onClose={() => setModalOpen(false)} onCreated={refetchAll} defaultType="revenu" />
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
