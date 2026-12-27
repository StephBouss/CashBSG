/**
 * Le baobab : il grandit avec le TOTAL de jours suivis (jamais avec la série),
 * donc il ne recule jamais. Mêmes seuils et mêmes noms que
 * notify_tree_stage() côté SQL (test : gamesGuide.test.ts).
 */
export interface TreeStage {
  /** 0 = graine … 7 = baobab majestueux. */
  index: number;
  name: string;
  /** Total de jours suivis à partir duquel l'étape est atteinte. */
  minDays: number;
  /** Article devant le nom : « avant la pousse », « avant l'arbuste ». */
  article: "le " | "la " | "l'";
}

export const TREE_STAGES: readonly TreeStage[] = [
  { index: 0, name: "Graine", minDays: 0, article: "la " },
  { index: 1, name: "Pousse", minDays: 1, article: "la " },
  { index: 2, name: "Jeune plant", minDays: 3, article: "le " },
  { index: 3, name: "Arbuste", minDays: 7, article: "l'" },
  { index: 4, name: "Jeune baobab", minDays: 21, article: "le " },
  { index: 5, name: "Baobab", minDays: 50, article: "le " },
  { index: 6, name: "Grand baobab", minDays: 100, article: "le " },
  { index: 7, name: "Baobab majestueux", minDays: 365, article: "le " },
];

export interface TreeProgress {
  stage: TreeStage;
  next: TreeStage | null;
  /** Jours suivis encore nécessaires pour l'étape suivante (null à la dernière). */
  daysToNext: number | null;
}

export function treeProgress(totalDays: number): TreeProgress {
  const total = Math.max(0, Math.floor(Number.isFinite(totalDays) ? totalDays : 0));
  let stage = TREE_STAGES[0];
  for (const s of TREE_STAGES) if (total >= s.minDays) stage = s;
  const next = TREE_STAGES[stage.index + 1] ?? null;
  return { stage, next, daysToNext: next ? next.minDays - total : null };
}

/** « Encore 4 jours avant l'arbuste » ; à la dernière étape, une phrase de fin. */
export function nextStageSentence(totalDays: number): string {
  const { next, daysToNext } = treeProgress(totalDays);
  if (!next || daysToNext === null) return "Votre baobab a atteint sa plus belle forme.";
  const days = `${daysToNext} jour${daysToNext > 1 ? "s" : ""}`;
  return `Encore ${days} avant ${next.article}${next.name.toLowerCase()}`;
}
