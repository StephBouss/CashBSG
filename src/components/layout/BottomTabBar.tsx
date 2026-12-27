import { NavLink } from "react-router-dom";
import { clsx } from "clsx";
import { Icon } from "@/components/ui/Icon";
import { MOBILE_TABS, type NavItem } from "@/components/layout/navConfig";
import { highlightStyle } from "@/lib/ui/surfaces";

function Tab({ item }: { item: NavItem }) {
  const action = item.highlight === "action";
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        clsx(
          "relative flex min-w-[56px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl px-2 py-1.5 text-[11px] font-medium",
          action ? "font-semibold" : isActive ? "font-semibold" : "text-muted-foreground"
        )
      }
      style={({ isActive }) =>
        action
          ? {
              ...highlightStyle({ strong: true }),
              ...(isActive ? { boxShadow: "0 0 0 2px var(--highlight-border)" } : {}),
            }
          : isActive
            ? { color: "var(--color-primary-dark)" }
            : undefined
      }
    >
      {action && <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />}
      <Icon i={item.icon} size={20} className="relative" style={action ? { color: "var(--color-primary-dark)" } : undefined} />
      <span className="relative">{item.label}</span>
    </NavLink>
  );
}

/** Navigation mobile (< md) : barre flottante en verre, à portée de pouce. */
export function BottomTabBar({ onAdd, onMore }: { onAdd: () => void; onMore: () => void }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-2 z-40 flex items-center justify-around rounded-2xl px-1 py-1.5 md:hidden"
      style={{
        bottom: "calc(8px + env(safe-area-inset-bottom))",
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.82)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)",
        boxShadow: "0 10px 30px rgba(60,60,100,0.18)",
      }}
    >
      {MOBILE_TABS.left.map((item) => (
        <Tab key={item.to} item={item} />
      ))}
      <button
        type="button"
        onClick={onAdd}
        aria-label="Ajouter une opération"
        data-tour="add"
        className="-my-3 flex h-14 w-14 flex-shrink-0 -translate-y-3 items-center justify-center rounded-full text-white transition-transform active:scale-95"
        style={{
          background: "var(--primary-gradient)",
          border: "3px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),1)",
          boxShadow: "0 10px 24px rgba(4,120,87,0.4)",
        }}
      >
        <Icon i="plus" size={26} />
      </button>
      {MOBILE_TABS.right.map((item) => (
        <Tab key={item.to} item={item} />
      ))}
      <button
        type="button"
        onClick={onMore}
        className="flex min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
      >
        <Icon i="layout-grid" size={20} />
        <span>Plus</span>
      </button>
    </nav>
  );
}
