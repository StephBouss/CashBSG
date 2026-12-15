import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { formatMontant } from "@/lib/formatters";
import { goalProgressPct } from "@/lib/goalsProgress";
import type { Goal } from "@/types/budget";
import { DashboardCard } from "./DashboardCard";

interface GoalsWidgetProps {
  goals: Goal[];
  devise: string;
  order?: number;
}

export function GoalsWidget({ goals, devise, order = 3 }: GoalsWidgetProps) {
  const top = [...goals]
    .sort((a, b) => goalProgressPct(b.montantEpargne, b.montantCible) - goalProgressPct(a.montantEpargne, a.montantCible))
    .slice(0, 3);

  return (
    <DashboardCard
      title="Objectifs"
      action={top.length > 0 ? { label: "Tout voir", to: "/app/objectifs" } : undefined}
      order={order}
    >
      {top.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-muted-foreground">
            Un projet en tête ? Fixez un objectif et suivez votre progression mois après mois.
          </p>
          <Link
            to="/app/objectifs"
            className="inline-flex items-center gap-1.5 text-xs font-semibold"
            style={{ color: "var(--color-primary)" }}
          >
            <Icon i="target" size={14} />
            Créer un objectif
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {top.map((g, i) => {
            const pct = goalProgressPct(g.montantEpargne, g.montantCible);
            return (
              <li key={g.id}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="text-base leading-none" aria-hidden="true">
                      {g.icone}
                    </span>
                    <span className="truncate text-sm font-medium text-foreground">{g.label}</span>
                  </span>
                  <span className="flex-shrink-0 text-xs font-semibold text-foreground tabular-nums">
                    {Math.min(pct, 100)} %
                  </span>
                </div>
                <div
                  className="mt-1.5 h-1.5 overflow-hidden rounded-full"
                  style={{ background: "rgba(var(--ink-r),var(--ink-g),var(--ink-b),0.07)" }}
                >
                  <div
                    className="animate-dash-grow h-full rounded-full"
                    style={{ width: `${Math.min(pct, 100)}%`, background: g.couleur, animationDelay: `${i * 80}ms` }}
                  />
                </div>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  {formatMontant(g.montantEpargne, devise)} sur {formatMontant(g.montantCible, devise)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCard>
  );
}
