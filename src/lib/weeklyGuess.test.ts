import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { barWidths, differenceSentence, GUESS_LABEL_FAR, GUESS_LABELS, guessLabel, guessQuestion } from "@/lib/weeklyGuess";

const sql = readFileSync("supabase/migrations/20261229090000_gamification_devinez.sql", "utf8");
const nb = (s: string) => s.replace(/\u202f|\u00a0/g, " ");

describe("Devinez votre semaine", () => {
  it("mêmes seuils et libellés que le SQL", () => {
    for (const l of GUESS_LABELS) {
      expect(sql).toContain(`<= ${l.maxGap.toFixed(2)} then '${l.label}'`);
    }
    expect(sql).toContain(`else '${GUESS_LABEL_FAR}'`);
  });

  it.each([
    [110, 100, "En plein dans le mille !"],
    [90, 100, "En plein dans le mille !"],
    [111, 100, "Tout près !"],
    [125, 100, "Tout près !"],
    [126, 100, "Pas loin."],
    [150, 100, "Pas loin."],
    [151, 100, "Surprise !"],
    [0, 0, "En plein dans le mille !"],
    [5, 0, "Surprise !"],
  ])("%i pour %i : %s", (g, a, label) => {
    expect(guessLabel(g, a)).toBe(label);
  });

  it("phrase neutre sur l'écart", () => {
    expect(nb(differenceSentence(10000, 14500, "FCFA"))).toBe("Vous pensiez 10 000 FCFA, c'était 14 500 FCFA : 4 500 FCFA de plus.");
    expect(nb(differenceSentence(20000, 14500, "FCFA"))).toBe("Vous pensiez 20 000 FCFA, c'était 14 500 FCFA : 5 500 FCFA de moins.");
    expect(nb(differenceSentence(100, 100, "FCFA"))).toContain("le montant exact");
  });

  it("question et barres", () => {
    expect(guessQuestion("category", "Transport")).toContain("« Transport »");
    expect(guessQuestion("total", null)).toContain("en tout");
    expect(barWidths(50, 100)).toEqual({ guess: 50, actual: 100 });
    expect(barWidths(0, 0)).toEqual({ guess: 0, actual: 0 });
  });
});
