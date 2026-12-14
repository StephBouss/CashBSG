import { useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { BetaBanner } from "@/components/layout/BetaBanner";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useClaimPendingReferral } from "@/hooks/useGrowth";

export function AppLayout() {
  const { user, loading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Lien de parrainage mémorisé à l'inscription : transmis une fois connecté.
  useClaimPendingReferral();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  // Un compte administrateur n'a pas d'espace utilisateur : il est toujours
  // envoyé vers /admin (après connexion, via un lien direct, etc.).
  if (profileLoading) return null;
  if (profile?.isAdmin) return <Navigate to="/admin" replace />;

  return (
    <div className="flex min-h-screen">
      <Sidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex flex-1 flex-col min-w-0">
        <Header onOpenMenu={() => setMobileNavOpen(true)} />
        <BetaBanner />
        <main className="flex-1 overflow-x-hidden p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
