import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { GlassCard } from "@/components/ui/GlassCard";
import { RecurringBadge } from "@/components/recurrence/RecurringList";
import { formatMontant } from "@/lib/formatters";
import { surfaceStyle } from "@/lib/ui/surfaces";
import { markExpensePaid, deleteExpense, updateExpense } from "@/hooks/useExpenses";
import { useProfile } from "@/hooks/useProfile";
import { effectiveExpenseStatus } from "@/lib/expenseStatus";
import type { Category, Expense } from "@/types/budget";

interface ExpensesTableProps {
  expenses: Expense[];
  categories: Category[];
  onChanged: () => void;
  /** Ouvre la gestion de la récurrence d'une occurrence (pastille « Mensuel »). */
  onManageRecurrence?: (recurringId: string) => void;
}

type Status = ReturnType<typeof effectiveExpenseStatus>;

const STATUS: Record<string, { label: string; color: string }> = {
  paye: { label: "Payé", color: "var(--color-primary)" },
  a_venir: { label: "À venir", color: "var(--attention-text)" },
  en_retard: { label: "En retard", color: "#B91C1C" },
};

const PRIORITY: Record<string, { label: string; color: string }> = {
  high: { label: "Haute", color: "#B91C1C" },
  medium: { label: "Moyenne", color: "var(--attention-text)" },
  low: { label: "Basse", color: "var(--color-secondary)" },
};

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });

// Colonnes à largeur fixe (ordinateur) : flexShrink 0 partout pour empêcher le
// tassement du montant et de l'échéance ; le défilement horizontal prend le relais.
const CATEGORIE_W = 130;
const MONTANT_W = 140;
const ECHEANCE_W = 110;
const PRIORITE_W = 90;
const STATUT_W = 96;
const ACTIONS_W = 76;
const NOM_W = 200;
const ROW_GAP = 8;
const MIN_TABLE_WIDTH = 32 + NOM_W + CATEGORIE_W + MONTANT_W + ECHEANCE_W + PRIORITE_W + STATUT_W + ACTIONS_W + 7 * ROW_GAP;
const fixedCol = (width: number) => ({ width: `${width}px`, flexShrink: 0 });
const nomCol = { flex: `1 1 ${NOM_W}px`, minWidth: `${NOM_W}px` };

const inputClass =
  "rounded-lg border px-2 py-1.5 text-sm text-foreground bg-[rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)] border-[rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.12)]";

function StatusBadge({ status }: { status: Status }) {
  const s = STATUS[status];
  return (
    <span
      className="inline-flex items-center justify-center rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ background: `color-mix(in srgb, ${s.color} 14%, transparent)`, color: s.color }}
    >
      {s.label}
    </span>
  );
}

function PriorityBadge({ priorite }: { priorite: string | null }) {
  const p = priorite ? PRIORITY[priorite] : undefined;
  if (!p) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span
      className="inline-flex items-center justify-center rounded-full px-2.5 py-1 text-xs font-medium"
      style={{ background: `color-mix(in srgb, ${p.color} 12%, transparent)`, color: p.color }}
    >
      {p.label}
    </span>
  );
}

export function ExpensesTable({ expenses, categories, onChanged, onManageRecurrence }: ExpensesTableProps) {
  const { data: profile } = useProfile();
  const devise = profile?.devise ?? "FCFA";
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({ nom: "", montant: "", dateEcheance: "" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // P0.6 — statut effectif (échéance dépassée = en retard, même si la
  // colonne stockée n'a pas encore été matérialisée côté serveur).
  const total = (s: Status) =>
    expenses.filter((e) => effectiveExpenseStatus(e) === s).reduce((sum, e) => sum + e.montant, 0);
  const totalPaye = total("paye");
  const totalAVenir = total("a_venir");
  const totalEnRetard = total("en_retard");

  const run = async (id: string, action: () => Promise<unknown>, failure: string) => {
    setError(null);
    setBusyId(id);
    try {
      await action();
      onChanged();
      return true;
    } catch (err) {
      setError(`${failure} : ${(err as Error).message || "erreur inconnue"}.`);
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const startEdit = (expense: Expense) => {
    setEditingId(expense.id);
    setEditValues({ nom: expense.nom, montant: String(expense.montant), dateEcheance: expense.dateEcheance });
  };

  const saveEdit = async (expense: Expense) => {
    const montant = Number(editValues.montant);
    if (!editValues.nom.trim() || !Number.isFinite(montant) || montant <= 0 || !editValues.dateEcheance) {
      setError("Renseignez un nom, un montant positif et une échéance.");
      return;
    }
    const ok = await run(
      expense.id,
      () => updateExpense(expense.id, { nom: editValues.nom.trim(), montant, dateEcheance: editValues.dateEcheance }),
      `La modification de « ${expense.nom} » a échoué`
    );
    if (ok) setEditingId(null);
  };

  const markPaid = (expense: Expense) =>
    run(expense.id, () => markExpensePaid(expense.id), `Le pointage de « ${expense.nom} » a échoué`);

  const remove = (expense: Expense) => {
    if (!window.confirm(`Supprimer la dépense « ${expense.nom} » ?`)) return;
    run(expense.id, () => deleteExpense(expense.id), `La suppression de « ${expense.nom} » a échoué`);
  };

  const PayCheckbox = ({ expense, checked }: { expense: Expense; checked: boolean }) => (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={checked ? `${expense.nom} : payée` : `Marquer ${expense.nom} comme payée`}
      disabled={checked || busyId === expense.id}
      onClick={() => markPaid(expense)}
      className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-default"
      style={{
        background: checked ? "var(--color-primary)" : "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)",
        border: checked ? "1px solid var(--color-primary)" : "1.5px solid rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.25)",
      }}
    >
      {checked && <Icon i="check" size={13} className="text-white" />}
    </button>
  );

  const RowActions = ({ expense }: { expense: Expense }) => (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => startEdit(expense)}
        aria-label={`Modifier ${expense.nom}`}
        title="Modifier"
        className="flex h-8 w-8 items-center justify-center rounded-lg"
        style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.06)", color: "var(--color-ink)" }}
      >
        <Icon i="edit-2" size={14} />
      </button>
      <button
        type="button"
        onClick={() => remove(expense)}
        disabled={busyId === expense.id}
        aria-label={`Supprimer ${expense.nom}`}
        title="Supprimer"
        className="flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-50"
        style={{ background: "rgba(220,38,38,0.1)", color: "#B91C1C" }}
      >
        <Icon i="trash-2" size={14} />
      </button>
    </div>
  );

  const EditActions = ({ expense }: { expense: Expense }) => (
    <div className="flex items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => saveEdit(expense)}
        disabled={busyId === expense.id}
        aria-label="Enregistrer la modification"
        className="flex h-8 w-8 items-center justify-center rounded-lg disabled:opacity-50"
        style={{ background: "color-mix(in srgb, var(--color-primary) 16%, transparent)", color: "var(--color-primary)" }}
      >
        <Icon i="check" size={14} />
      </button>
      <button
        type="button"
        onClick={() => setEditingId(null)}
        aria-label="Annuler la modification"
        className="flex h-8 w-8 items-center justify-center rounded-lg"
        style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.06)" }}
      >
        <Icon i="x" size={14} />
      </button>
    </div>
  );

  const Name = ({ expense, checked }: { expense: Expense; checked: boolean }) => (
    <div className="flex min-w-0 items-center gap-2">
      <span className="truncate font-medium text-foreground" style={{ textDecoration: checked ? "line-through" : "none" }}>
        {expense.nom}
      </span>
      {expense.recurringId && (
        <RecurringBadge
          label="Mensuel"
          onClick={onManageRecurrence ? () => onManageRecurrence(expense.recurringId!) : undefined}
        />
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      {/* Totaux : ce qui est en retard saute aux yeux. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <GlassCard tone="success" className="p-4">
          <p className="text-xs font-medium text-muted-foreground">Total payé</p>
          <p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: "var(--color-primary)" }}>
            {formatMontant(totalPaye, devise)}
          </p>
        </GlassCard>
        <GlassCard tone="warning" className="p-4">
          <p className="text-xs font-medium text-muted-foreground">À venir</p>
          <p className="mt-1 text-xl font-semibold tabular-nums" style={{ color: "var(--attention-text)" }}>
            {formatMontant(totalAVenir, devise)}
          </p>
        </GlassCard>
        {totalEnRetard > 0 ? (
          <GlassCard solid="danger" shine className="p-4" role="status">
            <p className="flex items-center gap-1.5 text-xs font-semibold">
              <Icon i="alert-triangle" size={13} />
              En retard : à régler
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{formatMontant(totalEnRetard, devise)}</p>
          </GlassCard>
        ) : (
          <GlassCard className="p-4">
            <p className="text-xs font-medium text-muted-foreground">En retard</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{formatMontant(0, devise)}</p>
          </GlassCard>
        )}
      </div>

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

      {expenses.length === 0 ? (
        <GlassCard className="py-10 text-center">
          <Icon i="credit-card" size={28} className="mx-auto mb-2 opacity-40" />
          <p className="text-sm text-muted-foreground">Aucune dépense ce mois-ci.</p>
        </GlassCard>
      ) : (
        <>
          {/* Mobile : une carte par dépense. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {expenses.map((expense) => {
              const status = effectiveExpenseStatus(expense);
              const checked = status === "paye";
              const category = categoryById.get(expense.categoryId ?? "");
              const isEditing = editingId === expense.id;
              return (
                <li
                  key={expense.id}
                  className="rounded-2xl p-4"
                  style={surfaceStyle({ tone: status === "en_retard" ? "danger" : "default" })}
                >
                  {isEditing ? (
                    <div className="flex flex-col gap-2">
                      <input
                        aria-label="Nom de la dépense"
                        value={editValues.nom}
                        onChange={(e) => setEditValues((v) => ({ ...v, nom: e.target.value }))}
                        className={inputClass}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          aria-label="Montant"
                          type="number"
                          inputMode="decimal"
                          value={editValues.montant}
                          onChange={(e) => setEditValues((v) => ({ ...v, montant: e.target.value }))}
                          className={inputClass}
                        />
                        <input
                          aria-label="Échéance"
                          type="date"
                          value={editValues.dateEcheance}
                          onChange={(e) => setEditValues((v) => ({ ...v, dateEcheance: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                      <EditActions expense={expense} />
                    </div>
                  ) : (
                    <div className="flex items-start gap-3">
                      <PayCheckbox expense={expense} checked={checked} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <Name expense={expense} checked={checked} />
                          <span
                            className="whitespace-nowrap font-semibold tabular-nums"
                            style={{ color: status === "en_retard" ? "#B91C1C" : "var(--color-ink)" }}
                          >
                            -{formatMontant(expense.montant, devise)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {category?.nom ?? "Sans catégorie"} · {dateFormatter.format(new Date(expense.dateEcheance))}
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1.5">
                            <StatusBadge status={status} />
                            {expense.priorite && <PriorityBadge priorite={expense.priorite} />}
                          </div>
                          <RowActions expense={expense} />
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* Tablette et ordinateur : tableau. */}
          <div className="hidden overflow-hidden rounded-lg md:block" style={surfaceStyle()}>
            <div className="overflow-x-auto">
              <div style={{ minWidth: `${MIN_TABLE_WIDTH}px` }}>
                <div
                  className="flex items-center gap-2 px-6 py-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  style={{
                    background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.04)",
                    borderBottom: "1px solid rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.08)",
                  }}
                >
                  <div style={{ width: "32px", flexShrink: 0 }} />
                  <div style={nomCol}>Dépense</div>
                  <div style={fixedCol(CATEGORIE_W)}>Catégorie</div>
                  <div style={{ ...fixedCol(MONTANT_W), textAlign: "right" }}>Montant</div>
                  <div style={fixedCol(ECHEANCE_W)}>Échéance</div>
                  <div style={fixedCol(PRIORITE_W)}>Priorité</div>
                  <div style={fixedCol(STATUT_W)}>Statut</div>
                  <div style={fixedCol(ACTIONS_W)} />
                </div>
                <div className="divide-y divide-[rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.07)]">
                  {expenses.map((expense) => {
                    const category = categoryById.get(expense.categoryId ?? "");
                    const status = effectiveExpenseStatus(expense);
                    const checked = status === "paye";
                    const isEditing = editingId === expense.id;
                    return (
                      <div
                        key={expense.id}
                        className="flex items-center gap-2 px-6 py-3.5 text-sm"
                        style={{
                          background:
                            status === "en_retard"
                              ? "rgba(220,38,38,0.06)"
                              : checked
                                ? "color-mix(in srgb, var(--color-primary) 6%, transparent)"
                                : "transparent",
                        }}
                      >
                        <div style={{ width: "32px", flexShrink: 0 }}>
                          <PayCheckbox expense={expense} checked={checked} />
                        </div>
                        {isEditing ? (
                          <>
                            <input
                              aria-label="Nom de la dépense"
                              value={editValues.nom}
                              onChange={(e) => setEditValues((v) => ({ ...v, nom: e.target.value }))}
                              style={nomCol}
                              className={inputClass}
                            />
                            <div style={fixedCol(CATEGORIE_W)} className="truncate pr-2 text-xs text-muted-foreground">
                              {category?.nom ?? "—"}
                            </div>
                            <input
                              aria-label="Montant"
                              value={editValues.montant}
                              onChange={(e) => setEditValues((v) => ({ ...v, montant: e.target.value }))}
                              type="number"
                              style={fixedCol(MONTANT_W)}
                              className={`${inputClass} text-right`}
                            />
                            <input
                              aria-label="Échéance"
                              value={editValues.dateEcheance}
                              onChange={(e) => setEditValues((v) => ({ ...v, dateEcheance: e.target.value }))}
                              type="date"
                              style={fixedCol(ECHEANCE_W)}
                              className={`${inputClass} text-xs`}
                            />
                            <div style={fixedCol(PRIORITE_W)} />
                            <div style={fixedCol(STATUT_W)} />
                            <div style={fixedCol(ACTIONS_W)}>
                              <EditActions expense={expense} />
                            </div>
                          </>
                        ) : (
                          <>
                            <div style={nomCol} className="min-w-0">
                              <Name expense={expense} checked={checked} />
                            </div>
                            <div style={fixedCol(CATEGORIE_W)} className="truncate pr-2 text-xs text-muted-foreground">
                              {category?.nom ?? "—"}
                            </div>
                            <div
                              style={{
                                ...fixedCol(MONTANT_W),
                                textAlign: "right",
                                whiteSpace: "nowrap",
                                color: status === "en_retard" ? "#B91C1C" : "var(--color-ink)",
                              }}
                              className="font-semibold tabular-nums"
                            >
                              -{formatMontant(expense.montant, devise)}
                            </div>
                            <div style={{ ...fixedCol(ECHEANCE_W), whiteSpace: "nowrap" }} className="text-xs text-muted-foreground">
                              {dateFormatter.format(new Date(expense.dateEcheance))}
                            </div>
                            <div style={fixedCol(PRIORITE_W)}>
                              <PriorityBadge priorite={expense.priorite} />
                            </div>
                            <div style={fixedCol(STATUT_W)}>
                              <StatusBadge status={status} />
                            </div>
                            <div style={fixedCol(ACTIONS_W)}>
                              <RowActions expense={expense} />
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
