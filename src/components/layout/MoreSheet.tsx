import { NavLink } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { moreSheetItems, upgradeLink } from "@/components/layout/navConfig";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useBetaTest } from "@/hooks/useBetaTest";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { attentionStyle } from "@/lib/ui/surfaces";

/** Panneau du bas « Plus » : les pages qui ne tiennent pas dans la barre mobile. */
export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut } = useAuth();
  const { data: profile } = useProfile();
  const { data: beta } = useBetaTest();
  useEscapeKey(onClose);
  if (!open) return null;
  const upgrade = upgradeLink({ betaActive: !!beta?.active, plan: profile?.plan });

  return (
    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Plus de pages">
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-3xl px-4 pt-3"
        style={{
          paddingBottom: "calc(16px + env(safe-area-inset-bottom))",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.96)",
          backdropFilter: "blur(32px)",
          WebkitBackdropFilter: "blur(32px)",
          boxShadow: "0 -12px 40px rgba(0,0,0,0.18)",
        }}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-black/15" />
        <div className="grid grid-cols-3 gap-2">
          {moreSheetItems().map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className="flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-xs font-medium text-foreground"
              style={({ isActive }) => ({
                background: isActive
                  ? "color-mix(in srgb, var(--color-primary) 14%, transparent)"
                  : "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
                border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)",
              })}
            >
              <Icon i={item.icon} size={22} style={{ color: "var(--color-primary)" }} />
              {item.label}
            </NavLink>
          ))}
        </div>
        {upgrade && (
          <NavLink
            to={upgrade.to}
            onClick={onClose}
            className={`relative mt-3 flex items-center justify-center gap-2 overflow-hidden rounded-xl px-3 py-3 text-sm font-semibold${upgrade.tone === "beta" ? "" : " text-white"}`}
            style={
              upgrade.tone === "beta"
                ? attentionStyle({ strong: true })
                : { background: "linear-gradient(135deg, #7C3AED, #4F46E5)" }
            }
          >
            <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />
            <Icon i={upgrade.icon} size={16} className="relative" />
            <span className="relative">{upgrade.label}</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={() => signOut()}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold"
          style={{ color: "#B91C1C", background: "rgba(220,38,38,0.08)" }}
        >
          <Icon i="log-out" size={16} />
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
