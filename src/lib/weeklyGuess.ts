import { formatMontant } from "@/lib/formatters";

/**
 * « Devinez votre semaine » : textes et seuils. Mêmes seuils que
 * weekly_guess_label() côté SQL (test : weeklyGuess.test.ts). Le libellé juge
 * l'estimation, jamais la dépense.
 */
export const GUESS_LABELS = [
  { maxGap: 0.1, label: "En plein dans le mille !" },
  { maxGap: 0.25, label: "Tout près !" },
  { maxGap: 0.5, label: "Pas loin." },
] as const;
export const GUESS_LABEL_FAR = "Surprise !";

/** Ouverture du jeu, heure locale de l'utilisateur. */
export const GUESS_OPENS = { weekday: "dimanche", hour: 18 } as const;
export const GUESS_CLOSES = { weekday: "mardi", time: "23 h 59" } as const;
export const GUESS_MIN_EXPENSES = 3;

export const NOT_ENOUGH_TEXT = "Notez quelques dépenses cette semaine pour jouer dimanche prochain.";

export function guessGap(guess: number, actual: number): number {
  if (actual === 0) return guess === 0 ? 0 : Infinity;
  return Math.abs(guess - actual) / actual;
}

export function guessLabel(guess: number, actual: number): string {
  const gap = guessGap(guess, actual);
  return GUESS_LABELS.find((l) => gap <= l.maxGap + 1e-9)?.label ?? GUESS_LABEL_FAR;
}

/** « Vous pensiez 10 000 FCFA, c'était 14 500 FCFA : 4 500 FCFA de plus. » */
export function differenceSentence(guess: number, actual: number, devise: string): string {
  const head = `Vous pensiez ${formatMontant(guess, devise)}, c'était ${formatMontant(actual, devise)}`;
  if (guess === actual) return `${head} : le montant exact.`;
  const diff = formatMontant(Math.abs(actual - guess), devise);
  return `${head} : ${diff} de ${actual > guess ? "plus" : "moins"}.`;
}

/** La question posée, selon qu'elle porte sur une catégorie ou sur le total. */
export function guessQuestion(kind: "category" | "total", categoryName: string | null): string {
  return kind === "category" && categoryName
    ? `Combien pensez-vous avoir dépensé en « ${categoryName} » cette semaine ?`
    : "Combien pensez-vous avoir dépensé en tout cette semaine ?";
}

/** Largeur des deux barres « Votre estimation / La réalité » (en %, la plus grande à 100). */
export function barWidths(guess: number, actual: number): { guess: number; actual: number } {
  const max = Math.max(guess, actual, 1);
  return { guess: Math.round((guess / max) * 100), actual: Math.round((actual / max) * 100) };
}
