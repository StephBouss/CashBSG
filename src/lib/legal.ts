/**
 * Source : fiche unique d'enregistrement ANPI-Gabon (dossier 003-3195-GI1).
 * Identité légale de l'éditeur, partagée par les pages Mentions légales,
 * Politique de confidentialité et CGU. Un champ laissé à `null` n'est pas
 * affiché (jamais de texte « à fournir » en ligne) : compléter ici dès que
 * l'information est disponible.
 */
export const LEGAL_ENTITY = {
  name: "Elyon Créa",
  /** Forme juridique (ex. « SARL », « SUARL », « Entreprise individuelle »). */
  legalForm: "Entreprise individuelle" as string | null,
  /** Numéro RCCM (Registre du commerce et du crédit mobilier). */
  rccm: "RG LBV 2018A42050" as string | null,
  /** Numéro d'identification fiscale (n° d'immatriculation DGI). */
  nif: "296437 G" as string | null,
  /** Adresse du siège social. */
  address: "Okala Carrière, Akanda – BP 13173, Gabon" as string | null,
  /** Nom du responsable de la publication ; à défaut, son représentant légal. */
  publicationManager: "Stéphane Boussougou Iphuphu" as string | null,
  country: "Gabon",
  /** Adresse de contact actuelle, en attendant l'adresse sur le domaine. */
  contactEmail: "stephboussougou@gmail.com",
  /** Adresse de contact sur le domaine (ex. « contact@iwaducash.com ») : dès
   * qu'elle est renseignée, elle remplace `contactEmail` sur les 3 pages. */
  domainContactEmail: null as string | null,
};

/** Adresse de contact affichée sur les pages légales. */
export const LEGAL_CONTACT_EMAIL = LEGAL_ENTITY.domainContactEmail ?? LEGAL_ENTITY.contactEmail;

/** Autorité gabonaise de protection des données (loi n°025/2023). */
export const APDPVP = {
  name: "Autorité de Protection des Données à caractère Personnel et de la Vie Privée (APDPVP)",
  website: "https://www.apdpvp.ga",
  email: "contact@apdpvp.ga",
  postal: "BP 23 859, Libreville, Gabon",
};

/**
 * Avancement des formalités auprès de l'APDPVP (loi n°025/2023). Tant que
 * `declarationReceipt` vaut `null`, la politique de confidentialité indique
 * que la déclaration et les autorisations de transfert sont en cours. Une fois
 * le récépissé et les autorisations obtenus, il suffit de les renseigner ici.
 */
export const APDPVP_STATUS = {
  /** Numéro du récépissé de déclaration du traitement (art. 78). */
  declarationReceipt: null as string | null,
  /** Autorisations de transfert hors du Gabon obtenues (art. 171). */
  transferAuthorizations: [] as { country: string; reference: string }[],
};

export const LEGAL_UPDATED_AT = "7 décembre 2026";
