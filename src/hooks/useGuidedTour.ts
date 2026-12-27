import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGamesActive, useMarkTourSeen } from "@/hooks/useGamification";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";
import type { TourStep } from "@/lib/gamesGuide";
import { finalActions, shouldAutoStartTour, tourStepsToShow, tourVersionToSave, type TourMode } from "@/lib/tour";
import type { TourEnd } from "@/components/tour/GuidedTour";

/** Paramètre d'adresse posé par « Revoir le parcours guidé » : /app?parcours=1 */
export const TOUR_REPLAY_PARAM = "parcours";

const SAVE_FAILED_KEY = "iwadu_tour_save_failed";
const autoStartsKey = (version: number) => `iwadu_tour_auto_starts_v${version}`;

function readNumber(storage: () => Storage, key: string): number {
  try {
    return Number(storage().getItem(key) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function writeValue(storage: () => Storage, key: string, value: string) {
  try {
    storage().setItem(key, value);
  } catch {
    // stockage indisponible : sans effet
  }
}

/** Une autre fenêtre est-elle ouverte (profil, formule, paiement, saisie) ? */
function otherDialogOpen(): boolean {
  return Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"]')).some((d) => !d.closest("[data-guided-tour]"));
}

/**
 * Lancement du parcours guidé sur le tableau de bord : automatiquement une
 * fois (et une seule relance s'il a été interrompu), ou à la demande.
 */
export function useGuidedTour({ todayDone, ready }: { todayDone: boolean; ready: boolean }) {
  const { active, engagement } = useGamesActive();
  const onboarding = useOnboardingStatus();
  const markSeen = useMarkTourSeen();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [tour, setTour] = useState<{ mode: TourMode; steps: TourStep[] } | null>(null);
  const autoChecked = useRef(false);

  const replayAsked = params.get(TOUR_REPLAY_PARAM) === "1";

  // « Revoir le parcours guidé » : toujours tout.
  useEffect(() => {
    if (!replayAsked || !ready || !active) return;
    setParams(
      (p) => {
        p.delete(TOUR_REPLAY_PARAM);
        return p;
      },
      { replace: true },
    );
    setTour({ mode: "replay", steps: tourStepsToShow({ mode: "replay", seenVersion: 0, todayDone }) });
  }, [replayAsked, ready, active, todayDone, setParams]);

  // Lancement automatique, une fois par visite du tableau de bord.
  useEffect(() => {
    if (autoChecked.current || replayAsked || !ready || !engagement || onboarding.loading) return;
    const latest = tourVersionToSave(engagement.tourLatestVersion);
    // Laisse aux autres fenêtres le temps de s'ouvrir : elles passent d'abord.
    const timer = window.setTimeout(() => {
      autoChecked.current = true;
      const ok = shouldAutoStartTour({
        gamesActive: active,
        onboardingComplete: onboarding.isComplete,
        seenVersion: engagement.tourSeenVersion,
        serverLatest: engagement.tourLatestVersion,
        otherDialogOpen: otherDialogOpen(),
        saveFailedThisSession: readNumber(() => window.sessionStorage, SAVE_FAILED_KEY) > 0,
        autoStarts: readNumber(() => window.localStorage, autoStartsKey(latest)),
      });
      if (!ok) return;
      const steps = tourStepsToShow({ mode: "auto", seenVersion: engagement.tourSeenVersion, todayDone });
      if (steps.length === 0) return;
      writeValue(() => window.localStorage, autoStartsKey(latest), String(readNumber(() => window.localStorage, autoStartsKey(latest)) + 1));
      setTour({ mode: "auto", steps });
    }, 900);
    return () => window.clearTimeout(timer);
  }, [ready, replayAsked, engagement, onboarding.loading, onboarding.isComplete, active, todayDone]);

  const end = useCallback(
    (how: TourEnd) => {
      setTour(null);
      if (engagement && engagement.tourSeenVersion < tourVersionToSave(engagement.tourLatestVersion)) {
        markSeen.mutate(tourVersionToSave(engagement.tourLatestVersion), {
          onError: () => writeValue(() => window.sessionStorage, SAVE_FAILED_KEY, "1"),
        });
      }
      if (how === "first-expense") navigate("/app/tracker");
    },
    [engagement, markSeen, navigate],
  );

  return { tour, finalKind: finalActions(todayDone), end };
}
