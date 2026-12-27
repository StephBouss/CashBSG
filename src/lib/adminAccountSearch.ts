import type { AdminPlan, AdminUserRow } from "@/hooks/useAdminDashboard";
import { PLAN_LABELS } from "@/lib/plan";

/** Nombre de comptes affichés par page dans « Tous les comptes ». */
export const ACCOUNTS_PAGE_SIZE = 10;

/** Minuscules, sans accents ni espaces superflus. */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function digitsOf(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Un compte correspond si chaque mot de la recherche apparaît dans son nom,
 * son e-mail, le nom de son offre (« Pro », « Gratuit »…) ou son téléphone.
 * Pour le téléphone, seuls les chiffres comptent : « 07 48 26 06 »,
 * « 0748 » ou « +241 07… » retrouvent +24107482606. Le 0 national en tête
 * est ignoré, puisque le numéro est enregistré au format international.
 */
export function matchesAccount(user: AdminUserRow, query: string): boolean {
  const folded = fold(query);
  if (!folded) return true;

  const text = fold([user.nom ?? "", user.email ?? "", PLAN_LABELS[user.plan] ?? user.plan, user.plan].join(" "));
  const phone = digitsOf(user.whatsapp ?? "");
  const matchesPhone = (value: string) => {
    const digits = digitsOf(value);
    // Au moins 3 chiffres : en dessous, trop de numéros correspondraient.
    if (!phone || digits.length < 3) return false;
    return phone.includes(digits) || phone.includes(digits.replace(/^0+/, ""));
  };

  // Saisie faite uniquement de chiffres et de séparateurs : c'est un numéro,
  // cherché d'un bloc (« 07 48 26 06 » ne se découpe pas en mots).
  if (/^[\d\s().+-]+$/.test(folded)) return matchesPhone(folded) || text.includes(folded);

  return folded.split(" ").every((word) => text.includes(word) || (/^[\d().+-]+$/.test(word) && matchesPhone(word)));
}

export function filterAccounts(users: AdminUserRow[], query: string, plan: AdminPlan | "all" = "all"): AdminUserRow[] {
  return users.filter((u) => (plan === "all" || u.plan === plan) && matchesAccount(u, query));
}

export interface AccountsPage {
  items: AdminUserRow[];
  /** Page affichée, ramenée dans les bornes (1 au minimum). */
  page: number;
  pageCount: number;
  /** Rang du premier et du dernier compte affichés (1-indexés), 0 si aucun. */
  from: number;
  to: number;
  total: number;
}

export function paginateAccounts(users: AdminUserRow[], page: number, size = ACCOUNTS_PAGE_SIZE): AccountsPage {
  const total = users.length;
  const pageCount = Math.max(1, Math.ceil(total / size));
  const current = Math.min(Math.max(1, Math.floor(page) || 1), pageCount);
  const start = (current - 1) * size;
  const items = users.slice(start, start + size);
  return { items, page: current, pageCount, from: total === 0 ? 0 : start + 1, to: start + items.length, total };
}
