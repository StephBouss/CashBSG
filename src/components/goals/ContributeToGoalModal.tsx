import { createPortal } from "react-dom";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { AmountInput } from "@/components/ui/AmountInput";
import { useSavingsAccounts } from "@/hooks/useSavingsAccounts";
import { contributeToGoal, withdrawFromGoal, reconcileGoalOpeningBalance } from "@/hooks/useGoals";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import type { Goal } from "@/types/budget";

const numberFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

interface ContributeToGoalModalProps {
  goal: Goal;
  /** Rattache un solde déclaré existant (montant fixe) au lieu de créer une
   * nouvelle contribution — IC-002 : reconciliation d'un "Solde à
   * rapprocher" vers un compte d'épargne réel. */
  reconcile?: { contributionId: string; montant: number };
  onClose: () => void;
  onCreated: () => void;
}

export function ContributeToGoalModal({ goal, reconcile, onClose, onCreated }: ContributeToGoalModalProps) {
  const { data: accounts = [] } = useSavingsAccounts("epargne");
  const [sens, setSens] = useState<"depot" | "retrait">("depot");
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? "");
  const [montant, setMontant] = useState<number | undefined>(reconcile ? reconcile.montant : undefined);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  useEscapeKey(onClose);

  const selectedAccountId = accountId || accounts[0]?.id || "";

  const onSubmit = async () => {
    if (!selectedAccountId) {
      setError("Créez d'abord un compte d'épargne dans Finances.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (reconcile) {
        await reconcileGoalOpeningBalance(reconcile.contributionId, selectedAccountId);
      } else {
        const value = montant ?? 0;
        if (!value || value <= 0) {
          setError("Le montant doit être positif");
          setSubmitting(false);
          return;
        }
        if (sens === "depot") {
          await contributeToGoal(goal.id, selectedAccountId, value, undefined, idempotencyKey);
        } else {
          await withdrawFromGoal(goal.id, selectedAccountId, value);
        }
      }
      onCreated();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) et le bouton "x" ci-dessous
    <div
      className="fixed inset-0 flex items-center justify-center z-50 p-4"
      style={{ background: "rgba(0, 0, 0, 0.40)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="contribute-goal-title"
        className="w-full max-w-sm p-6 rounded-lg relative max-h-[calc(100dvh-2rem)] overflow-y-auto"
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.95)",
          backdropFilter: "blur(40px)",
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

        <h2 id="contribute-goal-title" className="text-xl font-headings font-semibold text-foreground mb-1">
          {reconcile ? "Rattacher à un compte" : "Contribuer à l'objectif"}
        </h2>
        <p className="text-sm text-muted-foreground mb-6">{goal.label}</p>

        {!reconcile && (
          <div className="flex gap-3 mb-4">
            <button
              type="button"
              onClick={() => setSens("depot")}
              className="flex-1 py-2 px-4 rounded-lg font-medium text-sm"
              style={{
                background: sens === "depot" ? "rgba(16,185,129,0.15)" : "rgba(0,0,0,0.04)",
                color: sens === "depot" ? "var(--color-primary)" : "var(--color-ink)",
                border: sens === "depot" ? "1px solid rgba(16,185,129,0.3)" : "1px solid transparent",
              }}
            >
              + Contribution
            </button>
            <button
              type="button"
              onClick={() => setSens("retrait")}
              className="flex-1 py-2 px-4 rounded-lg font-medium text-sm"
              style={{
                background: sens === "retrait" ? "rgba(239,68,68,0.08)" : "rgba(0,0,0,0.04)",
                color: sens === "retrait" ? "var(--status-bad-text)" : "var(--color-ink)",
                border: sens === "retrait" ? "1px solid rgba(239,68,68,0.2)" : "1px solid transparent",
              }}
            >
              - Retrait
            </button>
          </div>
        )}

        <div className="flex flex-col gap-4 mb-6">
          {accounts.length === 0 ? (
            <p className="text-xs text-danger">
              Aucun compte d'épargne actif. Créez-en un dans Finances avant de contribuer.
            </p>
          ) : (
            <div>
              <label htmlFor="contribute-account" className="text-xs font-semibold text-foreground block mb-1.5">
                Compte d'épargne
              </label>
              <select
                id="contribute-account"
                value={selectedAccountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-4 py-3 rounded-lg text-sm bg-white/70 border border-black/10 text-foreground outline-none"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nom}
                  </option>
                ))}
              </select>
            </div>
          )}

          {reconcile ? (
            <div>
              <p className="text-xs font-semibold text-foreground block mb-1.5">Montant à rattacher</p>
              <div className="flex items-center px-4 py-3 rounded-lg text-sm bg-black/[0.03] border border-black/10 text-muted-foreground">
                {numberFormatter.format(reconcile.montant)} FCFA
              </div>
            </div>
          ) : (
            <div>
              <label htmlFor="contribute-montant" className="text-xs font-semibold text-foreground block mb-1.5">Montant</label>
              <div className="flex items-center gap-2 px-4 py-3 rounded-lg text-sm bg-white/70 border border-black/10">
                <AmountInput
                  id="contribute-montant"
                  value={montant}
                  onChange={setMontant}
                  placeholder="0"
                  className="flex-1 min-w-0 bg-transparent outline-none text-foreground"
                />
                <span className="text-xs font-semibold text-muted-foreground">FCFA</span>
              </div>
            </div>
          )}
          {error && <p className="text-xs text-danger">{error}</p>}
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
            onClick={onSubmit}
            disabled={submitting || accounts.length === 0}
            className="flex-1 py-2.5 px-4 rounded-lg font-medium text-sm text-white disabled:opacity-60"
            style={{
              background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
              boxShadow: "0 4px 12px rgba(16,185,129,0.25)",
            }}
          >
            {reconcile ? "Rattacher" : "Valider"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
