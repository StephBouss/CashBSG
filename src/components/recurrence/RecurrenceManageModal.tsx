import { createPortal } from "react-dom";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/ui/Icon";
import { AmountInput } from "@/components/ui/AmountInput";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import {
  RECURRING_QUERY_KEY,
  stopRecurringTransaction,
  updateRecurringTransaction,
  type RecurringTransaction,
} from "@/hooks/useRecurringTransactions";
import {
  RECURRENCE_STATE_LABELS,
  describeRecurrence,
  monthEnd,
  recurrenceState,
  toMonthValue,
} from "@/lib/recurrence";
import type { Category } from "@/types/budget";
import { todayLocal } from "@/lib/timezones";

interface RecurrenceManageModalProps {
  template: RecurringTransaction;
  categories: Category[];
  onClose: () => void;
  onChanged: () => void;
}

const fieldStyle = {
  background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
  border: "1px solid rgba(0,0,0,0.08)",
};

function todayIso() {
  return todayLocal();
}

/** Modifier ou arrêter une opération récurrente (dépense ou revenu). */
export function RecurrenceManageModal({ template, categories, onClose, onChanged }: RecurrenceManageModalProps) {
  useEscapeKey(onClose);
  const queryClient = useQueryClient();
  const isDepense = template.type === "depense";
  const state = recurrenceState(template, todayIso());
  const editable = state !== "arretee";

  const [nom, setNom] = useState(template.nom);
  const [montant, setMontant] = useState<number | undefined>(template.montant);
  const [categoryId, setCategoryId] = useState(template.categoryId ?? "");
  const [sansFin, setSansFin] = useState(!template.dateFin);
  const [moisFin, setMoisFin] = useState(template.dateFin ? toMonthValue(template.dateFin) : "");
  const [applyToPending, setApplyToPending] = useState(true);
  const [confirmStop, setConfirmStop] = useState(false);
  const [removePending, setRemovePending] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredCategories = categories.filter((c) => c.type === template.type);

  const finish = () => {
    queryClient.invalidateQueries({ queryKey: [RECURRING_QUERY_KEY] });
    queryClient.invalidateQueries({ queryKey: [isDepense ? "expenses" : "incomes"] });
    onChanged();
    onClose();
  };

  const save = async () => {
    setError(null);
    if (!nom.trim()) return setError("Le libellé est requis.");
    if (!montant || montant <= 0) return setError("Le montant doit être positif.");
    if (!sansFin && !moisFin) return setError("Choisissez le dernier mois ou « Sans date de fin ».");
    const dateFin = sansFin ? null : monthEnd(moisFin);
    if (dateFin && dateFin < template.dateDebut) {
      return setError("Le dernier mois doit suivre la première échéance.");
    }

    setBusy(true);
    try {
      await updateRecurringTransaction(
        template.id,
        { nom: nom.trim(), montant, categoryId: categoryId || null, dateFin },
        isDepense && applyToPending
      );
      finish();
    } catch (err) {
      setError((err as Error).message || "La modification a échoué.");
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    setError(null);
    setBusy(true);
    try {
      await stopRecurringTransaction(template.id, isDepense && removePending);
      finish();
    } catch (err) {
      setError((err as Error).message || "L'arrêt a échoué.");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) et le bouton "x"
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: "rgba(0, 0, 0, 0.40)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recurrence-manage-title"
        className="w-full max-w-md p-6 rounded-lg relative max-h-[calc(100dvh-2rem)] overflow-y-auto"
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.95)",
          backdropFilter: "blur(40px)",
          WebkitBackdropFilter: "blur(40px)",
          border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
          boxShadow: "0 24px 64px rgba(120,120,180,0.20)",
        }}
      >
        <button
          onClick={onClose}
          type="button"
          aria-label="Fermer"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.06)" }}
        >
          <Icon i="x" size={16} />
        </button>

        <h2 id="recurrence-manage-title" className="text-xl font-headings font-semibold text-foreground mb-1 pr-10">
          {isDepense ? "Dépense récurrente" : "Revenu récurrent"}
        </h2>
        <p className="text-sm text-muted-foreground">{describeRecurrence(template)}</p>
        <p className="text-xs mt-1 mb-5">
          <span
            className="inline-block px-2 py-0.5 rounded-full font-medium"
            style={{
              background: state === "active" ? "rgba(16,185,129,0.12)" : "rgba(0,0,0,0.06)",
              color: state === "active" ? "var(--color-primary)" : "var(--color-ink)",
            }}
          >
            {RECURRENCE_STATE_LABELS[state]}
          </span>
        </p>

        {!editable ? (
          <p className="text-sm text-muted-foreground">
            Cette récurrence est arrêtée : plus aucune échéance ne sera créée. Les opérations déjà enregistrées
            restent dans votre historique. Pour la relancer, créez une nouvelle opération récurrente.
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-4 mb-5">
              <div>
                <label htmlFor="rec-nom" className="text-xs font-semibold text-foreground block mb-1.5">Libellé</label>
                <input
                  id="rec-nom"
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-lg text-sm bg-transparent outline-none text-foreground"
                  style={fieldStyle}
                />
              </div>
              <div>
                <label htmlFor="rec-montant" className="text-xs font-semibold text-foreground block mb-1.5">
                  Montant (FCFA)
                </label>
                <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm" style={fieldStyle}>
                  <AmountInput
                    id="rec-montant"
                    value={montant}
                    onChange={setMontant}
                    placeholder="0"
                    className="flex-1 bg-transparent outline-none text-foreground"
                  />
                  <span className="text-xs font-semibold text-muted-foreground">FCFA</span>
                </div>
              </div>
              <div>
                <label htmlFor="rec-category" className="text-xs font-semibold text-foreground block mb-1.5">
                  Catégorie
                </label>
                <div className="flex items-center px-4 py-2.5 rounded-lg text-sm" style={fieldStyle}>
                  <select
                    id="rec-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="flex-1 bg-transparent outline-none text-foreground"
                  >
                    <option value="">Sans catégorie</option>
                    {filteredCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nom}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <span className="text-xs font-semibold text-foreground block mb-1.5">Période</span>
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sansFin}
                    onChange={(e) => setSansFin(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-primary)]"
                  />
                  Sans date de fin
                </label>
                {!sansFin && (
                  <div className="mt-2">
                    <label htmlFor="rec-mois-fin" className="text-xs text-muted-foreground block mb-1">
                      Dernier mois inclus
                    </label>
                    <input
                      id="rec-mois-fin"
                      type="month"
                      value={moisFin}
                      min={toMonthValue(template.dateDebut)}
                      onChange={(e) => setMoisFin(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-lg text-sm bg-transparent outline-none text-foreground"
                      style={fieldStyle}
                    />
                  </div>
                )}
              </div>
              {isDepense && (
                <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyToPending}
                    onChange={(e) => setApplyToPending(e.target.checked)}
                    className="h-4 w-4 mt-0.5 accent-[var(--color-primary)]"
                  />
                  Appliquer aussi aux échéances déjà créées, non payées et pas encore échues
                </label>
              )}
              <p className="text-xs text-muted-foreground">
                Les opérations passées ne sont jamais modifiées : seules les prochaines échéances changent.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-2.5 px-4 rounded-lg font-medium text-sm"
                style={{ background: "rgba(0,0,0,0.06)", color: "var(--color-ink)" }}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={save}
                disabled={busy}
                className="flex-1 py-2.5 px-4 rounded-lg font-medium text-sm text-white disabled:opacity-60"
                style={{
                  background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
                }}
              >
                Enregistrer
              </button>
            </div>

            <div className="mt-6 pt-4" style={{ borderTop: "1px solid rgba(0,0,0,0.08)" }}>
              {!confirmStop ? (
                <button
                  type="button"
                  onClick={() => setConfirmStop(true)}
                  className="text-sm font-medium"
                  style={{ color: "#B91C1C" }}
                >
                  Arrêter la récurrence
                </button>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-sm text-foreground">
                    Plus aucune échéance ne sera créée. L'historique est conservé.
                  </p>
                  {isDepense && (
                    <label className="flex items-start gap-2 text-xs text-muted-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removePending}
                        onChange={(e) => setRemovePending(e.target.checked)}
                        className="h-4 w-4 mt-0.5"
                      />
                      Retirer aussi les échéances à venir déjà créées et non payées
                    </label>
                  )}
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setConfirmStop(false)}
                      className="flex-1 py-2 px-4 rounded-lg text-sm"
                      style={{ background: "rgba(0,0,0,0.06)" }}
                    >
                      Garder
                    </button>
                    <button
                      type="button"
                      onClick={stop}
                      disabled={busy}
                      className="flex-1 py-2 px-4 rounded-lg text-sm font-medium text-white disabled:opacity-60"
                      style={{ background: "#DC2626" }}
                    >
                      Confirmer l'arrêt
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {error && (
          <p role="alert" className="text-xs text-danger mt-3">
            {error}
          </p>
        )}
      </div>
    </div>,
    document.body
  );
}
