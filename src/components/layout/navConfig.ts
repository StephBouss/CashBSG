import type { Plan } from "@/types/budget";

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  /** Fond plein orange : ce qui demande une action quotidienne. */
  highlight?: "action";
  /** Affichée seulement si l'interrupteur général des jeux est ouvert. */
  requires?: "games";
}

/** Toutes les pages de l'espace utilisateur, dans l'ordre de la barre latérale. */
export const NAV_ITEMS: NavItem[] = [
  { to: "/app", label: "Accueil", icon: "layout-dashboard", end: true },
  { to: "/app/revenus", label: "Revenus", icon: "trending-up" },
  { to: "/app/depenses", label: "Dépenses", icon: "credit-card" },
  { to: "/app/tracker", label: "Tracker", icon: "zap", highlight: "action" },
  { to: "/app/finances", label: "Finances", icon: "piggy-bank" },
  { to: "/app/objectifs", label: "Objectifs", icon: "target" },
  { to: "/app/jeux", label: "Jeux", icon: "star", requires: "games" },
  { to: "/app/rapports", label: "Rapports", icon: "bar-chart-2" },
  { to: "/app/conseiller-ia", label: "Iwadu", icon: "bot" },
  { to: "/app/parametres", label: "Paramètres", icon: "settings" },
];

function byPath(to: string): NavItem {
  const item = NAV_ITEMS.find((i) => i.to === to);
  if (!item) throw new Error(`Page inconnue dans la navigation : ${to}`);
  return item;
}

/** Pages visibles selon l'interrupteur général des jeux. */
export function visibleNavItems(items: NavItem[], { gamesOn }: { gamesOn: boolean }): NavItem[] {
  return items.filter((i) => i.requires !== "games" || gamesOn);
}

/** Barre mobile : deux onglets, le bouton « + », un onglet, puis « Plus ». */
export const MOBILE_TABS = {
  left: [byPath("/app"), byPath("/app/tracker")],
  right: [byPath("/app/objectifs")],
};

/** Pages du panneau « Plus » : tout ce qui n'est pas dans la barre mobile. */
export function moreSheetItems({ gamesOn = false }: { gamesOn?: boolean } = {}): NavItem[] {
  const tabs = new Set([...MOBILE_TABS.left, ...MOBILE_TABS.right].map((i) => i.to));
  return visibleNavItems(NAV_ITEMS, { gamesOn }).filter((i) => !tabs.has(i.to));
}

/** Pendant la phase de test, « Donner mon avis » remplace « Mettre à niveau ». */
export function upgradeLink({ betaActive, plan }: { betaActive: boolean; plan: Plan | undefined }) {
  if (betaActive) return { to: "/app/avis", label: "Donner mon avis", icon: "message-circle", tone: "beta" as const };
  if (plan && plan !== "pro") return { to: "/app/mise-a-niveau", label: "Mettre à niveau", icon: "rocket", tone: "upgrade" as const };
  return null;
}
