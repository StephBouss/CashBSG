import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { clsx } from "clsx";
import { Icon } from "@/components/ui/Icon";

interface DashboardCardProps {
  title?: string;
  subtitle?: string;
  action?: { label: string; to: string };
  headerRight?: ReactNode;
  /** Rang d'apparition (0, 1, 2…) pour l'animation échelonnée. */
  order?: number;
  className?: string;
  children: ReactNode;
}

/** Carte sobre et homogène du tableau de bord : même fond, même rythme. */
export function DashboardCard({
  title,
  subtitle,
  action,
  headerRight,
  order = 0,
  className,
  children,
}: DashboardCardProps) {
  return (
    <section
      className={clsx("animate-dash-rise rounded-lg border p-5 sm:p-6 min-w-0 backdrop-blur-glass", className)}
      style={{
        animationDelay: `${order * 70}ms`,
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.62)",
        borderColor: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)",
        boxShadow: "0 1px 2px rgba(20,20,40,0.04), 0 8px 24px rgba(20,20,60,0.05)",
      }}
    >
      {(title || action || headerRight) && (
        <header className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold text-foreground">{title}</h2>}
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          {headerRight}
          {action && (
            <Link
              to={action.to}
              className="inline-flex flex-shrink-0 items-center gap-0.5 text-xs font-medium rounded-md px-1.5 py-1 -mr-1.5 transition-colors hover:bg-black/5"
              style={{ color: "var(--color-primary)" }}
            >
              {action.label}
              <Icon i="chevron-right" size={14} />
            </Link>
          )}
        </header>
      )}
      {children}
    </section>
  );
}
