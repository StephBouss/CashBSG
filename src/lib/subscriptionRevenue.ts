// Chiffre d'affaires récurrent des abonnements (MRR / ARR), par formule et par
// abonnement. Calcul pur, sans React ni Supabase.
//
// Même règle que le MRR du tableau de pilotage (_admin_kpis_month,
// supabase/migrations/20261218140000_admin_business_kpis.sql) :
//   - paiements « paid » uniquement, hors codes de test et hors comptes admin ;
//   - pour chaque client, son dernier paiement payé ;
//   - abonnement en cours si ce paiement couvre encore aujourd'hui ;
//   - ramené au mois : annuel ÷ 12, forfait de N mois ÷ N.
// Les mois offerts (sans paiement) ne génèrent pas de chiffre d'affaires.

export interface PaidPaymentRow {
  /** null : compte supprimé, le paiement est conservé comme pièce comptable. */
  user_id: string | null;
  plan: string;
  billing_period: "monthly" | "yearly";
  months: number;
  amount_xaf: number;
  offer_code: string | null;
  plan_expires_at: string | null;
  paid_at: string | null;
}

export interface ActiveSubscription {
  userId: string;
  plan: string;
  billingPeriod: "monthly" | "yearly";
  months: number;
  amountXaf: number;
  /** Contribution au MRR (non arrondie). */
  mrr: number;
  paidAt: string;
  planExpiresAt: string;
}

export interface PlanRevenue {
  plan: string;
  subscribers: number;
  /** Abonnés facturés à l'année. */
  yearly: number;
  mrr: number;
  /** Part du MRR total, entre 0 et 1 (0 si le MRR total est nul). */
  share: number;
  arr: number;
}

export interface SubscriptionRevenue {
  mrr: number;
  arr: number;
  subscribers: number;
  /** Revenu mensuel moyen par abonné payant, ou null sans abonné. */
  arpa: number | null;
  byPlan: PlanRevenue[];
  /** Abonnements en cours, du plus gros contributeur au plus petit. */
  subscriptions: ActiveSubscription[];
}

const TEST_OFFER_CODES = new Set(["test", "test-admin"]);

/** Contribution mensuelle d'un paiement. */
export function monthlyValue(p: Pick<PaidPaymentRow, "billing_period" | "months" | "amount_xaf">): number {
  if (p.billing_period === "yearly") return p.amount_xaf / 12;
  return p.amount_xaf / Math.max(p.months, 1);
}

export function computeSubscriptionRevenue(
  payments: PaidPaymentRow[],
  adminIds: ReadonlySet<string>,
  planOrder: readonly string[],
  now: Date = new Date(),
): SubscriptionRevenue {
  const nowMs = now.getTime();

  // Dernier paiement payé de chaque client (hors tests, hors admins).
  const latest = new Map<string, PaidPaymentRow>();
  for (const p of payments) {
    // Un compte supprimé n'a plus d'abonnement en cours.
    if (!p.user_id || !p.paid_at || TEST_OFFER_CODES.has(p.offer_code ?? "") || adminIds.has(p.user_id)) continue;
    if (new Date(p.paid_at).getTime() > nowMs) continue;
    const cur = latest.get(p.user_id);
    if (!cur || new Date(p.paid_at).getTime() > new Date(cur.paid_at as string).getTime()) latest.set(p.user_id, p);
  }

  const subscriptions: ActiveSubscription[] = [];
  for (const [userId, p] of latest) {
    if (!p.plan_expires_at || new Date(p.plan_expires_at).getTime() <= nowMs) continue;
    subscriptions.push({
      userId,
      plan: p.plan,
      billingPeriod: p.billing_period,
      months: p.months,
      amountXaf: p.amount_xaf,
      mrr: monthlyValue(p),
      paidAt: p.paid_at as string,
      planExpiresAt: p.plan_expires_at,
    });
  }
  subscriptions.sort((a, b) => b.mrr - a.mrr || a.planExpiresAt.localeCompare(b.planExpiresAt));

  const rawMrr = subscriptions.reduce((s, x) => s + x.mrr, 0);
  const mrr = Math.round(rawMrr);

  const plans = new Map<string, { subscribers: number; yearly: number; mrr: number }>();
  for (const s of subscriptions) {
    const acc = plans.get(s.plan) ?? { subscribers: 0, yearly: 0, mrr: 0 };
    acc.subscribers += 1;
    if (s.billingPeriod === "yearly") acc.yearly += 1;
    acc.mrr += s.mrr;
    plans.set(s.plan, acc);
  }
  const rank = (plan: string) => {
    const i = planOrder.indexOf(plan);
    return i === -1 ? planOrder.length : i;
  };
  const byPlan: PlanRevenue[] = [...plans.entries()]
    .map(([plan, a]) => ({
      plan,
      subscribers: a.subscribers,
      yearly: a.yearly,
      mrr: Math.round(a.mrr),
      share: rawMrr > 0 ? a.mrr / rawMrr : 0,
      arr: Math.round(a.mrr * 12),
    }))
    .sort((a, b) => rank(a.plan) - rank(b.plan) || a.plan.localeCompare(b.plan));

  return {
    mrr,
    arr: Math.round(rawMrr * 12),
    subscribers: subscriptions.length,
    arpa: subscriptions.length > 0 ? Math.round(rawMrr / subscriptions.length) : null,
    byPlan,
    subscriptions,
  };
}

/** Libellé de facturation : « Mensuel », « Annuel », « 3 mois ». */
export function billingLabel(s: Pick<ActiveSubscription, "billingPeriod" | "months">): string {
  if (s.billingPeriod === "yearly") return "Annuel";
  return s.months > 1 ? `${s.months} mois` : "Mensuel";
}
