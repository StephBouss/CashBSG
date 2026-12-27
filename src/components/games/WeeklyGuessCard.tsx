import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { guessResultSeen, useWeeklyGuess } from "@/hooks/useWeeklyGuess";

const WeeklyGuessSheet = lazy(() => import("@/components/games/WeeklyGuessSheet"));

/**
 * Carte « Devinez votre semaine » du tableau de bord : visible seulement
 * quand le jeu est ouvert et jouable, puis jusqu'à ce que le résultat soit vu.
 */
export default function WeeklyGuessCard() {
  const { data: state } = useWeeklyGuess();
  const [open, setOpen] = useState(false);
  const [, rerender] = useState(0);
  if (!state || (state.status !== "question" && state.status !== "answered")) return null;
  if (state.status === "answered" && guessResultSeen(state.weekStart) && !open) return null;

  return (
    <>
      <GlassCard className="mb-5" style={{ padding: "10px 12px" }} data-tour="weekly-guess" aria-label="Devinez votre semaine">
        <div className="flex items-center gap-2">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full"
            style={{ background: "color-mix(in srgb, var(--color-primary) 14%, transparent)" }}
          >
            <Icon i="help-circle" size={20} style={{ color: "var(--color-primary)" }} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">Devinez votre semaine</p>
            <p className="truncate text-xs text-muted-foreground">
              {state.status === "question" ? "Votre question est prête." : `Votre résultat : ${state.label}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex min-h-11 flex-shrink-0 items-center rounded-lg px-4 text-xs font-semibold text-white"
            style={{ background: "var(--primary-gradient)" }}
          >
            {state.status === "question" ? "Jouer" : "Voir"}
          </button>
          <Link
            to="/app/jeux#devinez"
            aria-label="Comprendre ce jeu"
            className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground"
          >
            <Icon i="help-circle" size={18} />
          </Link>
        </div>
      </GlassCard>
      {open && (
        <Suspense fallback={null}>
          <WeeklyGuessSheet
            state={state}
            onClose={() => {
              setOpen(false);
              rerender((n) => n + 1);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
