import { lazy, Suspense, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { BetaBanner } from "@/components/layout/BetaBanner";
import { AppBackdrop } from "@/components/layout/AppBackdrop";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { MoreSheet } from "@/components/layout/MoreSheet";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useClaimPendingReferral } from "@/hooks/useGrowth";
import { useBetaTest } from "@/hooks/useBetaTest";
import { useStreakAutoRefresh } from "@/hooks/useGamification";
import { CHOOSE_PLAN_PATH } from "@/lib/plan";
import { missingProfileFields } from "@/lib/profileIdentity";

// Fenêtres chargées à l'ouverture seulement : elles embarquent les formulaires
// (react-hook-form, zod) et n'ont pas à alourdir le fichier principal.
const AddTransactionModal = lazy(() =>
  import("@/components/dashboard/AddTransactionModal").then((m) => ({ default: m.AddTransactionModal })),
);
const CompleteProfileModal = lazy(() =>
  import("@/components/onboarding/CompleteProfileModal").then((m) => ({ default: m.CompleteProfileModal })),
);

// Données recalculées après un ajout depuis le bouton « + » mobile.
const AFTER_ADD_KEYS = ["incomes", "expenses", "financial-summary", "monthly-trend", "overdue-expenses", "onboarding-counts", "streak"];

export function AppLayout() {
  const { user, loading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const { data: beta, isLoading: betaLoading } = useBetaTest();
  // Lien de parrainage mémorisé à l'inscription : transmis une fois connecté.
  useClaimPendingReferral();
  // Série du jour relue après chaque écriture, sur tous les écrans.
  useStreakAutoRefresh();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  // Un compte administrateur n'a pas d'espace utilisateur : il est toujours
  // envoyé vers /admin (après connexion, via un lien direct, etc.).
  if (profileLoading) return null;
  if (profile?.isAdmin) return <Navigate to="/admin" replace />;
  // Nouveau compte : choix de la formule avant d'entrer dans l'app (sauf
  // pendant la phase de test, où Pro est offert). Le retour de paiement reste
  // accessible, puisqu'un paiement réussi vaut choix.
  if (betaLoading) return null;
  // Profil incomplet (compte Google, ancien compte) : la popup « Complétez
  // votre profil » passe avant le choix de formule. Pas sur le retour de
  // paiement, qui doit pouvoir confirmer l'achat.
  const onPaymentReturn = location.pathname === "/app/paiement/retour";
  const needsProfile = !!profile && missingProfileFields(profile).length > 0 && !onPaymentReturn;
  if (profile && !needsProfile && !profile.planChosenAt && !beta?.active && !onPaymentReturn) {
    return <Navigate to={CHOOSE_PLAN_PATH} replace />;
  }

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
      <Suspense fallback={null}>
        {needsProfile && profile && <CompleteProfileModal profile={profile} />}
        {addOpen && (
          <AddTransactionModal
            onClose={() => setAddOpen(false)}
            onCreated={() =>
              queryClient.invalidateQueries({ predicate: (q) => AFTER_ADD_KEYS.includes(String(q.queryKey[0])) })
            }
          />
        )}
      </Suspense>
    </div>
  );
}
