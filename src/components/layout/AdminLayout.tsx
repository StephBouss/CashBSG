import { useState } from "react";
import { Navigate, Outlet } from "react-router-dom";
import { AdminSidebar } from "@/components/layout/AdminSidebar";
import { Header } from "@/components/layout/Header";
import { AppBackdrop } from "@/components/layout/AppBackdrop";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";

/**
 * Espace d'administration, séparé de l'application utilisateur : menu
 * strictement admin. Un compte non admin est renvoyé vers /app ; l'autorité
 * reste côté serveur (is_admin vérifié par la fonction admin-dashboard et la RLS).
 */
export function AdminLayout() {
  const { user, loading } = useAuth();
  const { data: profile, isLoading } = useProfile();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (isLoading) return null;
  if (!profile?.isAdmin) return <Navigate to="/app" replace />;

  return (
    <div className="relative isolate flex min-h-screen">
      <AppBackdrop />
      <AdminSidebar mobileOpen={mobileNavOpen} onCloseMobile={() => setMobileNavOpen(false)} />
      <div className="flex flex-1 flex-col min-w-0">
        <Header onOpenMenu={() => setMobileNavOpen(true)} showNotifications={false} />
        <main className="flex-1 overflow-x-hidden p-4 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
