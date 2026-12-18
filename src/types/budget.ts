export type CategoryType = "revenu" | "depense";

export interface Category {
  id: string;
  userId: string;
  nom: string;
  type: CategoryType;
  couleur: string | null;
  icone: string | null;
}

export interface Income {
  id: string;
  userId: string;
  categoryId: string | null;
  nom: string;
  montant: number;
  frequence: string | null;
  date: string;
  /** Modèle récurrent dont la ligne est une occurrence (null = ponctuelle). */
  recurringId?: string | null;
}

export type ExpenseStatut = "paye" | "a_venir" | "en_retard";

export interface Expense {
  id: string;
  userId: string;
  categoryId: string | null;
  nom: string;
  montant: number;
  dateEcheance: string;
  priorite: string | null;
  statut: ExpenseStatut;
  datePaiement: string | null;
  /** Modèle récurrent dont la ligne est une occurrence (null = ponctuelle). */
  recurringId?: string | null;
}

export interface TrackedExpense {
  id: string;
  userId: string;
  nom: string;
  categoryId: string;
  montant: number;
  createdAt: string;
}

export type Plan = "free" | "essentiel" | "pro" | "duo" | "business";

export interface Profile {
  id: string;
  nom: string | null;
  /** Prénom et nom de famille ; `nom` (affichage) est recalculé par la base dès que les deux sont remplis. */
  prenom: string | null;
  nomFamille: string | null;
  /** Date d'acceptation des CGU et de la politique de confidentialité. */
  termsAcceptedAt: string | null;
  devise: string;
  langue: string;
  theme: string;
  pays: string | null;
  isAdmin: boolean;
  plan: Plan;
  planExpiresAt: string | null;
  /** Tarif fondateur bloqué à vie (posé à l'activation, non modifiable par le client). */
  founderPriceLocked: boolean;
  whatsapp: string | null;
  /** Date du consentement exprès à l'assistant IA (DeepSeek, Chine). null = pas de consentement. */
  aiConsentAt: string | null;
  /** Date du choix de formule ; null = nouveau compte à envoyer sur la page de choix. */
  planChosenAt: string | null;
}

export interface Goal {
  id: string;
  userId: string;
  label: string;
  icone: string;
  couleur: string;
  montantCible: number;
  montantEpargne: number;
  dateCible: string | null;
  contributionMensuelle: number;
}

export type SavingsAccountType = "epargne" | "investissement";
export type SavingsContributionMode = "montant" | "pourcentage";

export interface SavingsAccount {
  id: string;
  userId: string;
  type: SavingsAccountType;
  nom: string;
  mode: SavingsContributionMode;
  montantFixe: number | null;
  pourcentage: number | null;
  categoryId: string | null;
  createdAt: string;
}

export interface SavingsMovement {
  id: string;
  userId: string;
  accountId: string;
  montant: number;
  date: string;
}

export type AiMessageRole = "user" | "assistant";

export interface AiMessage {
  id: string;
  userId: string;
  role: AiMessageRole;
  content: string;
  createdAt: string;
}
