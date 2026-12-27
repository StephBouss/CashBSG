import { lazy, Suspense, useState } from "react";
import { subMonths } from "date-fns";
import { useIncomes } from "@/hooks/useIncomes";
import { useExpenses } from "@/hooks/useExpenses";
import { useCategories } from "@/hooks/useCategories";
import { useGoals } from "@/hooks/useGoals";
import { useMonthlyTrend } from "@/hooks/useMonthlyTrend";
import { useCategoryTotalsRange } from "@/hooks/useCategoryTotalsRange";
import { useFinancialSummary, ZERO_FINANCIAL_SUMMARY } from "@/hooks/useFinancialSummary";
import { useProfile } from "@/hooks/useProfile";
import { useGamesActive } from "@/hooks/useGamification";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";

import { BalanceHero } from "@/components/dashboard/BalanceHero";
import { InsightsCard } from "@/components/dashboard/InsightsCard";
import { MoneyFlowCard } from "@/components/dashboard/MoneyFlowCard";
import { GoalsWidget } from "@/components/dashboard/GoalsWidget";
import { RecentTransactions } from "@/components/dashboard/RecentTransactions";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { OnboardingChecklist } from "@/components/dashboard/OnboardingChecklist";
import { SpendingChallengeCard } from "@/components/growth/SpendingChallengeCard";
import { Icon } from "@/components/ui/Icon";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";

// Série, baobab et parcours guidé : chargés seulement si les jeux sont actifs.
const DashboardGames = lazy(() => import("@/components/games/DashboardGames"));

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
  const games = useGamesActive();
  const onboarding = useOnboardingStatus();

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
      <PageHeader
        badge={
          <Pill>
            <Icon i="calendar" size={12} />
            <span className="capitalize">{monthTitleFormatter.format(new Date())}</span>
          </Pill>
        }
        title={
          <>
            Votre <PageHeader.Highlight>argent</PageHeader.Highlight> ce mois-ci
          </>
        }
        subtitle="Où vous en êtes, ce qui arrive, et ce qu'il faut regarder."
        action={
          // Sur mobile, le bouton « + » de la barre du bas fait la même chose.
          <Button onClick={() => setModalOpen(true)} className="hidden md:inline-flex" data-tour="add">
            <Icon i="plus" size={16} />
            Nouvelle opération
          </Button>
        }
      />

      <OnboardingChecklist />
      <SpendingChallengeCard />
      {games.active && !onboarding.loading && onboarding.isComplete && (
        <Suspense fallback={null}>
          <DashboardGames />
        </Suspense>
      )}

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
