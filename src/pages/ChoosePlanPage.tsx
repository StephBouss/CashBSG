import { Navigate } from "react-router-dom";
import { AppBackdrop } from "@/components/layout/AppBackdrop";
import { useAuth } from "@/hooks/useAuth";
import { useBetaTest } from "@/hooks/useBetaTest";
import { useProfile } from "@/hooks/useProfile";
import UpgradePage from "@/pages/UpgradePage";
import { CompleteProfileModal } from "@/components/onboarding/CompleteProfileModal";
import { missingProfileFields } from "@/lib/profileIdentity";
import logoFull from "@/assets/logo-full.svg";

/**
 * Étape qui suit la création du compte (email ou Google) : choix de la
 * formule avant d'entrer dans l'app. Gratuit ouvre l'app ; une formule
 * payante part vers SasPay, puis le retour de paiement mène à l'espace.
 */
export default function ChoosePlanPage() {
  const { user, loading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const { data: beta, isLoading: betaLoading } = useBetaTest();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (profileLoading || betaLoading || !profile) return null;
  if (profile.isAdmin) return <Navigate to="/admin" replace />;
  // Déjà choisi, ou phase de test (Pro offert) : directement dans l'app.
  if (profile.planChosenAt || beta?.active) return <Navigate to="/app" replace />;

  return (
    <div className="relative isolate min-h-screen">
      <AppBackdrop />
      <div className="mx-auto flex max-w-5xl flex-col p-4 md:p-8">
        <img src={logoFull} alt="Iwadu Cash" className="mb-8 h-12 self-start" />
        <UpgradePage onboarding />
      </div>
      {/* Profil incomplet : la popup passe avant le choix de formule. */}
      {missingProfileFields(profile).length > 0 && <CompleteProfileModal profile={profile} />}
    </div>
  );
}
