import { lazy, Suspense } from "react";
import StreakCard from "@/components/games/StreakCard";
import WeeklyGuessCard from "@/components/games/WeeklyGuessCard";
import { useWeeklyGuess } from "@/hooks/useWeeklyGuess";
import { useStreak } from "@/hooks/useGamification";
import { useSpendingChallenge } from "@/hooks/useGrowth";
import { useGuidedTour } from "@/hooks/useGuidedTour";
// Même calcul que la carte du défi (jour 1 = lancement, heure de Libreville).
import { challengeDay } from "../../../supabase/functions/_shared/aiCost.ts";

const GuidedTour = lazy(() => import("@/components/tour/GuidedTour"));

/**
 * Jeux du tableau de bord (chargés à la demande) : carte de la série et
 * parcours guidé. Affichés seulement si les jeux sont actifs et
 * l'onboarding terminé (vérifié par DashboardPage).
 */
export default function DashboardGames() {
  const { data: streak, isSuccess } = useStreak();
  const { data: challenge, isSuccess: challengeLoaded } = useSpendingChallenge();
  // Le parcours attend aussi la carte du jeu de la semaine (étape mise en avant si elle est là).
  const { isFetched: guessLoaded } = useWeeklyGuess();
  const challengeRunning =
    !!challenge && challenge.status === "active" && challengeDay(challenge.startDate, new Date()) < 7;
  const { tour, finalKind, end } = useGuidedTour({ todayDone: !!streak?.todayDone, ready: isSuccess && challengeLoaded && guessLoaded });

  return (
    <>
      <StreakCard compact={challengeRunning} />
      <WeeklyGuessCard />
      {tour && (
        <Suspense fallback={null}>
          <GuidedTour steps={tour.steps} finalKind={finalKind} onEnd={end} />
        </Suspense>
      )}
    </>
  );
}
