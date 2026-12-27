import { describe, expect, it } from "vitest";
import type { Streak } from "@/hooks/useGamification";
import { streakMessage, streakTitle } from "@/lib/streakText";

const make = (p: Partial<Streak>): Streak => ({
  today: "2027-03-07",
  current: 0,
  best: 0,
  totalDays: 0,
  todayDone: false,
  restDaysLeft: 2,
  last7: Array.from({ length: 7 }, (_, i) => ({ day: `2027-03-0${i + 1}`, state: i === 6 ? "aujourdhui" : "vide" })),
  ...p,
});

describe("textes de la série", () => {
  it("titre", () => {
    expect(streakTitle(0)).toBe("Votre série commence aujourd'hui");
    expect(streakTitle(1)).toBe("1 jour de suite");
    expect(streakTitle(5)).toBe("5 jours de suite");
  });
  it("premier jour", () => {
    expect(streakMessage(make({ todayDone: true, totalDays: 1, current: 1, best: 1 }))).toBe("Votre graine est plantée.");
  });
  it("jour de repos utilisé hier", () => {
    const s = make({ current: 3, best: 3, totalDays: 3 });
    s.last7[5] = { day: "2027-03-06", state: "repos" };
    expect(streakMessage(s)).toBe("Jour de repos utilisé hier. Votre série continue.");
  });
  it("série terminée : sans culpabiliser", () => {
    expect(streakMessage(make({ current: 0, best: 3, totalDays: 3 }))).toBe("On repart ? Votre baobab, lui, n'a rien perdu.");
  });
  it("sinon, pas de message", () => {
    expect(streakMessage(make({ current: 4, best: 4, totalDays: 9, todayDone: true }))).toBeNull();
  });
});
