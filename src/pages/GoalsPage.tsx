import { useState } from "react";
import { useGoals } from "@/hooks/useGoals";
import { useProfile } from "@/hooks/useProfile";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";
import { effectivePlan } from "@/lib/plan";
import { GoalsGallery } from "@/components/goals/GoalsGallery";
import { NewGoalModal } from "@/components/goals/NewGoalModal";
import type { Goal } from "@/types/budget";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";

export default function GoalsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const { data: goals = [], refetch } = useGoals();
  const { data: profile } = useProfile();
  const { data: catalog } = usePlanCatalog();

  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";
  const entry = catalog?.find((c) => c.plan === plan);
  const limit = entry?.goalsLimit ?? null;
  const limitReached = limit !== null && goals.length >= limit;

  const closeModal = () => {
    setModalOpen(false);
    setEditingGoal(null);
  };

  return (
    <div className="flex flex-col min-w-0">
      <PageHeader
        badge={
          limit !== null ? (
            <Pill tone={limitReached ? "action" : "primary"}>
              <Icon i="target" size={12} />
              {goals.length}/{limit} objectifs
            </Pill>
          ) : undefined
        }
        title={
          <>
            Vos <PageHeader.Highlight>projets</PageHeader.Highlight>, pas à pas
          </>
        }
        subtitle="Une voiture, un terrain, des études : fixez un montant, une date, et suivez votre progression."
      />

      <GoalsGallery
        goals={goals}
        limit={limit}
        limitReached={limitReached}
        onChanged={() => refetch()}
        onAddClick={() => setModalOpen(true)}
        onEditClick={(goal) => setEditingGoal(goal)}
      />
      {(modalOpen || editingGoal) && (
        <NewGoalModal goal={editingGoal ?? undefined} onClose={closeModal} onCreated={() => refetch()} />
      )}
    </div>
  );
}
