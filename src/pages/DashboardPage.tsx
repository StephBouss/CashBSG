import { useState } from "react";
import { useIncomes } from "@/hooks/useIncomes";
import { useExpenses } from "@/hooks/useExpenses";
import { useCategories } from "@/hooks/useCategories";
import { useGoals } from "@/hooks/useGoals";
import { useMonthlyTrend } from "@/hooks/useMonthlyTrend";
import { useCategoryTotalsRange } from "@/hooks/useCategoryTotalsRange";
import { useFinancialSummary, ZERO_FINANCIAL_SUMMARY } from "@/hooks/useFinancialSummary";
import { useProfile } from "@/hooks/useProfile";
import { subMonths } from "date-fns";

import { SummaryCards } from "@/components/dashboard/SummaryCards";
import { PieChart } from "@/components/dashboard/PieChart";
import { LineChart } from "@/components/dashboard/LineChart";
import { BarChart } from "@/components/dashboard/BarChart";
import { RecentTransactions } from "@/components/dashboard/RecentTransactions";
import { AIAdvisorWidget } from "@/components/dashboard/AIAdvisorWidget";
import { GoalsWidget } from "@/components/dashboard/GoalsWidget";
import { HealthScore } from "@/components/dashboard/HealthScore";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { SpendingChallengeCard } from "@/components/growth/SpendingChallengeCard";
import { GlassCard } from "@/components/ui/GlassCard";

const monthTitleFormatter = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" });

export default function DashboardPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const { data: profile } = useProfile();
  const devise = profile?.devise ?? "FCFA";

  const { data: incomes = [], refetch: refetchIncomes } = useIncomes();
  const { data: expenses = [], refetch: refetchExpenses } = useExpenses();
  const { data: categories = [] } = useCategories();
  const { data: goals = [] } = useGoals();
  const { data: trend = [] } = useMonthlyTrend(6);

  const previousMonth = subMonths(new Date(), 1);

  const { data: financials = ZERO_FINANCIAL_SUMMARY } = useFinancialSummary();
  const { data: previousFinancials } = useFinancialSummary(previousMonth);

  // IC-003 — même base trésorerie réelle (date_paiement) que SummaryCards/
  // "Dépenses payées" ci-dessus, via le RPC canonique expense_category_summary
  // : le camembert et l'histogramme n'affichent plus un total concurrent qui
  // inclurait aussi les dépenses non encore payées.
  const { totals: categoryTotals } = useCategoryTotalsRange(1, 6);
  const totalDepenses = financials.depensesPayees;

  const refetchAll = () => {
    refetchIncomes();
    refetchExpenses();
  };

  return (
    <div className="flex flex-col min-w-0">
      {/* Page header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-headings font-semibold text-foreground">Tableau de bord</h1>
          <p className="text-sm text-muted-foreground mt-0.5 capitalize">
            {monthTitleFormatter.format(new Date())} · Aperçu général
          </p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
          style={{
            background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
            boxShadow: "0 4px 16px rgba(16,185,129,0.25)",
          }}
        >
          + Ajouter
        </button>
      </div>

      <OnboardingChecklist />
      <SpendingChallengeCard />

      {/* KPI Cards */}
      <SummaryCards financials={financials} previousFinancials={previousFinancials} devise={devise} />

      {/* Charts row — bascule à lg: (pas md:) : un écran ~768px de large reste
       * un téléphone en mode "site bureau" bien plus souvent qu'une vraie
       * tablette, ce qui produisait des colonnes trop étroites côte à côte
       * sur mobile (audit mobile). */}
      <div className="flex flex-col lg:flex-row gap-5 mt-6">
        <GlassCard className="flex-1">
          <div className="flex flex-col lg:flex-row gap-8">
            <div className="w-full lg:w-[260px] lg:flex-shrink-0">
              <PieChart data={categoryTotals} total={totalDepenses} devise={devise} />
            </div>
            <div className="flex-1 min-w-0">
              <LineChart points={trend} />
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Bottom row */}
      <div className="flex flex-col lg:flex-row gap-5 mt-5">
        <div className="flex-1 flex flex-col gap-5 min-w-0">
          <GlassCard>
            <BarChart data={categoryTotals} />
          </GlassCard>
          <GlassCard>
            <RecentTransactions incomes={incomes} expenses={expenses} categories={categories} />
          </GlassCard>
        </div>

        <div className="flex flex-col gap-5 w-full lg:w-[280px] lg:flex-shrink-0">
          <GlassCard className="p-5">
            <HealthScore financials={financials} />
          </GlassCard>
          <GlassCard className="p-5">
            <GoalsWidget goals={goals} />
          </GlassCard>
          <AIAdvisorWidget
            expenses={expenses}
            categoryTotals={categoryTotals}
            totalDepenses={totalDepenses}
            goals={goals}
          />
        </div>
      </div>

      {modalOpen && (
        <AddTransactionModal onClose={() => setModalOpen(false)} onCreated={refetchAll} />
      )}
    </div>
  );
}
