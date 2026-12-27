import { describe, expect, it } from "vitest";
import { TOUR_STEPS, type TourStep } from "@/lib/gamesGuide";
import { finalActions, pickVisibleIndex, placeBubble, shouldAutoStartTour, tourStepsToShow, tourVersionToSave } from "@/lib/tour";

const base = {
  gamesActive: true,
  onboardingComplete: true,
  seenVersion: 0,
  serverLatest: 2,
  otherDialogOpen: false,
  saveFailedThisSession: false,
  autoStarts: 0,
};

describe("parcours guidé : étapes à montrer", () => {
  it("nouvel utilisateur : le parcours complet", () => {
    expect(tourStepsToShow({ mode: "auto", seenVersion: 0, todayDone: false }).map((s) => s.id)).toEqual(
      TOUR_STEPS.map((s) => s.id),
    );
  });

  it("utilisateur déjà passé : rien en automatique, tout en « Revoir »", () => {
    expect(tourStepsToShow({ mode: "auto", seenVersion: 2, todayDone: false })).toEqual([]);
    expect(tourStepsToShow({ mode: "replay", seenVersion: 1, todayDone: false })).toHaveLength(TOUR_STEPS.length);
  });

  it("nouvelle version : seulement la nouvelle étape", () => {
    expect(tourStepsToShow({ mode: "auto", seenVersion: 1, todayDone: false }).map((s) => s.id)).toEqual(["devinez"]);
    const steps: TourStep[] = [...TOUR_STEPS, { id: "rappel", version: 3, target: null, title: "t", text: "x" }];
    expect(tourStepsToShow({ mode: "auto", seenVersion: 2, todayDone: false, steps }).map((s) => s.id)).toEqual(["rappel"]);
    expect(tourStepsToShow({ mode: "auto", seenVersion: 0, todayDone: false, steps })).toHaveLength(steps.length);
  });

  it("journée déjà suivie : étape « Rien dépensé » retirée, dernière étape « Terminer »", () => {
    const ids = tourStepsToShow({ mode: "auto", seenVersion: 0, todayDone: true }).map((s) => s.id);
    expect(ids).not.toContain("rien-depense");
    expect(ids).toHaveLength(TOUR_STEPS.length - 1);
    expect(finalActions(true)).toBe("finish");
    expect(finalActions(false)).toBe("first-expense");
  });
});

describe("parcours guidé : lancement automatique", () => {
  it("se lance une fois pour un nouvel utilisateur", () => {
    expect(shouldAutoStartTour(base)).toBe(true);
  });
  it("jeux désactivés ou onboarding incomplet : jamais", () => {
    expect(shouldAutoStartTour({ ...base, gamesActive: false })).toBe(false);
    expect(shouldAutoStartTour({ ...base, onboardingComplete: false })).toBe(false);
  });
  it("jamais par-dessus une autre fenêtre", () => {
    expect(shouldAutoStartTour({ ...base, otherDialogOpen: true })).toBe(false);
  });
  it("déjà vu, ou échec d'enregistrement dans la session : pas de relance", () => {
    expect(shouldAutoStartTour({ ...base, seenVersion: 2 })).toBe(false);
    expect(shouldAutoStartTour({ ...base, seenVersion: 1 })).toBe(true);
    expect(shouldAutoStartTour({ ...base, saveFailedThisSession: true })).toBe(false);
  });
  it("interrompu : reproposé une seule fois", () => {
    expect(shouldAutoStartTour({ ...base, autoStarts: 1 })).toBe(true);
    expect(shouldAutoStartTour({ ...base, autoStarts: 2 })).toBe(false);
  });
  it("version enregistrée bornée par le serveur", () => {
    expect(tourVersionToSave(0)).toBe(0);
    expect(tourVersionToSave(9)).toBe(2);
    expect(tourVersionToSave(1)).toBe(1);
    expect(shouldAutoStartTour({ ...base, serverLatest: 0 })).toBe(false);
  });
});

describe("parcours guidé : position", () => {
  const vp = { width: 390, height: 844, insetTop: 0, insetBottom: 96 };
  const bubble = { width: 340, height: 180 };

  it("élément absent : carte centrée", () => {
    expect(pickVisibleIndex([{ top: 0, left: 0, width: 0, height: 0 }])).toBe(-1);
    const p = placeBubble(null, bubble, vp);
    expect(p.left).toBe(25);
    expect(p.top).toBeCloseTo((844 - 180) / 2);
  });

  it("choisit l'élément visible parmi les doublons", () => {
    expect(pickVisibleIndex([{ top: 0, left: 0, width: 0, height: 0 }, { top: 5, left: 5, width: 40, height: 40 }])).toBe(1);
  });

  it("sous l'élément s'il y a la place, sans le recouvrir", () => {
    const target = { top: 100, left: 20, width: 100, height: 44 };
    const p = placeBubble(target, bubble, vp);
    expect(p.top).toBeGreaterThanOrEqual(144);
  });

  it("au-dessus quand l'élément est en bas (bouton « + »)", () => {
    const target = { top: 770, left: 167, width: 56, height: 56 };
    const p = placeBubble(target, bubble, { ...vp, insetBottom: 0 });
    expect(p.top + bubble.height).toBeLessThanOrEqual(770);
  });

  it("ne sort jamais de l'écran", () => {
    const target = { top: 300, left: 370, width: 20, height: 20 };
    const p = placeBubble(target, bubble, vp);
    expect(p.left).toBeGreaterThanOrEqual(8);
    expect(p.left + bubble.width).toBeLessThanOrEqual(390 - 8);
  });
});
