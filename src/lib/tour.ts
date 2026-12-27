import { TOUR_STEPS, TOUR_VERSION, type TourStep } from "@/lib/gamesGuide";

/**
 * Parcours guidé : logique pure (quelles étapes, quand le lancer, où placer
 * la bulle). Le composant GuidedTour ne fait que l'afficher.
 */

export type TourMode = "auto" | "replay";

/**
 * Étapes à montrer :
 * - « Revoir le parcours » : tout ;
 * - lancement automatique : seulement les étapes plus récentes que la
 *   version déjà vue (un nouveau compte, à 0, voit donc tout) ;
 * - journée déjà suivie : l'étape « Rien dépensé » est retirée.
 */
export function tourStepsToShow(opts: {
  mode: TourMode;
  seenVersion: number;
  todayDone: boolean;
  steps?: readonly TourStep[];
}): TourStep[] {
  const steps = opts.steps ?? TOUR_STEPS;
  return steps
    .filter((s) => opts.mode === "replay" || s.version > opts.seenVersion)
    .filter((s) => !(opts.todayDone && s.hiddenWhenDayDone));
}

/** Un parcours interrompu sans réponse n'est reproposé qu'une fois. */
export const MAX_TOUR_AUTO_STARTS = 2;

/** Version à enregistrer : jamais au-delà de ce que le serveur connaît. */
export function tourVersionToSave(serverLatest: number): number {
  return Math.min(TOUR_VERSION, serverLatest);
}

export function shouldAutoStartTour(s: {
  gamesActive: boolean;
  onboardingComplete: boolean;
  seenVersion: number;
  serverLatest: number;
  /** Une autre fenêtre est ouverte (profil, formule, paiement, saisie). */
  otherDialogOpen: boolean;
  /** L'enregistrement a échoué pendant cette session. */
  saveFailedThisSession: boolean;
  /** Lancements automatiques déjà faits pour cette version (compteur local). */
  autoStarts: number;
}): boolean {
  if (!s.gamesActive || !s.onboardingComplete) return false;
  if (s.otherDialogOpen || s.saveFailedThisSession) return false;
  if (s.seenVersion >= tourVersionToSave(s.serverLatest)) return false;
  return s.autoStarts < MAX_TOUR_AUTO_STARTS;
}

/** Boutons de la dernière étape. */
export function finalActions(todayDone: boolean): "first-expense" | "finish" {
  return todayDone ? "finish" : "first-expense";
}

export interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/** Le premier élément réellement visible (certains existent en double, mobile et ordinateur). */
export function pickVisibleIndex(rects: readonly Box[]): number {
  return rects.findIndex((r) => r.width > 0 && r.height > 0);
}

export interface Viewport {
  width: number;
  height: number;
  /** Zone réservée en haut (encoche) et en bas (barre mobile, zone de sécurité). */
  insetTop: number;
  insetBottom: number;
}

const MARGIN = 8;
const GAP = 12;

/**
 * Position de la bulle : sous l'élément s'il y a la place, sinon au-dessus,
 * sinon au centre ; toujours entièrement dans l'écran et sans recouvrir
 * l'élément quand c'est possible.
 */
export function placeBubble(target: Box | null, bubble: { width: number; height: number }, vp: Viewport): { top: number; left: number } {
  const width = Math.min(bubble.width, vp.width - MARGIN * 2);
  const minTop = vp.insetTop + MARGIN;
  const maxTop = Math.max(minTop, vp.height - vp.insetBottom - MARGIN - bubble.height);
  const clampTop = (t: number) => Math.min(Math.max(t, minTop), maxTop);
  const clampLeft = (l: number) => Math.min(Math.max(l, MARGIN), vp.width - MARGIN - width);

  if (!target) return { top: clampTop((vp.height - bubble.height) / 2), left: clampLeft((vp.width - width) / 2) };

  const left = clampLeft(target.left + target.width / 2 - width / 2);
  const below = target.top + target.height + GAP;
  if (below + bubble.height <= vp.height - vp.insetBottom - MARGIN) return { top: below, left };
  const above = target.top - GAP - bubble.height;
  if (above >= minTop) return { top: above, left };
  return { top: clampTop(below), left };
}
