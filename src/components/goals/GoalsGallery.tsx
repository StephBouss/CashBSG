import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { deleteGoal, useUnreconciledOpeningBalances } from "@/hooks/useGoals";
import { goalProgressPct, isGoalAchieved } from "@/lib/goalsProgress";
import { ContributeToGoalModal } from "@/components/goals/ContributeToGoalModal";
import type { Goal } from "@/types/budget";

interface GoalsGalleryProps {
  goals: Goal[];
  limit: number | null;
  limitReached: boolean;
  onChanged: () => void;
  onAddClick: () => void;
  onEditClick: (goal: Goal) => void;
}


const numberFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

function fmt(v: number) {
  return numberFormatter.format(Math.round(v));
}

function daysLeft(dateCible: string | null): number | null {
  if (!dateCible) return null;
  const diff = new Date(dateCible).getTime() - new Date().setHours(0, 0, 0, 0);
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
}

export function GoalsGallery({ goals, limit, limitReached, onChanged, onAddClick, onEditClick }: GoalsGalleryProps) {
  const totalTarget = goals.reduce((s, g) => s + g.montantCible, 0);
  const totalSaved = goals.reduce((s, g) => s + g.montantEpargne, 0);
  const avgCompletion = goals.length
    ? Math.round(goals.reduce((s, g) => s + goalProgressPct(g.montantEpargne, g.montantCible), 0) / goals.length)
    : 0;
  const { data: unreconciled = [] } = useUnreconciledOpeningBalances();
  const [contributingGoal, setContributingGoal] = useState<Goal | null>(null);
  const [reconcilingGoal, setReconcilingGoal] = useState<{ goal: Goal; contributionId: string; montant: number } | null>(
    null
  );

  return (
    <div>
      <div className="flex items-center justify-end mb-2 px-2">
        <button
          onClick={onAddClick}
          disabled={limitReached}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
          style={{
            background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
            boxShadow: "0 4px 16px rgba(16,185,129,0.25)",
          }}
        >
          <Icon i="plus" size={14} className="text-white" />
          Nouvel objectif
        </button>
      </div>

      {limitReached && (
        <p className="text-xs mb-4 px-2 text-right" style={{ color: "#B91C1C" }}>
          Vous avez atteint la limite de {limit} objectif{limit && limit > 1 ? "s" : ""} pour votre formule.{" "}
          <Link to="/app/mise-a-niveau" className="underline font-medium">
            Passez à un plan supérieur
          </Link>
          .
        </p>
      )}

      {goals.length === 0 ? (
        <GlassCard tone="success" className="py-10 text-center">
          <Icon i="target" size={30} className="mx-auto mb-2" style={{ color: "var(--color-primary)" }} />
          <p className="text-sm font-medium text-foreground">Aucun objectif pour l'instant</p>
          <p className="mt-1 text-xs text-muted-foreground">Fixez un montant et une date, puis suivez chaque versement jusqu'à l'objectif.</p>
          {!limitReached && (
            <Button className="mt-4" size="sm" onClick={onAddClick}>
              <Icon i="plus" size={14} />
              Créer mon premier objectif
            </Button>
          )}
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 gap-5" style={{ gridAutoRows: "max-content" }}>
          {goals.map((goal) => {
            const p = goalProgressPct(goal.montantEpargne, goal.montantCible);
            const remaining = daysLeft(goal.dateCible);
            const openingBalance = unreconciled.find((u) => u.goalId === goal.id);
            return (
              <div
                key={goal.id}
                className="p-6 rounded-lg"
                style={{
                  background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)",
                  backdropFilter: "blur(32px)",
                  WebkitBackdropFilter: "blur(32px)",
                  border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)",
                  boxShadow: "0 8px 32px rgba(120,120,180,0.09)",
                }}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start gap-4">
                    <div className="text-3xl">{goal.icone}</div>
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-foreground">{goal.label}</h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {remaining !== null ? `Atteint dans ${remaining} jours` : "Aucune échéance"}
                      </p>
                      {openingBalance && (
                        <button
                          type="button"
                          onClick={() =>
                            setReconcilingGoal({
                              goal,
                              contributionId: openingBalance.id,
                              montant: openingBalance.montant,
                            })
                          }
                          className="inline-flex items-center gap-1 mt-1.5 px-2 py-1 rounded text-[11px] font-medium"
                          style={{ background: "rgba(245,158,11,0.12)", color: "#B45309", border: "1px solid rgba(245,158,11,0.3)" }}
                        >
                          <Icon i="alert-triangle" size={11} />
                          Solde déclaré à rapprocher
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => onEditClick(goal)}
                      aria-label="Modifier l'objectif"
                      className="w-10 h-10 rounded flex items-center justify-center"
                      style={{ background: "rgba(0,0,0,0.06)", color: "var(--color-ink)" }}
                    >
                      <Icon i="edit-2" size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!window.confirm(`Supprimer l'objectif « ${goal.label} » ?`)) return;
                        try {
                          await deleteGoal(goal.id);
                          onChanged();
                        } catch (err) {
                          window.alert(`La suppression a échoué : ${(err as Error).message || "erreur inconnue"}.`);
                        }
                      }}
                      aria-label="Supprimer l'objectif"
                      className="w-10 h-10 rounded-lg flex items-center justify-center"
                      style={{ background: "rgba(220,38,38,0.1)", color: "#B91C1C" }}
                    >
                      <Icon i="trash-2" size={13} />
                    </button>
                  </div>
                </div>

                <div className="mb-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-muted-foreground">Progression</span>
                    <span className="text-sm font-semibold" style={{ color: goal.couleur }}>
                      {p}%
                    </span>
                  </div>
                  <div
                    className="w-full rounded-full overflow-hidden"
                    style={{ height: "8px", background: `${goal.couleur}20` }}
                  >
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${p}%`, background: goal.couleur }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
                  <div className="p-3 rounded-lg" style={{ background: `${goal.couleur}10`, border: `1px solid ${goal.couleur}20` }}>
                    <p className="text-xs text-muted-foreground">Économisé</p>
                    <p className="text-sm font-semibold mt-1" style={{ color: goal.couleur }}>
                      {fmt(goal.montantEpargne)} FCFA
                    </p>
                  </div>
                  <div className="p-3 rounded-lg" style={{ background: "rgba(0,0,0,0.04)", border: "1px solid rgba(0,0,0,0.08)" }}>
                    <p className="text-xs text-muted-foreground">Objectif</p>
                    <p className="text-sm font-semibold mt-1 text-foreground">{fmt(goal.montantCible)} FCFA</p>
                  </div>
                  <div className="p-3 rounded-lg" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
                    <p className="text-xs text-muted-foreground">Reste</p>
                    <p className="text-sm font-semibold mt-1" style={{ color: "var(--color-secondary)" }}>
                      {fmt(Math.max(0, goal.montantCible - goal.montantEpargne))} FCFA
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3" style={{ borderTop: "1px solid rgba(0,0,0,0.08)" }}>
                  <div>
                    <p className="text-xs text-muted-foreground">Épargne mensuelle</p>
                    <p className="text-sm font-semibold text-foreground mt-0.5">
                      {fmt(goal.contributionMensuelle)} FCFA/mois
                    </p>
                  </div>
                  {!isGoalAchieved(goal.montantEpargne, goal.montantCible) && (
                    <button
                      onClick={() => setContributingGoal(goal)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium text-white"
                      style={{ background: goal.couleur, boxShadow: `0 2px 8px ${goal.couleur}40` }}
                    >
                      + Contribuer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {goals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-8">
          <div className="p-5 rounded-lg" style={{ background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)" }}>
            <div className="flex items-center gap-2 mb-2">
              <Icon i="target" size={16} style={{ color: "var(--color-primary)" }} />
              <p className="text-xs text-muted-foreground">Objectifs totaux</p>
            </div>
            <p className="text-xl font-semibold text-primary">{fmt(totalTarget)} FCFA</p>
          </div>
          <div className="p-5 rounded-lg" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.2)" }}>
            <div className="flex items-center gap-2 mb-2">
              <Icon i="piggy-bank" size={16} style={{ color: "var(--color-secondary)" }} />
              <p className="text-xs text-muted-foreground">Total économisé</p>
            </div>
            <p className="text-xl font-semibold" style={{ color: "var(--color-secondary)" }}>{fmt(totalSaved)} FCFA</p>
          </div>
          <div className="p-5 rounded-lg" style={{ background: "rgba(245,158,11,0.1)", border: "1px solid rgba(245,158,11,0.2)" }}>
            <div className="flex items-center gap-2 mb-2">
              <Icon i="trending-up" size={16} style={{ color: "var(--attention-text)" }} />
              <p className="text-xs text-muted-foreground">Taux completion moy.</p>
            </div>
            <p className="text-xl font-semibold" style={{ color: "var(--attention-text)" }}>{avgCompletion}%</p>
          </div>
        </div>
      )}

      {contributingGoal && (
        <ContributeToGoalModal
          goal={contributingGoal}
          onClose={() => setContributingGoal(null)}
          onCreated={onChanged}
        />
      )}

      {reconcilingGoal && (
        <ContributeToGoalModal
          goal={reconcilingGoal.goal}
          reconcile={{ contributionId: reconcilingGoal.contributionId, montant: reconcilingGoal.montant }}
          onClose={() => setReconcilingGoal(null)}
          onCreated={onChanged}
        />
      )}
    </div>
  );
}
