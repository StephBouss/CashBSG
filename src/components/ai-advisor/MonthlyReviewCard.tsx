import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { GlassCard } from "@/components/ui/GlassCard";
import { useMonthlyReview } from "@/hooks/useAiUsage";
import { useProfile } from "@/hooks/useProfile";
import { effectivePlan } from "@/lib/plan";

/**
 * Bilan Iwadu du dernier mois complet : offert chaque mois sur toutes les
 * formules, il ne consomme pas le quota de questions. Replié par défaut sur
 * mobile pour laisser la place à la conversation.
 */
export function MonthlyReviewCard() {
  const { data: profile } = useProfile();
  const { data, isLoading, isError, error, refetch } = useMonthlyReview();
  const [open, setOpen] = useState(true);
  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";

  if (data?.status === "empty") return null;

  const title = data?.periodLabel ? `Votre Bilan Iwadu — ${data.periodLabel}` : "Votre Bilan Iwadu";

  return (
    <GlassCard className="p-4 sm:p-5 mb-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Icon i="sparkles" size={16} style={{ color: "var(--color-primary)" }} />
          <span className="text-sm font-semibold text-foreground truncate">{title}</span>
        </span>
        <Icon
          i="chevron-down"
          size={16}
          className="flex-shrink-0 transition-transform"
          style={{ transform: open ? "rotate(180deg)" : undefined }}
        />
      </button>

      {open && (
        <div className="mt-3">
          {(isLoading || data?.status === "pending") && (
            <p className="text-sm text-muted-foreground">Iwadu prépare le bilan de votre mois…</p>
          )}
          {isError && (
            <p className="text-sm text-danger">
              {(error as Error).message}{" "}
              <button type="button" onClick={() => refetch()} className="underline font-medium">
                Réessayer
              </button>
            </p>
          )}
          {data?.status === "ready" && data.content && (
            <>
              <p className="text-sm leading-relaxed text-foreground" style={{ whiteSpace: "pre-wrap" }}>
                {data.content}
              </p>
              <p className="text-xs text-muted-foreground mt-3">
                Offert chaque mois, ce bilan ne compte pas dans vos questions.
              </p>
              {plan === "free" && (
                <Link
                  to="/app/mise-a-niveau"
                  className="inline-flex items-center gap-1.5 mt-3 px-4 py-2 rounded-lg text-xs font-semibold text-white"
                  style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
                >
                  <Icon i="target" size={14} className="text-white" />
                  Découvrir la formule Essentiel
                </Link>
              )}
            </>
          )}
        </div>
      )}
    </GlassCard>
  );
}
