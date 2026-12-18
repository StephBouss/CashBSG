import { lazy, Suspense } from "react";
import { Icon } from "@/components/ui/Icon";
import { PLAN_LABELS } from "@/lib/plan";
import type { AdminAiCosts as AdminAiCostsData } from "@/hooks/useAdminDashboard";
import type { Plan } from "@/types/budget";

const usd = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 });
const int = new Intl.NumberFormat("fr-FR");

// Coût réel par utilisateur face aux objectifs du plan (pilotage, lot 2).
const AiCostTargets = lazy(() => import("@/components/admin/pilotage/AiCostTargets"));

function planLabel(plan: string) {
  return PLAN_LABELS[plan as Plan] ?? plan;
}

/**
 * Coût DeepSeek du mois en cours (journal ai_usage) : total, moyenne par
 * utilisateur ayant consommé, détail par formule effective et 10 plus gros
 * consommateurs. Cartes empilées sur mobile, deux colonnes dès `lg`.
 */
export function AdminAiCosts({ costs }: { costs: AdminAiCostsData }) {
  const kpis = [
    { label: "Coût IA du mois", value: usd.format(costs.totalCostUsd) },
    { label: "Moyenne / utilisateur", value: usd.format(costs.avgCostPerUserUsd) },
    { label: "Appels IA", value: `${int.format(costs.calls)}` },
    { label: "Dont bilans", value: `${int.format(costs.reviews)}` },
  ];

  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <div className="flex items-center gap-2">
        <Icon i="sparkles" size={16} style={{ color: "var(--color-primary)" }} />
        <p className="text-sm font-semibold text-foreground">Coût IA (DeepSeek) — mois en cours</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-lg p-3" style={{ background: "rgba(16,185,129,0.06)" }}>
            <p className="text-xs text-muted-foreground">{k.label}</p>
            <p className="text-base font-semibold text-foreground mt-1 break-words">{k.value}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {costs.users} utilisateur{costs.users > 1 ? "s" : ""} ont utilisé l&apos;IA ce mois-ci. La moyenne porte sur eux
        seuls.
      </p>

      <Suspense fallback={null}>
        <AiCostTargets />
      </Suspense>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div>
          <p className="text-xs font-semibold text-foreground mb-2">Par formule</p>
          {costs.byPlan.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun appel IA ce mois-ci.</p>
          ) : (
            <ul className="space-y-2">
              {costs.byPlan.map((p) => (
                <li key={p.plan} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-foreground font-medium">
                    {planLabel(p.plan)}{" "}
                    <span className="text-muted-foreground font-normal">
                      · {p.users} util. · {p.calls} appels
                    </span>
                  </span>
                  <span className="text-right flex-shrink-0">
                    <span className="font-semibold text-foreground">{usd.format(p.costUsd)}</span>
                    <span className="block text-muted-foreground">{usd.format(p.avgCostPerUserUsd)} / util.</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="text-xs font-semibold text-foreground mb-2">10 plus gros consommateurs</p>
          {costs.topConsumers.length === 0 ? (
            <p className="text-xs text-muted-foreground">Aucun appel IA ce mois-ci.</p>
          ) : (
            <ol className="space-y-2">
              {costs.topConsumers.map((t, i) => (
                <li key={t.userId} className="flex items-center justify-between gap-3 text-xs">
                  <span className="min-w-0 truncate text-foreground">
                    <span className="text-muted-foreground mr-1.5">{i + 1}.</span>
                    {t.nom || t.email || t.userId.slice(0, 8)}
                    <span className="text-muted-foreground"> · {planLabel(t.plan)}</span>
                  </span>
                  <span className="text-right flex-shrink-0">
                    <span className="font-semibold text-foreground">{usd.format(t.costUsd)}</span>
                    <span className="block text-muted-foreground">
                      {t.calls} appels · {int.format(t.tokens)} tokens
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
