import type { FinancialSummary } from "@/hooks/useFinancialSummary";
import { effectiveExpenseStatus } from "@/lib/expenseStatus";
import type { CategoryTotal } from "@/lib/expensesByCategory";
import type { Expense, Goal } from "@/types/budget";

/**
 * Logique pure du tableau de bord : statut du mois, score de santé et
 * points d'attention. Aucune formule financière nouvelle ici : tout part du
 * RPC canonique financial_summary (useFinancialSummary).
 */

export type Tone = "good" | "warning" | "danger" | "neutral";

export const TONE_COLOR: Record<Tone, string> = {
  good: "var(--color-primary)",
  warning: "var(--color-accent)",
  danger: "var(--color-danger)",
  neutral: "var(--color-muted-foreground)",
};

/** Teinte translucide d'une couleur CSS (variables de thème comprises). */
export function tint(color: string, pct: number) {
  return `color-mix(in srgb, ${color} ${pct}%, transparent)`;
}

function clamp(v: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, v));
}

/** Part des revenus encaissés déjà dépensée (en %), ou null sans revenu. */
export function spendingRatio(f: FinancialSummary): number | null {
  if (f.revenusEncaisses <= 0) return null;
  return Math.round((f.depensesPayees / f.revenusEncaisses) * 100);
}

export interface BudgetStatus {
  tone: Tone;
  label: string;
  message: string;
}

/** Verdict du mois en une phrase, du plus urgent au plus rassurant. */
export function budgetStatus(f: FinancialSummary): BudgetStatus {
  const empty =
    f.revenusEncaisses === 0 && f.depensesPayees === 0 && f.chargesRestantes === 0 && f.soldeLiquide === 0;
  if (empty) {
    return {
      tone: "neutral",
      label: "Pour commencer",
      message: "Ajoutez un revenu et vos premières dépenses pour voir où vous en êtes.",
    };
  }
  if (f.resteAVivrePrevisionnel < 0) {
    return {
      tone: "danger",
      label: "Budget dépassé",
      message: "Vos charges à venir dépassent votre solde disponible.",
    };
  }
  if (f.chargesEnRetard > 0) {
    return {
      tone: "warning",
      label: "À surveiller",
      message: "Certaines charges sont en retard : pensez à les régler.",
    };
  }
  const ratio = spendingRatio(f);
  if (ratio !== null && ratio > 90) {
    return {
      tone: "warning",
      label: "Mois serré",
      message: `Vous avez déjà dépensé ${ratio} % de vos revenus du mois.`,
    };
  }
  return {
    tone: "good",
    label: "Sous contrôle",
    message: "Vos dépenses restent dans vos moyens ce mois-ci.",
  };
}

export interface HealthMetric {
  label: string;
  value: number;
}

export function computeHealthScore(f: FinancialSummary): { score: number; metrics: HealthMetric[] } {
  const totalDepenses = f.depensesPayees + f.chargesRestantes;
  const tauxEpargne = f.revenusEncaisses > 0 ? clamp((f.epargnePeriode / f.revenusEncaisses) * 100) : 0;
  const ponctualite = totalDepenses > 0 ? clamp(100 - (f.chargesEnRetard / totalDepenses) * 100) : 100;
  const couverture = totalDepenses > 0 ? clamp((f.soldeLiquide / totalDepenses) * 100) : 100;

  return {
    score: clamp(Math.round((tauxEpargne + ponctualite + couverture) / 3)),
    metrics: [
      { label: "Taux d'épargne", value: Math.round(tauxEpargne) },
      { label: "Charges payées à temps", value: Math.round(ponctualite) },
      { label: "Couverture des dépenses", value: Math.round(couverture) },
    ],
  };
}

export function scoreTone(score: number): Tone {
  return score >= 80 ? "good" : score >= 60 ? "warning" : "danger";
}

export interface Insight {
  icon: string;
  tone: Tone;
  text: string;
}

function daysUntil(dateStr: string): number {
  const diff = new Date(dateStr).getTime() - new Date().setHours(0, 0, 0, 0);
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/** Trois points d'attention au plus, formulés simplement. */
export function buildInsights(
  expenses: Expense[],
  categoryTotals: CategoryTotal[],
  totalDepenses: number,
  goals: Goal[]
): Insight[] {
  const insights: Insight[] = [];

  const late = expenses.filter((e) => effectiveExpenseStatus(e) === "en_retard");
  if (late.length > 0) {
    insights.push({
      icon: "alert-triangle",
      tone: "danger",
      text: `${late.length} dépense${late.length > 1 ? "s" : ""} en retard à régulariser.`,
    });
  }

  const upcoming = expenses
    .filter((e) => effectiveExpenseStatus(e) === "a_venir")
    .sort((a, b) => (a.dateEcheance < b.dateEcheance ? -1 : 1))[0];
  if (upcoming) {
    const days = daysUntil(upcoming.dateEcheance);
    insights.push({
      icon: "calendar-clock",
      tone: "neutral",
      text:
        days <= 0
          ? `${upcoming.nom} est à payer aujourd'hui.`
          : `${upcoming.nom} à payer dans ${days} jour${days > 1 ? "s" : ""}.`,
    });
  }

  const top = categoryTotals[0];
  if (top && totalDepenses > 0) {
    const pct = Math.round((top.montant / totalDepenses) * 100);
    if (pct >= 25) {
      insights.push({
        icon: "pie-chart",
        tone: "warning",
        text: `« ${top.nom} » représente ${pct} % de vos dépenses.`,
      });
    }
  }

  const closestGoal = goals
    .filter((g) => g.contributionMensuelle > 0 && g.montantEpargne < g.montantCible)
    .sort(
      (a, b) =>
        (a.montantCible - a.montantEpargne) / a.contributionMensuelle -
        (b.montantCible - b.montantEpargne) / b.contributionMensuelle
    )[0];
  if (closestGoal) {
    const months = Math.ceil(
      (closestGoal.montantCible - closestGoal.montantEpargne) / closestGoal.contributionMensuelle
    );
    insights.push({
      icon: "target",
      tone: "good",
      text: `« ${closestGoal.label} » atteint dans ~${months} mois à ce rythme.`,
    });
  }

  return insights.slice(0, 3);
}
