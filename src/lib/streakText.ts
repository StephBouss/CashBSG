import type { Streak } from "@/hooks/useGamification";

/** « 5 jours de suite » */
export function streakTitle(current: number): string {
  if (current <= 0) return "Votre série commence aujourd'hui";
  return `${current} jour${current > 1 ? "s" : ""} de suite`;
}

/** Phrase d'accompagnement, jamais culpabilisante. */
export function streakMessage(streak: Streak): string | null {
  const yesterday = streak.last7[streak.last7.length - 2];
  if (streak.todayDone && streak.totalDays === 1) return "Votre graine est plantée.";
  if (yesterday?.state === "repos") return "Jour de repos utilisé hier. Votre série continue.";
  if (!streak.todayDone && streak.current === 0 && streak.best > 0) return "On repart ? Votre baobab, lui, n'a rien perdu.";
  return null;
}
