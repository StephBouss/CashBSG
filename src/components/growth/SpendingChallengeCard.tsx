import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";
import { useProfile } from "@/hooks/useProfile";
import { AiConsentCard } from "@/components/ai-advisor/AiConsentCard";
// Même calcul que l'Edge Function (jour 1 = lancement, heure de Libreville).
import { challengeDay } from "../../../supabase/functions/_shared/aiCost.ts";
import {
  useChallengeReview,
  useSpendingChallenge,
  useStartSpendingChallenge,
} from "@/hooks/useGrowth";
import { useTrackedExpenses } from "@/hooks/useExpenseTracker";
import { challengeSegments, type ChallengeDayState } from "@/lib/challengeProgress";
import { useGamificationSwitch } from "@/hooks/useGamification";

/** Bouton « ? » vers la fiche du défi (seulement si les jeux sont ouverts). */
function ChallengeHelp() {
  const { data: gamesOn } = useGamificationSwitch();
  if (!gamesOn) return null;
  return (
    <Link
      to="/app/jeux#defi-7-jours"
      aria-label="Comprendre ce jeu"
      className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground"
    >
      <Icon i="help-circle" size={18} />
    </Link>
  );
}

const DISMISS_KEY = "iwadu_challenge_dismissed";

function readDismissed(): string | null {
  try {
    return window.localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
}

function dismiss(value: string) {
  try {
    window.localStorage.setItem(DISMISS_KEY, value);
  } catch {
    // ignoré
  }
}

// Sur verre teinté vert : bouton vert plein, comme les autres actions.
const onActionButton = {
  background: "var(--primary-gradient)",
  color: "#ffffff",
  boxShadow: "0 6px 16px rgba(4,120,87,0.25)",
};

/** Segment du défi : la forme et la couleur distinguent les trois états. */
function segmentStyle(state: ChallengeDayState): CSSProperties {
  if (state === "note") return { background: "var(--color-primary)" };
  if (state === "manque")
    return {
      background:
        "repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-foreground) 30%, transparent) 0 3px, transparent 3px 6px)",
    };
  return { background: "transparent", border: "1px dashed color-mix(in srgb, var(--color-foreground) 35%, transparent)" };
}

const SEGMENT_LABEL: Record<ChallengeDayState, string> = {
  note: "noté",
  manque: "passé sans note",
  avenir: "à venir",
};

const primaryButton = {
  background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))",
};

/**
 * Défi « 7 jours : où part mon argent ? » : proposé une fois l'onboarding
 * terminé, suivi jour par jour, puis bilan Iwadu au jour 7 (hors quota).
 */
export function SpendingChallengeCard() {
  const onboarding = useOnboardingStatus();
  const { data: challenge, isLoading } = useSpendingChallenge();
  const start = useStartSpendingChallenge();
  const [dismissed, setDismissed] = useState(readDismissed);
  const { data: profile } = useProfile();
  const aiConsent = !!profile?.aiConsentAt;
  const { data: tracked = [] } = useTrackedExpenses();

  const day = challenge ? challengeDay(challenge.startDate, new Date()) : 0;
  const reviewDue = !!challenge && (day >= 7 || challenge.status === "completed");
  const review = useChallengeReview(aiConsent && reviewDue && dismissed !== `review-${challenge?.startDate}`);

  if (onboarding.loading || !onboarding.isComplete || isLoading) return null;

  // 1) Invitation
  if (!challenge) {
    if (dismissed === "invite") return null;
    return (
      <GlassCard solid="action" shine className="p-4 sm:p-5 mb-5">
        <div className="flex items-start gap-3">
          <div
            className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full"
            style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid var(--highlight-border)" }}
          >
            <Icon i="target" size={18} style={{ color: "var(--color-primary-dark)" }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-foreground">Défi 7 jours : où part mon argent ?</p>
              <span className="-mr-2 -mt-3"><ChallengeHelp /></span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Pendant 7 jours, notez chaque dépense dans le tracker, même les petites. Un rappel vous attend chaque
              soir dans vos notifications. Le 7e jour, Iwadu vous révèle vos principaux postes de dépenses, offert.
            </p>
            {start.isError && (
              <p className="text-xs font-semibold mt-2">{(start.error as Error).message}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <button
                type="button"
                onClick={() => start.mutate()}
                disabled={start.isPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold disabled:opacity-60"
                style={onActionButton}
              >
                <Icon i="rocket" size={14} />
                {start.isPending ? "Lancement…" : "Relever le défi"}
              </button>
              <button
                type="button"
                onClick={() => {
                  dismiss("invite");
                  setDismissed("invite");
                }}
                className="px-3 py-2 rounded-lg text-xs font-medium text-muted-foreground hover:bg-white/30"
              >
                Plus tard
              </button>
            </div>
          </div>
        </div>
      </GlassCard>
    );
  }

  // 2) Défi en cours (jours 1 à 6)
  if (!reviewDue) {
    const current = Math.max(1, Math.min(day, 7));
    const { days, noted } = challengeSegments(
      challenge.startDate,
      new Date(),
      tracked.map((t) => t.createdAt)
    );
    return (
      <GlassCard solid="action" shine className="p-4 sm:p-5 mb-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center text-sm font-semibold text-foreground">
            Défi 7 jours — jour {current}/7
            <ChallengeHelp />
          </p>
          <Link
            to="/app/tracker"
            className="inline-flex flex-shrink-0 items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold"
            style={onActionButton}
          >
            <Icon i="plus" size={14} />
            Noter une dépense
          </Link>
        </div>
        <ol
          className="mt-3 flex gap-1"
          aria-label={`Jours du défi : ${days.map((d, i) => `jour ${i + 1} ${SEGMENT_LABEL[d]}`).join(", ")}`}
        >
          {days.map((state, i) => (
            <li key={i} className={`flex-1 rounded-full ${state === "note" ? "h-2" : "h-1.5 self-center"}`} style={segmentStyle(state)} />
          ))}
        </ol>
        <p className="text-xs font-medium text-foreground mt-2">
          {noted} jour{noted > 1 ? "s" : ""} noté{noted > 1 ? "s" : ""} sur 7
        </p>
        <p className="text-xs text-muted-foreground mt-0.5">
          Encore {7 - current} jour{7 - current > 1 ? "s" : ""} avant votre bilan « Où part mon argent ? ».
        </p>
      </GlassCard>
    );
  }

  // 3) Bilan du jour 7
  if (dismissed === `review-${challenge.startDate}`) return null;
  // Le bilan passe par l'assistant IA : il attend le consentement exprès.
  if (profile && !aiConsent) {
    return (
      <div className="mb-5">
        <AiConsentCard compact />
      </div>
    );
  }
  const data = review.data;
  if (data?.status === "none" || data?.status === "not_ready") return null;

  return (
    <GlassCard className="p-4 sm:p-5 mb-5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 min-w-0">
          <Icon i="sparkles" size={16} style={{ color: "var(--color-primary)" }} />
          <span className="text-sm font-semibold text-foreground truncate">Défi 7 jours : votre bilan</span>
        </span>
        {(data?.status === "ready" || data?.status === "empty") && (
          <button
            type="button"
            aria-label="Masquer le bilan du défi"
            onClick={() => {
              dismiss(`review-${challenge.startDate}`);
              setDismissed(`review-${challenge.startDate}`);
            }}
            className="p-1 rounded text-muted-foreground"
          >
            <Icon i="x" size={16} />
          </button>
        )}
      </div>
      <div className="mt-3">
        {(review.isLoading || data?.status === "pending") && (
          <p className="text-sm text-muted-foreground">Iwadu analyse vos 7 jours de dépenses…</p>
        )}
        {review.isError && (
          <p className="text-sm text-danger">
            {(review.error as Error).message}{" "}
            <button type="button" onClick={() => review.refetch()} className="underline font-medium">
              Réessayer
            </button>
          </p>
        )}
        {data?.status === "empty" && (
          <p className="text-sm text-muted-foreground">
            Aucune dépense n&apos;a été notée dans le tracker pendant le défi.{" "}
            <Link to="/app/tracker" className="underline font-medium text-foreground">
              Ajoutez-en
            </Link>{" "}
            pour obtenir votre bilan.
          </p>
        )}
        {data?.status === "ready" && data.content && (
          <>
            <p className="text-sm leading-relaxed text-foreground" style={{ whiteSpace: "pre-wrap" }}>
              {data.content}
            </p>
            <p className="text-xs text-muted-foreground mt-3">Offert : ce bilan ne compte pas dans vos questions.</p>
            {data.upgradeUrl ? (
              <Link
                to={data.upgradeUrl}
                className="inline-flex items-center gap-1.5 mt-3 px-4 py-2 rounded-lg text-xs font-semibold text-white"
                style={primaryButton}
              >
                <Icon i="target" size={14} className="text-white" />
                Découvrir la formule Essentiel
              </Link>
            ) : (
              <Link
                to="/app/objectifs"
                className="inline-flex items-center gap-1.5 mt-3 px-4 py-2 rounded-lg text-xs font-semibold text-white"
                style={primaryButton}
              >
                <Icon i="target" size={14} className="text-white" />
                Fixer un objectif
              </Link>
            )}
          </>
        )}
      </div>
    </GlassCard>
  );
}
