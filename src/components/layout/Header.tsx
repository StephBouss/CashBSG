import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/hooks/useAuth";
import { useLocalDateTime } from "@/hooks/useLocalDateTime";
import { useNotifications, useMarkAllNotificationsRead, useMarkNotificationRead } from "@/hooks/useNotifications";
import { useEscapeKey } from "@/hooks/useEscapeKey";

const notifTimeFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function firstName(name: string | null | undefined, email: string | null | undefined) {
  if (name) return name.split(" ")[0];
  if (email) return email.split("@")[0];
  return "";
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

interface HeaderProps {
  /** Espace admin uniquement : ouvre son menu mobile. Dans l'app, la barre du bas le remplace. */
  onOpenMenu?: () => void;
  /** Masquées dans l'espace admin : les notifications concernent un compte utilisateur. */
  showNotifications?: boolean;
}

export function Header({ onOpenMenu, showNotifications = true }: HeaderProps) {
  const { data: profile } = useProfile();
  const { user, signOut } = useAuth();
  const displayName = profile?.nom || user?.email || "";
  const initial = displayName.charAt(0).toUpperCase();
  const { salutation, formattedDate, formattedTime } = useLocalDateTime(profile?.pays);
  const { data: notifications = [] } = useNotifications();
  const markAllRead = useMarkAllNotificationsRead();
  const markRead = useMarkNotificationRead();
  const [notifOpen, setNotifOpen] = useState(false);
  useEscapeKey(() => setNotifOpen(false));
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <div
      className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 md:px-8 py-4"
      style={{
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.55)",
        backdropFilter: "blur(32px)",
        WebkitBackdropFilter: "blur(32px)",
        borderBottom: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.72)",
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        {/* Menu mobile (espace admin) */}
        {onOpenMenu && (
        <button
          type="button"
          aria-label="Ouvrir le menu"
          onClick={onOpenMenu}
          className="flex md:hidden items-center justify-center w-11 h-11 rounded-lg flex-shrink-0"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)" }}
        >
          <Icon i="menu" size={16} />
        </button>
        )}

        {/* Greeting */}
        <div className="min-w-0">
          <h2 className="text-base md:text-xl font-headings font-semibold text-foreground truncate">
            {salutation} {firstName(profile?.prenom || profile?.nom, user?.email)} <span>👋</span>
          </h2>
          <p className="hidden sm:block text-sm text-muted-foreground mt-0.5 truncate">
            {capitalize(formattedDate)} · {formattedTime}
          </p>
        </div>
      </div>

      {/* Right side */}
      <div className="flex items-center gap-3 md:gap-4 flex-shrink-0">
        {/* Notification */}
        <div className={showNotifications ? "relative" : "hidden"}>
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative w-11 h-11 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center"
            style={{
              background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)",
              border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)",
            }}
          >
            <Icon i="bell" size={16} />
            {unreadCount > 0 && (
              <span
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                style={{ background: "#EF4444" }}
              >
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <>
              {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) */}
              <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
              <div
                // Mobile : panneau fixe sur toute la largeur (marges de 8 px) pour
                // ne jamais déborder ; à partir de sm, ancré sous la cloche.
                className="fixed left-2 right-2 top-16 z-50 rounded-xl overflow-hidden sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:w-80"
                style={{
                  background: "color-mix(in srgb, var(--color-background) 97%, transparent)",
                  backdropFilter: "blur(40px)",
                  border: "1px solid var(--divider)",
                  boxShadow: "0 16px 48px rgba(0,0,0,0.18)",
                }}
              >
                <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: "var(--divider)" }}>
                  <p className="text-sm font-semibold text-foreground">Notifications</p>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => markAllRead.mutate()}
                      className="text-xs font-medium min-h-[44px] sm:min-h-0"
                      style={{ color: "var(--accent-text)" }}
                    >
                      Tout marquer comme lu
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="text-xs px-4 py-6 text-center text-muted-foreground">
                      Aucune notification.
                    </p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => !n.read && markRead.mutate(n.id)}
                        className="w-full text-left px-4 py-3 border-b"
                        style={{
                          borderColor: "var(--divider)",
                          background: n.read ? "transparent" : "color-mix(in srgb, var(--color-primary) 10%, transparent)",
                        }}
                      >
                        <p className="text-xs font-semibold text-foreground">{n.title}</p>
                        <p className="text-xs mt-0.5 text-muted-foreground">{n.message}</p>
                        <p className="text-[10px] mt-1 text-muted-foreground">
                          {notifTimeFormatter.format(new Date(n.createdAt))}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Avatar */}
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0"
          style={{
            background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))",
            border: "2px solid rgba(16,185,129,0.5)",
          }}
        >
          {initial}
        </div>

        {/* Déconnexion */}
        <button
          type="button"
          onClick={() => signOut()}
          title="Déconnexion"
          aria-label="Déconnexion"
          // Dans l'app, sur mobile, la déconnexion est dans le panneau « Plus ».
          className={`${onOpenMenu ? "flex" : "hidden md:flex"} w-11 h-11 rounded-lg items-center justify-center flex-shrink-0`}
          style={{
            background: "rgba(239,68,68,0.1)",
            border: "1px solid rgba(239,68,68,0.25)",
          }}
        >
          <Icon i="log-out" size={16} style={{ color: "#EF4444" }} />
        </button>
      </div>
    </div>
  );
}
