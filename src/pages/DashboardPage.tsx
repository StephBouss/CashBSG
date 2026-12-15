import { useState } from "react";
import { subMonths } from "date-fns";
import { useIncomes } from "@/hooks/useIncomes";
import { useExpenses } from "@/hooks/useExpenses";
import { useCategories } from "@/hooks/useCategories";
import { useGoals } from "@/hooks/useGoals";
import { useMonthlyTrend } from "@/hooks/useMonthlyTrend";
import { useCategoryTotalsRange } from "@/hooks/useCategoryTotalsRange";
import { useFinancialSummary, ZERO_FINANCIAL_SUMMARY } from "@/hooks/useFinancialSummary";
import { useProfile } from "@/hooks/useProfile";

import { BalanceHero } from "@/components/dashboard/BalanceHero";
import { InsightsCard } from "@/components/dashboard/InsightsCard";
import { MoneyFlowCard } from "@/components/dashboard/MoneyFlowCard";
import { GoalsWidget } from "@/components/dashboard/GoalsWidget";
import { RecentTransactions } from "@/components/dashboard/RecentTransactions";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { SpendingChallengeCard } from "@/components/growth/SpendingChallengeCard";
import { Icon } from "@/components/ui/Icon";

const monthTitleFormatter = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });

/**
 * Tableau de bord — pensé pour tous les profils :
 * - aller droit au but : le verdict du mois en premier (Reste à vivre + statut) ;
 * - rassurer : phrases simples, couleurs d'alerte réservées à l'essentiel ;
 * - donner envie : progression animée, objectifs visibles ;
 * - rendre le détail accessible sans l'imposer (calculs dépliables, onglets).
 */
export default function DashboardPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const { data: profile } = useProfile();
  const devise = profile?.devise ?? "FCFA";

  const { data: incomes = [], refetch: refetchIncomes } = useIncomes();
  const { data: expenses = [], refetch: refetchExpenses } = useExpenses();
  const { data: categories = [] } = useCategories();
  const { data: goals = [] } = useGoals();
  const { data: trend = [] } = useMonthlyTrend(6);

  const { data: financials = ZERO_FINANCIAL_SUMMARY } = useFinancialSummary();
  const { data: previousFinancials } = useFinancialSummary(subMonths(new Date(), 1));

  // IC-003 — même base trésorerie réelle (date_paiement) que le résumé
  // financier, via le RPC canonique expense_category_summary.
  const { totals: categoryTotals } = useCategoryTotalsRange(1, 6);

  const refetchAll = () => {
    refetchIncomes();
    refetchExpenses();
  };

  return (
    <div className="flex min-w-0 flex-col">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-headings text-2xl font-semibold text-foreground">Tableau de bord</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Votre situation en <span className="capitalize">{monthTitleFormatter.format(new Date())}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:-translate-y-px active:translate-y-0"
          style={{ background: "var(--color-primary)", boxShadow: "0 4px 14px rgba(15,95,81,0.22)" }}
        >
          <Icon i="plus" size={16} className="text-white" />
          Nouvelle opération
        </button>
      </header>

      <OnboardingChecklist />
      <SpendingChallengeCard />

      {/* Ordre mobile : verdict → à retenir → objectifs → graphique → opérations.
       * Desktop : colonne principale (2/3) + colonne latérale (1/3). */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:grid-rows-[auto_auto_1fr]">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          <BalanceHero financials={financials} previousFinancials={previousFinancials} devise={devise} />
        </div>

        <aside className="flex min-w-0 flex-col gap-5 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <InsightsCard
            financials={financials}
            expenses={expenses}
            categoryTotals={categoryTotals}
            goals={goals}
            order={1}
          />
          <GoalsWidget goals={goals} devise={devise} order={3} />
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <MoneyFlowCard
            trend={trend}
            categoryTotals={categoryTotals}
            totalDepenses={financials.depensesPayees}
            devise={devise}
            order={2}
          />
        </div>

        <div className="min-w-0 lg:col-start-1 lg:row-start-3">
          <RecentTransactions
            incomes={incomes}
            expenses={expenses}
            categories={categories}
            devise={devise}
            order={4}
          />
        </div>
      </div>

      {modalOpen && <AddTransactionModal onClose={() => setModalOpen(false)} onCreated={refetchAll} />}
    </div>
  );
}
