/**
 * Synthèse par pays des avis de la phase de test (étude de marché de l'Admin).
 * Fonction pure : la page Admin lui passe la liste brute renvoyée par
 * admin_list_beta_feedback().
 */

export interface BetaFeedback {
  id: string;
  createdAt: string;
  userId: string | null;
  source: "app" | "public";
  name: string;
  country: string;
  impressions: string;
  improvements: string | null;
  rating: number | null;
  nps: number | null;
  profile: string | null;
  currentTools: string[];
  paymentMethods: string[];
  priceRange: string | null;
  currency: string | null;
}

export interface Ranked {
  label: string;
  count: number;
}

export interface CountryStudy {
  country: string;
  responses: number;
  /** Note moyenne sur 5, arrondie au dixième (null sans note). */
  avgRating: number | null;
  /** Score de recommandation : % promoteurs (9-10) − % détracteurs (0-6), entier, null sans réponse. */
  nps: number | null;
  priceRanges: Ranked[];
  paymentMethods: Ranked[];
  tools: Ranked[];
  profiles: Ranked[];
}

function rank(values: (string | null | undefined)[]): Ranked[] {
  const counts = new Map<string, number>();
  for (const v of values) {
    if (!v) continue;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "fr"));
}

export function npsScore(scores: number[]): number | null {
  if (scores.length === 0) return null;
  const promoters = scores.filter((s) => s >= 9).length;
  const detractors = scores.filter((s) => s <= 6).length;
  return Math.round(((promoters - detractors) / scores.length) * 100);
}

function studyFor(country: string, rows: BetaFeedback[]): CountryStudy {
  const ratings = rows.map((r) => r.rating).filter((r): r is number => r != null);
  const npsValues = rows.map((r) => r.nps).filter((n): n is number => n != null);
  return {
    country,
    responses: rows.length,
    avgRating: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
    nps: npsScore(npsValues),
    priceRanges: rank(rows.map((r) => r.priceRange)),
    paymentMethods: rank(rows.flatMap((r) => r.paymentMethods)),
    tools: rank(rows.flatMap((r) => r.currentTools)),
    profiles: rank(rows.map((r) => r.profile)),
  };
}

/** Une ligne par pays (le plus de réponses d'abord), plus une ligne « ALL » en tête pour l'ensemble. */
export function buildMarketStudy(rows: BetaFeedback[]): CountryStudy[] {
  const byCountry = new Map<string, BetaFeedback[]>();
  for (const r of rows) {
    const list = byCountry.get(r.country) ?? [];
    list.push(r);
    byCountry.set(r.country, list);
  }
  const countries = [...byCountry.entries()]
    .map(([country, list]) => studyFor(country, list))
    .sort((a, b) => b.responses - a.responses || a.country.localeCompare(b.country));
  return rows.length ? [studyFor("ALL", rows), ...countries] : [];
}

function csvCell(value: string | number | null | undefined): string {
  const s = value == null ? "" : String(value);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Export CSV (séparateur « ; », lisible dans Excel en français). */
export function feedbackToCsv(rows: BetaFeedback[]): string {
  const header = [
    "Date", "Source", "Nom", "Pays", "Impressions", "À modifier / ajouter", "Note /5", "Recommandation /10",
    "Profil", "Outils actuels", "Moyens de paiement", "Prix acceptable", "Devise",
  ];
  const lines = rows.map((r) =>
    [
      r.createdAt, r.source === "app" ? "Application" : "Page publique", r.name, r.country, r.impressions,
      r.improvements, r.rating, r.nps, r.profile, r.currentTools.join(", "), r.paymentMethods.join(", "),
      r.priceRange, r.currency,
    ]
      .map(csvCell)
      .join(";")
  );
  return [header.join(";"), ...lines].join("\r\n");
}
