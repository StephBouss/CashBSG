import { Icon } from "@/components/ui/Icon";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/hooks/useAuth";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import logoIcon from "@/assets/logo-icon.svg";

/**
 * Menu de l'espace d'administration : uniquement les rubriques admin, aucun
 * lien vers les pages d'un compte utilisateur (/app/*). Chaque entrée fait
 * défiler la page /admin jusqu'à la section correspondante.
 */
const adminItems = [
  { id: "vue-ensemble", label: "Vue d'ensemble", icon: "layout-dashboard" },
  { id: "demandes", label: "Demandes de formule", icon: "mail" },
  { id: "avis", label: "Avis des testeurs", icon: "message-circle" },
  { id: "comptes", label: "Comptes", icon: "users" },
  { id: "cout-ia", label: "Coût IA", icon: "sparkles" },
  { id: "statistiques", label: "Statistiques", icon: "bar-chart-2" },
];

/** Hauteur de l'en-tête collant, pour que la section ne passe pas dessous. */
const HEADER_OFFSET = 96;

/**
 * window.scrollTo plutôt que scrollIntoView : <main> (overflow-x-hidden) est
 * aussi un conteneur de défilement vertical, et Chromium bloque alors le
 * scrollIntoView « smooth ». Lancé après la fermeture du tiroir mobile.
 */
function scrollToSection(id: string) {
  window.setTimeout(() => {
    const el = document.getElementById(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, 50);
}

function AdminSidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { data: profile } = useProfile();
  const { user, signOut } = useAuth();
  const displayName = profile?.nom || user?.email || "";
  const initial = displayName.charAt(0).toUpperCase();

  return (
    <>
      <div className="flex items-center gap-3 mb-2 px-2">
        <img src={logoIcon} alt="Iwadu Cash" className="w-9 h-9" />
        <span className="font-headings font-semibold text-lg text-foreground tracking-tight">Iwadu Cash</span>
      </div>
      <p className="px-2 mb-8 text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#7C3AED" }}>
        Administration
      </p>

      <nav className="flex flex-col gap-1 flex-1" aria-label="Administration">
        {adminItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onNavigate?.();
              scrollToSection(item.id);
            }}
            className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium text-left text-foreground opacity-70 hover:opacity-100"
            style={{ border: "1px solid transparent" }}
          >
            <Icon i={item.icon} size={17} style={{ color: "#7C3AED" }} />
            <span className="flex-1">{item.label}</span>
          </button>
        ))}
      </nav>

      <button
        type="button"
        onClick={() => signOut()}
        className="flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium mt-2"
        style={{ background: "rgba(239,68,68,0.08)", border: "1px solid rgba(239,68,68,0.2)", color: "#EF4444" }}
      >
        <Icon i="log-out" size={16} />
        <span>Déconnexion</span>
      </button>

      <div
        className="flex items-center gap-3 mt-4 p-3 rounded-lg"
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.55)",
          border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)",
        }}
      >
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0"
          style={{ background: "linear-gradient(135deg, #7C3AED, #4F46E5)" }}
        >
          {initial}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold text-foreground leading-tight truncate">{displayName}</p>
          <p className="text-xs" style={{ color: "#7C3AED" }}>Administrateur</p>
        </div>
      </div>
    </>
  );
}

interface AdminSidebarProps {
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function AdminSidebar({ mobileOpen = false, onCloseMobile }: AdminSidebarProps) {
  useEscapeKey(() => onCloseMobile?.());

  return (
    <>
      <aside
        className="hidden flex-col py-8 px-5 md:flex sticky top-0 h-screen"
        style={{
          width: "240px",
          minWidth: "240px",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.62)",
          backdropFilter: "blur(40px)",
          WebkitBackdropFilter: "blur(40px)",
          borderRight: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.72)",
        }}
      >
        <AdminSidebarContent />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) */}
          <div className="absolute inset-0 bg-black/40" onClick={onCloseMobile} />
          <aside
            className="relative flex flex-col py-8 px-5 h-full"
            style={{
              width: "80%",
              maxWidth: "280px",
              background: "rgba(245,246,250,0.98)",
              backdropFilter: "blur(40px)",
              borderRight: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.72)",
            }}
          >
            <button
              type="button"
              aria-label="Fermer le menu"
              onClick={onCloseMobile}
              className="absolute top-6 right-5 w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)" }}
            >
              <Icon i="x" size={16} />
            </button>
            <AdminSidebarContent onNavigate={onCloseMobile} />
          </aside>
        </div>
      )}
    </>
  );
}
