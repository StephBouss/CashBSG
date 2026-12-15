import { useState } from "react";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { RecurringBadge, RecurringList } from "@/components/recurrence/RecurringList";
import { RecurrenceManageModal } from "@/components/recurrence/RecurrenceManageModal";
import { deleteIncome, useIncomes } from "@/hooks/useIncomes";
import { useCategories } from "@/hooks/useCategories";
import { useProfile } from "@/hooks/useProfile";
import { useRecurringCatchUp, useRecurringTransactions } from "@/hooks/useRecurringTransactions";
import { formatDate, formatMontant } from "@/lib/formatters";
import { FREQUENCE_LABELS, isRecurrenceFrequence } from "@/lib/recurrence";
import type { Income } from "@/types/budget";

export default function IncomesPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [managedId, setManagedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useRecurringCatchUp();
  const { data: incomes = [], refetch } = useIncomes();
  const { data: categories = [] } = useCategories();
  const { data: profile } = useProfile();
  const { data: recurring = [], refetch: refetchRecurring } = useRecurringTransactions("revenu");
  const devise = profile?.devise ?? "FCFA";
  const recurringById = new Map(recurring.map((t) => [t.id, t]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const managed = managedId ? recurringById.get(managedId) ?? null : null;
  const total = incomes.reduce((sum, i) => sum + i.montant, 0);

  const refetchAll = () => {
    refetch();
    refetchRecurring();
  };

  const remove = async (income: Income) => {
    const recurringNote = income.recurringId
      ? "\n\nSeule cette occurrence est supprimée ; la récurrence continue (gérez-la via la pastille)."
      : "";
    if (!window.confirm(`Supprimer le revenu « ${income.nom} » ?${recurringNote}`)) return;
    setError(null);
    setDeletingId(income.id);
    try {
      await deleteIncome(income.id);
      refetchAll();
    } catch (err) {
      setError(`La suppression de « ${income.nom} » a échoué : ${(err as Error).message || "erreur inconnue"}.`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        badge={
          <Pill>
            <Icon i="trending-up" size={12} />
            {formatMontant(total, devise)} ce mois-ci
          </Pill>
        }
        title={
          <>
            Vos <PageHeader.Highlight>revenus</PageHeader.Highlight>
          </>
        }
        subtitle="Salaires, ventes, aides : tout ce qui entre. Les revenus récurrents s'ajoutent seuls chaque mois."
        action={
          <Button onClick={() => setModalOpen(true)}>
            <Icon i="plus" size={16} />
            Ajouter un revenu
          </Button>
        }
      />

      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl px-3 py-2 text-xs"
          style={{ background: "rgba(220,38,38,0.1)", color: "#B91C1C" }}
        >
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Fermer le message d'erreur">
            <Icon i="x" size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3">
        {incomes.map((income) => {
          const template = income.recurringId ? recurringById.get(income.recurringId) : undefined;
          const frequence = template?.frequence ?? income.frequence;
          const isRecurring = !!income.recurringId || !!income.frequence;
          const category = categoryById.get(income.categoryId ?? "");
          return (
            <GlassCard key={income.id} className="flex items-center gap-3 px-4 py-4 sm:px-5">
              <div
                className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full"
                style={{ background: "color-mix(in srgb, var(--color-primary) 14%, transparent)" }}
              >
                <Icon i="trending-up" size={18} style={{ color: "var(--color-primary)" }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                  <span className="truncate">{income.nom}</span>
                  {isRecurring && (
                    <RecurringBadge
                      label={isRecurrenceFrequence(frequence) ? FREQUENCE_LABELS[frequence] : "Récurrent"}
                      onClick={template ? () => setManagedId(template.id) : undefined}
                    />
                  )}
                </div>
                <div className="text-xs text-muted-foreground">
                  {category?.nom ? `${category.nom} · ` : ""}
                  {formatDate(income.date)}
                </div>
              </div>
              <div className="whitespace-nowrap font-semibold tabular-nums" style={{ color: "var(--color-primary)" }}>
                +{formatMontant(income.montant, devise)}
              </div>
              <button
                type="button"
                onClick={() => remove(income)}
                disabled={deletingId === income.id}
                aria-label={`Supprimer ${income.nom}`}
                title="Supprimer"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg disabled:opacity-50"
                style={{ background: "rgba(220,38,38,0.1)", color: "#B91C1C" }}
              >
                <Icon i="trash-2" size={14} />
              </button>
            </GlassCard>
          );
        })}
        {incomes.length === 0 && (
          <GlassCard className="py-10 text-center">
            <Icon i="trending-up" size={28} className="mx-auto mb-2 opacity-40" />
            <p className="text-sm text-muted-foreground">Aucun revenu ce mois-ci.</p>
            <Button className="mt-4" size="sm" onClick={() => setModalOpen(true)}>
              <Icon i="plus" size={14} />
              Ajouter mon premier revenu
            </Button>
          </GlassCard>
        )}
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
