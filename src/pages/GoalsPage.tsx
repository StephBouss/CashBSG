import { useState } from "react";
import { useGoals } from "@/hooks/useGoals";
import { useProfile } from "@/hooks/useProfile";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";
import { effectivePlan } from "@/lib/plan";
import { GoalsGallery } from "@/components/goals/GoalsGallery";
import { NewGoalModal } from "@/components/goals/NewGoalModal";
import type { Goal } from "@/types/budget";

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
      <div className="mb-6">
        <h1 className="text-2xl font-headings font-semibold text-foreground">Objectifs financiers</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Suivi de votre épargne</p>
      </div>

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
