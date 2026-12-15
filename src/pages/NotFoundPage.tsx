import { Link } from "react-router-dom";
import { GlassBackdrop } from "@/components/ui/GlassBackdrop";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { buttonClass, buttonStyle } from "@/lib/ui/button";
import { useAuth } from "@/hooks/useAuth";

/** Adresse inconnue : on explique et on propose de repartir. */
export default function NotFoundPage() {
  const { user } = useAuth();
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-6">
      <GlassBackdrop />
      <GlassCard className="relative z-10 w-full max-w-md text-center">
        <p className="font-headings text-6xl font-bold" style={{ color: "var(--color-primary)" }}>
          404
        </p>
        <h1 className="mt-3 font-headings text-xl font-semibold text-foreground">Cette page n&apos;existe pas</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Le lien est peut-être incomplet, ou la page a changé d&apos;adresse.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link to={user ? "/app" : "/"} className={buttonClass("primary")} style={buttonStyle("primary")}>
            <Icon i={user ? "layout-dashboard" : "home"} size={16} />
            {user ? "Retour au tableau de bord" : "Retour à l'accueil"}
          </Link>
          {!user && (
            <Link to="/login" className={buttonClass("glass")} style={buttonStyle("glass")}>
              Se connecter
            </Link>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
