import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { clsx } from "clsx";
import { Icon } from "@/components/ui/Icon";
import { surfaceStyle, type SurfaceSolid, type SurfaceTone } from "@/lib/ui/surfaces";

interface DashboardCardProps {
  title?: string;
  subtitle?: string;
  action?: { label: string; to: string };
  headerRight?: ReactNode;
  /** Rang d'apparition (0, 1, 2…) pour l'animation échelonnée. */
  order?: number;
  className?: string;
  /** Verre teinté (bonne nouvelle, info secondaire). */
  tone?: SurfaceTone;
  /** Fond plein vif : ce qui demande une action. */
  solid?: SurfaceSolid;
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
  tone,
  solid,
  children,
}: DashboardCardProps) {
  return (
    <section
      className={clsx("animate-dash-rise rounded-lg p-5 sm:p-6 min-w-0", className)}
      style={{ ...surfaceStyle({ tone, solid }), animationDelay: `${order * 70}ms` }}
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
              style={{ color: solid ? "#ffffff" : "var(--color-primary)" }}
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
