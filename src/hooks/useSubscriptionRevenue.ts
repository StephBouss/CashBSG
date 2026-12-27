import { useMemo } from "react";
import { PLAN_ORDER } from "@/lib/plan";
import { computeSubscriptionRevenue } from "@/lib/subscriptionRevenue";
import { useAdminPaidPayments } from "@/hooks/useAdminKpis";
import type { AdminUserRow } from "@/hooks/useAdminDashboard";

/**
 * MRR/ARR des abonnements, calculés à partir des paiements, comptes admin exclus.
 * Les admins viennent de `adminIds` (nouvelle version d'admin-dashboard) ou,
 * à défaut, du drapeau isAdmin de la liste des comptes (ancienne version).
 */
export function useSubscriptionRevenue(users: AdminUserRow[], adminIdList?: string[]) {
  const payments = useAdminPaidPayments();
  const adminIds = useMemo(
    () => new Set(adminIdList ?? users.filter((u) => u.isAdmin).map((u) => u.id)),
    [users, adminIdList],
  );
  const revenue = useMemo(
    () => (payments.data ? computeSubscriptionRevenue(payments.data, adminIds, PLAN_ORDER) : null),
    [payments.data, adminIds],
  );
  return { revenue, isLoading: payments.isLoading, error: payments.error as Error | null };
}
