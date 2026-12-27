import { z } from "zod";
import { COUNTRIES, type CountryOption } from "@/lib/preferences";

/**
 * Identité du profil (prénom, nom, pays, téléphone) : règles partagées par
 * l'inscription, la popup « Complétez votre profil » et les Paramètres. Le
 * serveur (complete_my_profile, handle_new_user) revalide tout de son côté.
 */

/** Même format que la contrainte SQL profiles_whatsapp_e164. */
export const PHONE_E164 = /^\+[1-9][0-9]{6,14}$/;
const NAME_PATTERN = /^\p{L}[\p{L}\p{M} '’-]*$/u;
const CEMAC = ["CM", "CF", "CG", "GA", "GQ", "TD"];
export const DEFAULT_COUNTRY = "GA";

export function countryByCode(code: string | null | undefined): CountryOption | undefined {
  return COUNTRIES.find((c) => c.code === code);
}

/** Pays pour les listes : CEMAC en tête, puis ordre alphabétique, « Autre » en dernier. */
export function orderedCountries(): CountryOption[] {
  const byLabel = (a: CountryOption, b: CountryOption) => a.label.localeCompare(b.label, "fr");
  const cemac = COUNTRIES.filter((c) => CEMAC.includes(c.code)).sort(byLabel);
  const rest = COUNTRIES.filter((c) => !CEMAC.includes(c.code) && c.code !== "OTHER").sort(byLabel);
  const other = COUNTRIES.filter((c) => c.code === "OTHER");
  return [...cemac, ...rest, ...other];
}

/**
 * Construit le numéro international à partir de l'indicatif du pays et de la
 * saisie. Une saisie commençant par « + » ou « 00 » remplace l'indicatif ; le
 * 0 national n'est pas retiré (au Gabon il fait partie du numéro).
 * Renvoie null si le résultat n'est pas un numéro valide.
 */
export function buildInternationalPhone(dial: string, input: string): string | null {
  const cleaned = input.replace(/[\s.\-()/]/g, "");
  if (!cleaned) return null;
  let candidate: string;
  if (cleaned.startsWith("+")) candidate = cleaned;
  else if (cleaned.startsWith("00")) candidate = `+${cleaned.slice(2)}`;
  else {
    const dialDigits = dial.replace(/[^0-9]/g, "");
    // Partie nationale d'au moins 6 chiffres : « 1234 » derrière +241
    // passerait la regex mais n'est pas un numéro.
    if (!dialDigits || cleaned.length < 6) return null;
    candidate = `+${dialDigits}${cleaned}`;
  }
  return PHONE_E164.test(candidate) ? candidate : null;
}

/** Indicatif connu le plus long en préfixe du numéro (« +241… » → « +241 »). */
function matchDial(phone: string): string | null {
  const dials = [...new Set(COUNTRIES.map((c) => c.dial).filter(Boolean))].sort((a, b) => b.length - a.length);
  return dials.find((d) => phone.startsWith(d)) ?? null;
}

/** « +241077123456 » → « +241 07 71 23 45 6 » (groupes de 2 chiffres après l'indicatif). */
export function formatPhoneForDisplay(phone: string | null | undefined): string {
  if (!phone) return "";
  const dial = matchDial(phone);
  if (!dial) return phone;
  const groups = phone.slice(dial.length).match(/.{1,2}/g) ?? [];
  return [dial, ...groups].join(" ");
}

/** Sépare un numéro enregistré en indicatif + partie nationale, pour pré-remplir un champ. */
export function splitInternationalPhone(
  phone: string | null | undefined,
  pays: string | null | undefined
): { dial: string; national: string } {
  const fallback = countryByCode(pays)?.dial || countryByCode(DEFAULT_COUNTRY)!.dial;
  if (!phone) return { dial: fallback, national: "" };
  const own = countryByCode(pays)?.dial;
  const dial = own && phone.startsWith(own) ? own : matchDial(phone);
  if (!dial) return { dial: fallback, national: phone };
  return { dial, national: phone.slice(dial.length) };
}

/** Prénom / nom depuis les métadonnées Google : given_name / family_name, sinon full_name ou name découpé. */
export function splitGoogleName(metadata: Record<string, unknown> | null | undefined): { prenom: string; nom: string } {
  const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const given = str(metadata?.given_name);
  const family = str(metadata?.family_name);
  if (given) return { prenom: given, nom: family };
  const full = (str(metadata?.full_name) || str(metadata?.name)).replace(/\s+/g, " ");
  if (!full) return { prenom: "", nom: family };
  const [first, ...rest] = full.split(" ");
  return { prenom: first, nom: family || rest.join(" ") };
}

const nameField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} est requis`)
    .max(60, "60 caractères maximum")
    .regex(NAME_PATTERN, "Lettres, espaces, apostrophes et tirets uniquement");

/** Indicatif utilisé pour un pays : celui de la liste, ou celui saisi pour « Autre ». */
export function dialFor(pays: string, customDial: string): string {
  return countryByCode(pays)?.dial || customDial;
}

export const profileIdentitySchema = z
  .object({
    prenom: nameField("Le prénom"),
    nom: nameField("Le nom"),
    pays: z.string().refine((code) => !!countryByCode(code), "Choisissez un pays"),
    /** Indicatif saisi à la main, utilisé seulement pour « Autre ». */
    dial: z.string(),
    telephone: z.string().min(1, "Le numéro est requis"),
  })
  .superRefine((v, ctx) => {
    if (v.pays === "OTHER" && !/^\+?[1-9][0-9]{0,3}$/.test(v.dial.trim()) && !/^(\+|00)/.test(v.telephone.trim())) {
      ctx.addIssue({ code: "custom", path: ["dial"], message: "Indicatif requis (ex. +225)" });
      return;
    }
    if (v.telephone && !buildInternationalPhone(dialFor(v.pays, v.dial), v.telephone)) {
      ctx.addIssue({ code: "custom", path: ["telephone"], message: "Numéro invalide (6 chiffres minimum, 15 au plus)" });
    }
  });

/** Numéro international d'un formulaire déjà validé par profileIdentitySchema. */
export function phoneOf(v: Pick<ProfileIdentityValues, "pays" | "dial" | "telephone">): string {
  return buildInternationalPhone(dialFor(v.pays, v.dial), v.telephone) ?? "";
}

export type ProfileIdentityValues = z.infer<typeof profileIdentitySchema>;

export type ProfileField = "prenom" | "nom" | "pays" | "whatsapp" | "terms";

export interface ProfileIdentitySnapshot {
  prenom: string | null;
  nomFamille: string | null;
  pays: string | null;
  whatsapp: string | null;
  termsAcceptedAt: string | null;
}

/** Seule source de vérité côté app : champs à compléter, dans l'ordre d'affichage. */
export function missingProfileFields(p: ProfileIdentitySnapshot): ProfileField[] {
  const missing: ProfileField[] = [];
  if (!p.prenom?.trim()) missing.push("prenom");
  if (!p.nomFamille?.trim()) missing.push("nom");
  if (!countryByCode(p.pays)) missing.push("pays");
  if (!p.whatsapp || !PHONE_E164.test(p.whatsapp)) missing.push("whatsapp");
  if (!p.termsAcceptedAt) missing.push("terms");
  return missing;
}

/** « 2 informations sur 4 » : informations déjà connues (la case CGU n'est pas comptée). */
export function progressLabel(missing: ProfileField[]): string {
  const known = 4 - missing.filter((f) => f !== "terms").length;
  return `${known} information${known > 1 ? "s" : ""} sur 4`;
}

export const PHONE_TAKEN_MESSAGE = "Ce numéro est déjà utilisé par un autre compte.";

/** Erreur renvoyée par complete_my_profile : le champ concerné est dans `hint`. */
export function serverFieldOf(error: { hint?: string | null } | null | undefined): ProfileField | null {
  const h = error?.hint;
  return h === "prenom" || h === "nom" || h === "pays" || h === "whatsapp" || h === "terms" ? h : null;
}
