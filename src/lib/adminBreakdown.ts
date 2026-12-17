import type { AdminPlan, AdminUserRow } from "@/hooks/useAdminDashboard";

/** Statistiques d'un groupe de comptes (par devise ou par offre). */
export interface AccountGroup<K extends string> {
  key: K;
  users: AdminUserRow[];
  count: number;
  pct: number;
  actifs: number;
  admins: number;
  revenusMois: number;
  depensesMois: number;
  messagesIaMois: number;
  objectifs: number;
  objectifsAtteints: number;
}

function summarize<K extends string>(key: K, users: AdminUserRow[], total: number): AccountGroup<K> {
  const sum = (f: (u: AdminUserRow) => number) => users.reduce((s, u) => s + f(u), 0);
  return {
    key,
    users,
    count: users.length,
    pct: total > 0 ? Math.round((users.length / total) * 100) : 0,
    actifs: users.filter((u) => u.status === "actif").length,
    admins: users.filter((u) => u.isAdmin).length,
    revenusMois: sum((u) => u.revenusMois),
    depensesMois: sum((u) => u.depensesMois),
    messagesIaMois: sum((u) => u.messagesIaMois),
    objectifs: sum((u) => u.objectifs),
    objectifsAtteints: sum((u) => u.objectifsAtteints),
  };
}

/** Regroupe les comptes par clé, du groupe le plus grand au plus petit. */
export function groupAccounts<K extends string>(users: AdminUserRow[], keyOf: (u: AdminUserRow) => K): AccountGroup<K>[] {
  const map = new Map<K, AdminUserRow[]>();
  for (const u of users) {
    const k = keyOf(u);
    map.set(k, [...(map.get(k) ?? []), u]);
  }
  return [...map.entries()]
    .map(([k, list]) => summarize(k, list, users.length))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export const isPaidPlan = (plan: AdminPlan) => plan !== "free";

const DAY = 86_400_000;

/** Chiffres clés des inscriptions, à la date `now`. */
export function signupStats(users: AdminUserRow[], now: Date = new Date()) {
  const since = (days: number) => users.filter((u) => now.getTime() - new Date(u.createdAt).getTime() <= days * DAY).length;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return {
    last7: since(7),
    last30: since(30),
    thisMonth: users.filter((u) => new Date(u.createdAt).getTime() >= monthStart).length,
    neverSignedIn: users.filter((u) => !u.lastSignInAt).length,
    actifs: users.filter((u) => u.status === "actif").length,
  };
}

/** Comptes du plus récent au plus ancien. */
export function byNewest(users: AdminUserRow[]): AdminUserRow[] {
  return [...users].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
