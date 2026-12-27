import { challengeDay } from "../../supabase/functions/_shared/aiCost.ts";

/** État d'un jour du défi 7 jours. */
export type ChallengeDayState = "note" | "manque" | "avenir";

const LIBREVILLE_OFFSET_MS = 60 * 60 * 1000;

/** Date (AAAA-MM-JJ) d'un horodatage, à l'heure de Libreville, comme challengeDay. */
export function librevilleDate(timestamp: string | Date): string {
  const t = typeof timestamp === "string" ? new Date(timestamp).getTime() : timestamp.getTime();
  return new Date(t + LIBREVILLE_OFFSET_MS).toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Segments du défi : un jour n'est « noté » que si au moins une dépense du
 * tracker a été créée ce jour-là (created_at, heure de Libreville). Un jour
 * passé sans saisie est « manqué » ; aujourd'hui sans saisie et les jours
 * suivants sont « à venir ».
 */
export function challengeSegments(
  startDate: string,
  now: Date,
  trackerCreatedAt: readonly string[]
): { days: ChallengeDayState[]; noted: number } {
  const today = challengeDay(startDate, now);
  const notedDates = new Set(trackerCreatedAt.map(librevilleDate));
  const days = Array.from({ length: 7 }, (_, i): ChallengeDayState => {
    if (notedDates.has(addDays(startDate, i))) return i + 1 <= today ? "note" : "avenir";
    return i + 1 < today ? "manque" : "avenir";
  });
  return { days, noted: days.filter((d) => d === "note").length };
}
