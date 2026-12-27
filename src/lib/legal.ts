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

export const LEGAL_UPDATED_AT = "17 décembre 2026";
/** Politique de confidentialité : jours d'activité et réglages des jeux (lot 1 de la gamification, 28/12/2026). */
export const PRIVACY_UPDATED_AT = "28 décembre 2026";

/**
 * Prestataires techniques (sous-traitants). Identités relevées le 7 décembre
 * 2026 dans leurs documents publics :
 * - Supabase : supabase.com/terms (Supabase Pte. Ltd., Singapour) ;
 * - Vercel : vercel.com/legal/privacy-policy ;
 * - Google : policies.google.com ;
 * - DeepSeek : cdn.deepseek.com/policies (adresse de rue non publiée).
 * SasPay relevé le 17 décembre 2026 sur saspay.me/mentions-legales (Payix LLC)
 * et saspay.me/confidentialite, qui n'indique pas le lieu d'hébergement.
 */
export interface LegalProcessor {
  key: string;
  /** Raison sociale. */
  entity: string;
  /** Nom court affiché. */
  brand: string;
  address: string;
  /** Lieu où les données sont traitées ou stockées. */
  dataLocation: string;
  role: string;
  /** Précision sur le moment où ce prestataire intervient. */
  when?: string;
  privacyUrl: string;
  website: string;
}

export const LEGAL_PROCESSORS: LegalProcessor[] = [
  {
    key: "supabase",
    entity: "Supabase Pte. Ltd.",
    brand: "Supabase",
    address: "65 Chulia Street, #38-02/03, OCBC Centre, Singapour 049513",
    dataLocation: "Irlande (Union européenne), sur l'infrastructure d'Amazon Web Services",
    role: "Base de données, authentification et fonctions serveur",
    privacyUrl: "https://supabase.com/privacy",
    website: "https://supabase.com",
  },
  {
    key: "vercel",
    entity: "Vercel Inc.",
    brand: "Vercel",
    address: "440 N Barranca Avenue #4133, Covina, CA 91723, États-Unis",
    dataLocation: "États-Unis",
    role: "Hébergement du site et de l'application web",
    privacyUrl: "https://vercel.com/legal/privacy-policy",
    website: "https://vercel.com",
  },
  {
    key: "google",
    entity: "Google LLC",
    brand: "Google",
    address: "1600 Amphitheatre Parkway, Mountain View, CA 94043, États-Unis",
    dataLocation: "États-Unis",
    role: "Authentification",
    when: "Uniquement si vous choisissez « Continuer avec Google ».",
    privacyUrl: "https://policies.google.com/privacy",
    website: "https://google.com",
  },
  {
    key: "deepseek",
    entity: "Hangzhou DeepSeek Artificial Intelligence Co., Ltd.",
    brand: "DeepSeek",
    address: "Hangzhou, République populaire de Chine",
    dataLocation: "République populaire de Chine",
    role: "Assistant IA",
    when: "Uniquement lorsque vous utilisez l'assistant IA.",
    privacyUrl: "https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html",
    website: "https://www.deepseek.com",
  },
  {
    key: "saspay",
    entity: "Payix LLC",
    brand: "SasPay",
    address:
      "Siège : Hezonho, Bohicon I, Zou, Bénin (RCCM RB/ABY/25 A 33151) ; société également enregistrée au Nouveau-Mexique, États-Unis",
    dataLocation: "lieu non précisé par SasPay",
    role: "Paiement en ligne des formules (Mobile Money), via des prestataires de paiement agréés",
    when: "Uniquement lorsque vous payez une formule.",
    privacyUrl: "https://saspay.me/confidentialite",
    website: "https://saspay.me",
  },
  {
    key: "resend",
    entity: "Plus Five Five, Inc. (Resend)",
    brand: "Resend",
    address: "2261 Market Street #5039, San Francisco, CA 94114, États-Unis",
    dataLocation: "États-Unis",
    role: "Envoi des emails transactionnels (confirmation de paiement)",
    when: "Uniquement lorsqu'un email vous est envoyé, par exemple après un paiement.",
    privacyUrl: "https://resend.com/legal/privacy-policy",
    website: "https://resend.com",
  },
];

export const legalProcessor = (key: string): LegalProcessor => {
  const p = LEGAL_PROCESSORS.find((x) => x.key === key);
  if (!p) throw new Error(`Prestataire inconnu : ${key}`);
  return p;
};
