/**
 * Identité légale de l'éditeur, partagée par les pages Mentions légales,
 * Politique de confidentialité et CGU. Un champ laissé à `null` n'est pas
 * affiché (jamais de texte « à fournir » en ligne) : compléter ici dès que
 * l'information est disponible.
 */
export const LEGAL_ENTITY = {
  name: "Elyon Créa",
  /** Forme juridique (ex. « SARL », « SUARL », « Entreprise individuelle »). */
  legalForm: null as string | null,
  /** Numéro RCCM (Registre du commerce et du crédit mobilier). */
  rccm: null as string | null,
  /** Numéro d'identification fiscale (NIF). */
  nif: null as string | null,
  /** Adresse du siège social. */
  address: null as string | null,
  /** Nom du responsable de la publication ; à défaut, son représentant légal. */
  publicationManager: null as string | null,
  country: "Gabon",
  contactEmail: "stephboussougou@gmail.com",
};

/** Autorité gabonaise de protection des données (loi n°025/2023). */
export const APDPVP = {
  name: "Autorité de Protection des Données à caractère Personnel et de la Vie Privée (APDPVP)",
  website: "https://www.apdpvp.ga",
  email: "contact@apdpvp.ga",
  postal: "BP 23 859, Libreville, Gabon",
};

export const LEGAL_UPDATED_AT = "5 décembre 2026";
