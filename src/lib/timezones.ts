export const COUNTRY_TIMEZONES: Record<string, string> = {
  SN: "Africa/Dakar",
  CI: "Africa/Abidjan",
  ML: "Africa/Bamako",
  BF: "Africa/Ouagadougou",
  BJ: "Africa/Porto-Novo",
  TG: "Africa/Lome",
  NE: "Africa/Niamey",
  GW: "Africa/Bissau",
  CM: "Africa/Douala",
  GA: "Africa/Libreville",
  CG: "Africa/Brazzaville",
  CD: "Africa/Kinshasa",
  TD: "Africa/Ndjamena",
  CF: "Africa/Bangui",
  GQ: "Africa/Malabo",
  GN: "Africa/Conakry",
  MR: "Africa/Nouakchott",
  MA: "Africa/Casablanca",
  DZ: "Africa/Algiers",
  TN: "Africa/Tunis",
  EG: "Africa/Cairo",
  NG: "Africa/Lagos",
  GH: "Africa/Accra",
  SA: "Asia/Riyadh",
  AE: "Asia/Dubai",
  FR: "Europe/Paris",
  BE: "Europe/Brussels",
  CH: "Europe/Zurich",
  CA: "America/Toronto",
  GB: "Europe/London",
  US: "America/New_York",
  ES: "Europe/Madrid",
  CN: "Asia/Shanghai",
};

export function resolveTimeZone(countryCode: string | null | undefined): string {
  if (countryCode && COUNTRY_TIMEZONES[countryCode]) return COUNTRY_TIMEZONES[countryCode];
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Fuseau de repli quand le pays est inconnu : identique à user_local_date() côté SQL. */
export const DEFAULT_TIME_ZONE = "Africa/Libreville";

/**
 * Date du jour (AAAA-MM-JJ) dans le fuseau du pays de l'utilisateur.
 * Remplace `new Date().toISOString().slice(0, 10)`, qui donne la date UTC :
 * à Libreville, une dépense saisie entre minuit et 1 h était datée de la veille.
 */
export function todayInTimeZone(countryCode: string | null | undefined, now: Date = new Date()): string {
  const timeZone = (countryCode && COUNTRY_TIMEZONES[countryCode]) || DEFAULT_TIME_ZONE;
  // en-CA formate en AAAA-MM-JJ.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// Pays du profil connecté, posé par useProfile : permet aux fonctions hors
// React (création d'une dépense, paiement) de dater dans le bon fuseau.
let currentCountry: string | null = null;

export function setCurrentCountry(countryCode: string | null | undefined) {
  currentCountry = countryCode ?? null;
}

/** Date du jour dans le fuseau du profil connecté (Libreville par défaut). */
export function todayLocal(now: Date = new Date()): string {
  return todayInTimeZone(currentCountry, now);
}
