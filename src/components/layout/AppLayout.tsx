import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { BetaBanner } from "@/components/layout/BetaBanner";
import { AppBackdrop } from "@/components/layout/AppBackdrop";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { MoreSheet } from "@/components/layout/MoreSheet";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useClaimPendingReferral } from "@/hooks/useGrowth";

// Données recalculées après un ajout depuis le bouton « + » mobile.
const AFTER_ADD_KEYS = ["incomes", "expenses", "financial-summary", "monthly-trend", "overdue-expenses", "onboarding-counts"];

export function AppLayout() {
  const { user, loading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // Lien de parrainage mémorisé à l'inscription : transmis une fois connecté.
  useClaimPendingReferral();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  // Un compte administrateur n'a pas d'espace utilisateur : il est toujours
  // envoyé vers /admin (après connexion, via un lien direct, etc.).
  if (profileLoading) return null;
  if (profile?.isAdmin) return <Navigate to="/admin" replace />;

  return (
    <div className="relative isolate flex min-h-screen">
      <AppBackdrop />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <BetaBanner />
        {/* La clé relance les apparitions (Reveal) à chaque changement de page.
            En bas sur mobile : place pour la barre de navigation flottante. */}
        <main
          key={location.pathname}
          className="flex-1 overflow-x-hidden p-4 pb-[calc(104px+env(safe-area-inset-bottom))] md:p-8"
        >
          <Outlet />
        </main>
      </div>
      <BottomTabBar onAdd={() => setAddOpen(true)} onMore={() => setMoreOpen(true)} />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      {addOpen && (
        <AddTransactionModal
          onClose={() => setAddOpen(false)}
          onCreated={() =>
            queryClient.invalidateQueries({ predicate: (q) => AFTER_ADD_KEYS.includes(String(q.queryKey[0])) })
          }
        />
      )}
    </div>
  );
}
