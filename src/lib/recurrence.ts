/**
 * Calcul des occurrences d'une opération récurrente — miroir côté client de
 * public.generate_recurring_occurrences() (migration
 * 20261215191141_recurring_transactions.sql), utilisé pour l'aperçu dans le
 * formulaire et les libellés. La génération réelle reste faite par le
 * serveur ; ces règles doivent rester identiques :
 *   - l'occurrence n est toujours calculée depuis la date de début
 *     (date_debut + n mois), jamais depuis l'occurrence précédente ;
 *   - un jour inexistant dans un mois court est ramené au dernier jour du
 *     mois (31 janv. -> 28 févr. -> 31 mars) ;
 *   - la date de fin (incluse) borne la série.
 * Toutes les dates sont des chaînes ISO "AAAA-MM-JJ", calculées en UTC pour
 * ne dépendre d'aucun fuseau horaire.
 */

export type RecurrenceFrequence = "quotidien" | "hebdomadaire" | "mensuel" | "annuel";

export const RECURRENCE_FREQUENCES: RecurrenceFrequence[] = ["mensuel", "hebdomadaire", "quotidien", "annuel"];

export const FREQUENCE_LABELS: Record<RecurrenceFrequence, string> = {
  quotidien: "Quotidien",
  hebdomadaire: "Hebdomadaire",
  mensuel: "Mensuel",
  annuel: "Annuel",
};

export function isRecurrenceFrequence(value: unknown): value is RecurrenceFrequence {
  return typeof value === "string" && (RECURRENCE_FREQUENCES as string[]).includes(value);
}

function parseIso(iso: string): { y: number; m: number; d: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`Date ISO invalide : ${iso}`);
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function toIso(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Nombre de jours du mois `m` (1-12) de l'année `y`. */
export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Ajoute `months` mois en ramenant le jour au dernier jour du mois si besoin. */
export function addMonthsClamped(iso: string, months: number): string {
  const { y, m, d } = parseIso(iso);
  const index = y * 12 + (m - 1) + months;
  const ny = Math.floor(index / 12);
  const nm = (index % 12) + 1;
  return toIso(ny, nm, Math.min(d, daysInMonth(ny, nm)));
}

/**
 * Une récurrence ne peut pas commencer plus de 12 mois en arrière : sinon un
 * modèle quotidien daté de 1990 créerait des milliers d'occurrences passées.
 * La même limite est appliquée par la base (trigger sur recurring_transactions).
 */
export const RECURRENCE_MAX_BACKDATE_MONTHS = 12;

/** Plus ancienne date de début acceptée pour une récurrence créée le jour `today`. */
export function earliestRecurrenceStart(today: string): string {
  return addMonthsClamped(today, -RECURRENCE_MAX_BACKDATE_MONTHS);
}

export function addDays(iso: string, days: number): string {
  const { y, m, d } = parseIso(iso);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return toIso(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

/** n-ième occurrence (0 = date de début). */
export function occurrenceDate(dateDebut: string, frequence: RecurrenceFrequence, n: number): string {
  switch (frequence) {
    case "quotidien":
      return addDays(dateDebut, n);
    case "hebdomadaire":
      return addDays(dateDebut, 7 * n);
    case "mensuel":
      return addMonthsClamped(dateDebut, n);
    case "annuel":
      return addMonthsClamped(dateDebut, 12 * n);
  }
}

export interface RecurrenceRule {
  dateDebut: string;
  frequence: RecurrenceFrequence;
  /** Dernier jour inclus de la série, ou null pour « sans fin ». */
  dateFin: string | null;
}

/** Les `count` premières occurrences de la série (moins si elle se termine avant). */
export function listOccurrences(rule: RecurrenceRule, count: number): string[] {
  const dates: string[] = [];
  for (let n = 0; dates.length < count; n++) {
    const date = occurrenceDate(rule.dateDebut, rule.frequence, n);
    if (rule.dateFin && date > rule.dateFin) break;
    dates.push(date);
  }
  return dates;
}

/** Nombre total d'occurrences d'une série bornée (null si sans fin). */
export function countOccurrences(rule: RecurrenceRule): number | null {
  if (!rule.dateFin) return null;
  if (rule.dateFin < rule.dateDebut) return 0;
  let n = 0;
  while (occurrenceDate(rule.dateDebut, rule.frequence, n) <= rule.dateFin) n++;
  return n;
}

/** "2027-03" (valeur d'un <input type="month">) -> "2027-03-31". */
export function monthEnd(monthValue: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthValue);
  if (!match) throw new Error(`Mois invalide : ${monthValue}`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  return toIso(y, m, daysInMonth(y, m));
}

/** "2027-03-31" -> "2027-03" (pour pré-remplir un <input type="month">). */
export function toMonthValue(iso: string): string {
  return iso.slice(0, 7);
}

const monthYearFormatter = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const shortDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const weekdayFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });
const dayMonthFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });

function isoToUtcDate(iso: string): Date {
  const { y, m, d } = parseIso(iso);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatShortDate(iso: string): string {
  return shortDateFormatter.format(isoToUtcDate(iso));
}

export function formatMonthYear(iso: string): string {
  return monthYearFormatter.format(isoToUtcDate(iso));
}

/** « Chaque mois, le 31 (dernier jour des mois courts) · jusqu'en mars 2027 ». */
export function describeRecurrence(rule: RecurrenceRule): string {
  const { d } = parseIso(rule.dateDebut);
  let rythme: string;
  switch (rule.frequence) {
    case "quotidien":
      rythme = "Chaque jour";
      break;
    case "hebdomadaire":
      rythme = `Chaque semaine, le ${weekdayFormatter.format(isoToUtcDate(rule.dateDebut))}`;
      break;
    case "mensuel":
      rythme = `Chaque mois, le ${d === 1 ? "1er" : d}${d > 28 ? " (ou dernier jour du mois)" : ""}`;
      break;
    case "annuel":
      rythme = `Chaque année, le ${dayMonthFormatter.format(isoToUtcDate(rule.dateDebut))}`;
      break;
  }
  const periode = rule.dateFin ? `jusqu'en ${formatMonthYear(rule.dateFin)}` : "sans date de fin";
  return `${rythme} · ${periode}`;
}

export type RecurrenceState = "active" | "arretee" | "terminee";

export function recurrenceState(
  template: { actif: boolean; dateFin: string | null },
  todayIso: string
): RecurrenceState {
  if (!template.actif) return "arretee";
  if (template.dateFin && template.dateFin < todayIso) return "terminee";
  return "active";
}

export const RECURRENCE_STATE_LABELS: Record<RecurrenceState, string> = {
  active: "Active",
  arretee: "Arrêtée",
  terminee: "Terminée",
};
