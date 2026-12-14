import { COUNTRIES } from "@/lib/preferences";

/**
 * Questionnaire de la phase de test : devise, tranches de prix et moyens de
 * paiement adaptés au pays du testeur. Données purement déclaratives, sans
 * appel réseau, pour rester testables.
 */

export interface MarketCountry {
  code: string;
  label: string;
  flag: string;
  /** Code devise affiché et enregistré (FCFA pour XAF/XOF, comme dans l'app). */
  currency: string;
  /** Moyens de paiement mobiles connus dans le pays. */
  mobileMoney: string[];
}

/** Devise de chaque pays (FCFA pour les deux zones franc CFA). */
const CURRENCY_BY_COUNTRY: Record<string, string> = {
  SN: "FCFA", CI: "FCFA", ML: "FCFA", BF: "FCFA", BJ: "FCFA", TG: "FCFA", NE: "FCFA", GW: "FCFA",
  CM: "FCFA", GA: "FCFA", CG: "FCFA", TD: "FCFA", CF: "FCFA", GQ: "FCFA",
  CD: "CDF", GN: "GNF", MR: "MRU", MA: "MAD", DZ: "DZD", TN: "TND", EG: "EGP", NG: "NGN", GH: "GHS",
  SA: "SAR", AE: "AED",
  FR: "EUR", BE: "EUR", ES: "EUR",
  CH: "CHF", CA: "CAD", GB: "GBP", US: "USD", CN: "CNY",
  OTHER: "USD",
};

/** Opérateurs Mobile Money par pays (les plus répandus). */
const MOBILE_MONEY_BY_COUNTRY: Record<string, string[]> = {
  GA: ["Airtel Money", "Moov Money"],
  CM: ["MTN MoMo", "Orange Money"],
  CG: ["MTN MoMo", "Airtel Money"],
  CD: ["M-Pesa", "Orange Money", "Airtel Money"],
  TD: ["Airtel Money", "Moov Money"],
  CF: ["Orange Money", "Telecel Money"],
  SN: ["Wave", "Orange Money", "Free Money"],
  CI: ["Wave", "Orange Money", "MTN MoMo", "Moov Money"],
  ML: ["Orange Money", "Moov Money", "Wave"],
  BF: ["Orange Money", "Moov Money", "Wave"],
  BJ: ["MTN MoMo", "Moov Money", "Celtiis Cash"],
  TG: ["Yas (T-Money)", "Moov Money (Flooz)"],
  NE: ["Airtel Money", "Moov Money"],
  GW: ["Orange Money", "MTN MoMo"],
  GN: ["Orange Money", "MTN MoMo"],
  MR: ["Bankily", "Masrvi"],
  NG: ["OPay", "PalmPay", "Moniepoint"],
  GH: ["MTN MoMo", "Telecel Cash", "AirtelTigo Money"],
  EG: ["Vodafone Cash", "InstaPay"],
};

/** Moyens de paiement proposés partout, en plus du Mobile Money local. */
export const COMMON_PAYMENT_METHODS = ["Carte bancaire", "PayPal", "Virement bancaire"];

export const PROFILE_OPTIONS = [
  "Salarié(e)",
  "Fonctionnaire",
  "Indépendant(e) / freelance",
  "Entrepreneur / commerçant(e)",
  "Étudiant(e)",
  "Sans emploi",
  "Retraité(e)",
  "Autre",
];

export const TOOL_OPTIONS = [
  "Rien, je ne suis pas mon budget",
  "Cahier / papier",
  "Excel / Google Sheets",
  "Application de budget",
  "Application de ma banque",
  "Autre",
];

/** Réponse « je ne paierais pas », commune à toutes les devises. */
export const PRICE_NONE = "Je ne paierais pas";

/** Paliers de prix mensuels, exprimés en euros, convertis dans la devise locale. */
const EUR_STEPS = [2, 5, 10, 15];

/** Taux indicatifs (unités de devise pour 1 €), seulement pour bâtir des tranches lisibles. */
const RATE_PER_EUR: Record<string, number> = {
  EUR: 1, USD: 1.1, CAD: 1.5, CHF: 0.95, GBP: 0.85, CNY: 8, SAR: 4, AED: 4,
  MAD: 11, DZD: 145, TND: 3.4, EGP: 53, NGN: 1700, GHS: 16, CDF: 3100, GNF: 9400, MRU: 44,
};

/** Paliers FCFA calés sur la grille réelle (Essentiel 2 500, Pro 5 000). */
const FCFA_STEPS = [1000, 2500, 5000, 10000];

const NICE_MANTISSAS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10];

/** Arrondi « lisible » : 1, 1,5, 2, 2,5, 3, 4, 5, 6, 7,5 ou 8 × 10^n le plus proche. */
export function niceRound(value: number): number {
  if (value <= 0) return 0;
  const base = 10 ** Math.floor(Math.log10(value));
  const candidates = NICE_MANTISSAS.map((m) => m * base);
  return candidates.reduce((best, c) => (Math.abs(c - value) < Math.abs(best - value) ? c : best));
}

const intlFormatter = new Intl.NumberFormat("fr-FR");
// Espaces ordinaires (et non insécables fines) : les libellés sont aussi
// enregistrés tels quels, puis regroupés dans l'étude de marché.
const SPECIAL_SPACES = new RegExp("[\\u202f\\u00a0]", "g");
const numberFormatter = { format: (n: number) => intlFormatter.format(n).replace(SPECIAL_SPACES, " ") };

/** Paliers croissants pour une devise (jamais deux paliers égaux après arrondi). */
export function priceSteps(currency: string): number[] {
  if (currency === "FCFA") return FCFA_STEPS;
  const rate = RATE_PER_EUR[currency] ?? RATE_PER_EUR.USD;
  const out: number[] = [];
  for (const eur of EUR_STEPS) {
    let v = niceRound(eur * rate);
    const prev = out[out.length - 1];
    if (prev !== undefined && v <= prev) v = niceRound(prev * 1.5);
    out.push(v);
  }
  return out;
}

const steps = priceSteps;

/** Tranches de prix mensuel affichées pour une devise, suivies de « Je ne paierais pas ». */
export function priceRanges(currency: string): string[] {
  const s = steps(currency);
  const f = (n: number) => `${numberFormatter.format(n)} ${currency}`;
  return [
    `Moins de ${f(s[0])}`,
    `${numberFormatter.format(s[0])} à ${f(s[1])}`,
    `${numberFormatter.format(s[1])} à ${f(s[2])}`,
    `${numberFormatter.format(s[2])} à ${f(s[3])}`,
    `Plus de ${f(s[3])}`,
    PRICE_NONE,
  ];
}

export function marketCountry(code: string): MarketCountry {
  const base = COUNTRIES.find((c) => c.code === code) ?? COUNTRIES.find((c) => c.code === "OTHER")!;
  return {
    code: base.code,
    label: base.label,
    flag: base.flag,
    currency: CURRENCY_BY_COUNTRY[base.code] ?? "USD",
    mobileMoney: MOBILE_MONEY_BY_COUNTRY[base.code] ?? [],
  };
}

/** Moyens de paiement proposés au testeur : Mobile Money local d'abord, puis les moyens communs. */
export function paymentMethods(code: string): string[] {
  return [...marketCountry(code).mobileMoney, ...COMMON_PAYMENT_METHODS];
}

/** Pays proposés dans le formulaire, dans l'ordre de l'application. */
export const MARKET_COUNTRIES = COUNTRIES.map((c) => marketCountry(c.code));
