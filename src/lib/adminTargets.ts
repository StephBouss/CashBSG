// Objectifs du plan financier du 16/12/2026 (lancement public en février 2027).
// Avant PLAN_TARGETS_START, aucun objectif mensuel : seule la variation par
// rapport au mois précédent est affichée.

export const PLAN_TARGETS_START = "2027-02"; // mois n°1
export const TARGET_CONVERSION = 0.04; // nouveaux payants / nouveaux inscrits
export const TARGET_RENEWAL = 0.93; // 1 − 7 % de départs par mois
export const TARGET_AI_COST_PAID_XAF = 80; // par abonné et par mois
export const TARGET_AI_COST_FREE_XAF = 15; // par gratuit actif et par mois
export const TARGET_ARPU_XAF = 3750; // revenu moyen par abonné et par mois
export const USD_TO_XAF = 600;
export const FIXED_MONTHLY_COSTS_XAF = 44000; // hébergement 34 000 + divers 10 000

// mois, abonnés actifs, CA brut (FCFA), nouveaux inscrits, nouveaux abonnés
export const MONTHLY_TARGETS = [
  ["2027-02", 16, 62500, 400, 16],
  ["2027-03", 32, 120000, 432, 17],
  ["2027-04", 49, 182500, 467, 19],
  ["2027-05", 66, 247500, 504, 20],
  ["2027-06", 83, 310000, 544, 22],
  ["2027-07", 101, 377500, 588, 24],
  ["2027-08", 119, 447500, 635, 25],
  ["2027-09", 138, 515000, 686, 27],
  ["2027-10", 158, 590000, 740, 30],
  ["2027-11", 179, 672500, 800, 32],
  ["2027-12", 201, 752500, 864, 35],
  ["2028-01", 224, 837500, 933, 37],
  ["2028-02", 248, 930000, 1007, 40],
  ["2028-03", 275, 1030000, 1088, 44],
  ["2028-04", 303, 1135000, 1175, 47],
  ["2028-05", 333, 1250000, 1269, 51],
  ["2028-06", 365, 1370000, 1370, 55],
  ["2028-07", 398, 1490000, 1480, 59],
  ["2028-08", 434, 1627500, 1598, 64],
  ["2028-09", 473, 1775000, 1726, 69],
  ["2028-10", 515, 1930000, 1864, 75],
  ["2028-11", 560, 2100000, 2014, 81],
  ["2028-12", 608, 2280000, 2175, 87],
  ["2029-01", 659, 2472500, 2349, 94],
] as const;

export interface MonthTarget {
  month: string;
  activeSubscribers: number;
  revenueXaf: number;
  signups: number;
  newSubscribers: number;
}

/** Objectif du plan pour un mois « AAAA-MM », ou null (avant lancement, après la fin du plan). */
export function monthTarget(month: string): MonthTarget | null {
  const row = MONTHLY_TARGETS.find((r) => r[0] === month);
  if (!row) return null;
  return { month: row[0], activeSubscribers: row[1], revenueXaf: row[2], signups: row[3], newSubscribers: row[4] };
}

/** Vrai pour les mois antérieurs au lancement public (pas d'objectif). */
export function isBeforeLaunch(month: string): boolean {
  return month < PLAN_TARGETS_START;
}
