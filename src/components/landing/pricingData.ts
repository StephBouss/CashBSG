export interface PricingItem {
  label: string;
  valeur: number;
}

const essentielItems: PricingItem[] = [
  { label: "Gestion illimitée des revenus", valeur: 50000 },
  { label: "Gestion des dépenses & échéances", valeur: 35000 },
  { label: "Épargne & investissement personnels", valeur: 40000 },
  { label: "Objectifs financiers illimités", valeur: 35000 },
  { label: "Rapports & statistiques détaillés", valeur: 25000 },
  { label: "Historique complet & synchronisation cloud", valeur: 25000 },
  { label: "Sauvegarde sécurisée des données", valeur: 15000 },
];

const gratuitLabels = new Set([
  "Gestion illimitée des revenus",
  "Gestion des dépenses & échéances",
  "Épargne & investissement personnels",
  "Rapports & statistiques détaillés",
  "Sauvegarde sécurisée des données",
]);
const gratuitItems: PricingItem[] = essentielItems.filter((item) => gratuitLabels.has(item.label));

const iaItem: PricingItem = { label: "Assistant IA personnalisé (conseils & analyses)", valeur: 25000 };

const businessItems: PricingItem[] = [
  { label: "Accompagnement prioritaire", valeur: 20000 },
  { label: "Accès anticipé aux nouvelles fonctionnalités", valeur: 10000 },
];

export const priceFormatter = new Intl.NumberFormat("fr-FR");

export function totalValeur(items: PricingItem[]) {
  return items.reduce((sum, item) => sum + item.valeur, 0);
}

export interface Plan {
  key: string;
  title: string;
  subtitle: string;
  items: PricingItem[];
  prixAppel: number;
  /** Prix "avant réduction" affiché barré — uniquement sur l'offre populaire. */
  prixBarre?: number;
  featured: boolean;
  free: boolean;
}

export const plans: Plan[] = [
  {
    key: "gratuit",
    title: "Iwadu Free",
    subtitle: "Pour découvrir Iwadu Cash",
    items: gratuitItems,
    prixAppel: 0,
    featured: false,
    free: true,
  },
  {
    key: "essentiel",
    title: "Iwadu Essentiel",
    subtitle: "Tout ce qu'il faut pour démarrer",
    items: essentielItems,
    prixAppel: 5000,
    featured: false,
    free: false,
  },
  {
    key: "complet",
    title: "Iwadu Pro",
    subtitle: "Tout l'essentiel + l'IA",
    items: [...essentielItems, iaItem],
    prixAppel: 15000,
    prixBarre: 20000,
    featured: true,
    free: false,
  },
  {
    key: "business",
    title: "Iwadu Business",
    subtitle: "Pour aller plus loin, en priorité",
    items: [...essentielItems, iaItem, ...businessItems],
    prixAppel: 25000,
    featured: false,
    free: false,
  },
];
