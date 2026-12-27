import { describe, expect, it } from "vitest";
import { nextStageSentence, treeProgress, TREE_STAGES } from "@/lib/baobab";

describe("baobab", () => {
  it("8 étapes, seuils croissants à partir de 0", () => {
    expect(TREE_STAGES).toHaveLength(8);
    expect(TREE_STAGES.map((s) => s.minDays)).toEqual([0, 1, 3, 7, 21, 50, 100, 365]);
  });

  it.each([
    [0, "Graine", "Pousse", 1],
    [1, "Pousse", "Jeune plant", 2],
    [3, "Jeune plant", "Arbuste", 4],
    [6, "Jeune plant", "Arbuste", 1],
    [7, "Arbuste", "Jeune baobab", 14],
    [49, "Jeune baobab", "Baobab", 1],
    [100, "Grand baobab", "Baobab majestueux", 265],
  ])("%i jours : %s, puis %s dans %i jours", (total, name, next, days) => {
    const p = treeProgress(total);
    expect(p.stage.name).toBe(name);
    expect(p.next?.name).toBe(next);
    expect(p.daysToNext).toBe(days);
  });

  it("dernière étape : plus d'étape suivante", () => {
    const p = treeProgress(1000);
    expect(p.stage.name).toBe("Baobab majestueux");
    expect(p.next).toBeNull();
    expect(p.daysToNext).toBeNull();
  });

  it("valeurs invalides ramenées à la graine", () => {
    expect(treeProgress(-3).stage.index).toBe(0);
    expect(treeProgress(Number.NaN).stage.index).toBe(0);
  });

  it("phrases", () => {
    expect(nextStageSentence(3)).toBe("Encore 4 jours avant l'arbuste");
    expect(nextStageSentence(0)).toBe("Encore 1 jour avant la pousse");
    expect(nextStageSentence(1)).toBe("Encore 2 jours avant le jeune plant");
    expect(nextStageSentence(400)).toBe("Votre baobab a atteint sa plus belle forme.");
  });
});
