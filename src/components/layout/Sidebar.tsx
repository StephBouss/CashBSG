import { NavLink } from "react-router-dom";
import { clsx } from "clsx";
import { Icon } from "@/components/ui/Icon";
import { NAV_ITEMS, upgradeLink } from "@/components/layout/navConfig";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/hooks/useAuth";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";
import { useBetaTest } from "@/hooks/useBetaTest";
import logoIcon from "@/assets/logo-icon.svg";

/**
 * Barre latérale (tablette et ordinateur). Sur mobile, la navigation passe
 * par la barre du bas (BottomTabBar) et le panneau « Plus » (MoreSheet).
 */
export function Sidebar() {
  const { data: profile } = useProfile();
  const { user } = useAuth();
  const onboarding = useOnboardingStatus();
  const { data: beta } = useBetaTest();

  const displayName = profile?.nom || user?.email || "";
  const initial = displayName.charAt(0).toUpperCase();
  const lockedOn = !onboarding.loading && !onboarding.isComplete ? ["/app/conseiller-ia"] : [];
  const upgrade = upgradeLink({ betaActive: !!beta?.active, plan: profile?.plan });

  return (
    <aside
      className="sticky top-0 hidden h-screen flex-col px-5 py-8 md:flex"
      style={{
        width: "240px",
        minWidth: "240px",
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.55)",
        backdropFilter: "blur(32px)",
        WebkitBackdropFilter: "blur(32px)",
        borderRight: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)",
      }}
    >
      {/* Logo */}
      <div className="mb-10 flex items-center gap-3 px-2">
        <img src={logoIcon} alt="Iwadu Cash" className="h-9 w-9" />
        <span className="font-headings text-lg font-semibold tracking-tight text-foreground">Iwadu Cash</span>
      </div>

      {/* Pages */}
      <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const action = item.highlight === "action";
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  "relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-medium transition-opacity",
                  action ? "font-semibold text-white" : isActive ? "font-semibold" : "text-foreground opacity-70 hover:opacity-100"
                )
              }
              style={({ isActive }) =>
                action
                  ? {
                      background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
                      boxShadow: isActive
                        ? "0 0 0 2px rgba(255,255,255,0.9), 0 4px 12px rgba(194,65,12,0.28)"
                        : "0 4px 12px rgba(194,65,12,0.22)",
                    }
                  : isActive
                    ? {
                        background: "color-mix(in srgb, var(--color-primary) 14%, transparent)",
                        border: "1px solid color-mix(in srgb, var(--color-primary) 28%, transparent)",
                        color: "var(--color-primary-dark)",
                      }
                    : { border: "1px solid transparent" }
              }
            >
              {action && <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />}
              <Icon i={item.icon} size={17} className="relative" />
              <span className="relative flex-1">{item.label}</span>
              {lockedOn.includes(item.to) && <Icon i="lock" size={13} className="relative flex-shrink-0 opacity-60" />}
            </NavLink>
          );
        })}
      </nav>

      {upgrade && (
        <NavLink
          to={upgrade.to}
          className="relative mt-2 flex items-center justify-center gap-2 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition-transform duration-200 hover:scale-[1.03] active:scale-95"
          style={
            upgrade.tone === "beta"
              ? {
                  background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
                  boxShadow: "0 8px 24px rgba(194,65,12,0.3)",
                }
              : { background: "linear-gradient(135deg, #7C3AED, #4F46E5)", boxShadow: "0 8px 24px rgba(124,58,237,0.3)" }
          }
        >
          <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />
          <Icon i={upgrade.icon} size={16} className="relative" />
          <span className="relative">{upgrade.label}</span>
        </NavLink>
      )}

      {/* Profil */}
      <NavLink
        to="/app/parametres"
        className="mt-6 flex items-center gap-3 rounded-xl p-3"
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)",
          border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
        }}
      >
        <div
          className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))" }}
        >
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold leading-tight text-foreground">{displayName}</p>
          <p className="text-xs text-muted-foreground">Membre</p>
        </div>
        <Icon i="chevron-right" size={14} />
      </NavLink>
    </aside>
  );
}
