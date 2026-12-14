import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { REFERENCE_QUERY_OPTIONS } from "@/lib/queryConfig";
import type { Plan } from "@/types/budget";

/**
 * Phase de test (app_settings.beta_test, lu via get_beta_test, sans connexion).
 * Tant que `active` est vrai : tarifs masqués, section Test affichée.
 * Une fois le test fini, `offerActive` ouvre l'offre de lancement.
 */
export interface BetaTest {
  active: boolean;
  endsAt: string | null;
  aiWeeklyLimit: number | null;
  offerActive: boolean;
  offerDiscountPct: number;
  offerMonths: number;
  offerPlans: Plan[];
  offerValidUntil: string | null;
}

interface BetaTestRow {
  active: boolean;
  ends_at: string | null;
  ai_weekly_limit: number | null;
  offer_active: boolean;
  offer_discount_pct: number | null;
  offer_months: number | null;
  offer_plans: string[] | null;
  offer_valid_until: string | null;
}

export function toBetaTest(row: BetaTestRow | undefined | null): BetaTest {
  return {
    active: !!row?.active,
    endsAt: row?.ends_at ?? null,
    aiWeeklyLimit: row?.ai_weekly_limit ?? null,
    offerActive: !!row?.offer_active,
    offerDiscountPct: row?.offer_discount_pct ?? 0,
    offerMonths: row?.offer_months ?? 0,
    offerPlans: (row?.offer_plans ?? []) as Plan[],
    offerValidUntil: row?.offer_valid_until ?? null,
  };
}

export function useBetaTest() {
  return useQuery({
    queryKey: ["beta-test"],
    ...REFERENCE_QUERY_OPTIONS,
    queryFn: async (): Promise<BetaTest> => {
      const { data, error } = await supabase.rpc("get_beta_test");
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as BetaTestRow | undefined;
      return toBetaTest(row);
    },
  });
}

/** Prix réduit de l'offre de fin de test, arrondi à 50 FCFA (2 500 → 1 750, 5 000 → 3 500). */
export function discountedPrice(price: number, discountPct: number): number {
  return Math.round((price * (100 - discountPct)) / 100 / 50) * 50;
}

/** Le compte a-t-il été créé pendant la phase de test (donc éligible à l'offre) ? */
export function isBetaTester(userCreatedAt: string | undefined | null, endsAt: string | null): boolean {
  if (!userCreatedAt || !endsAt) return false;
  return new Date(userCreatedAt).getTime() <= new Date(endsAt).getTime();
}

const endDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Africa/Libreville",
});

/** « 15 janvier 2027 » (heure de Libreville). */
export function formatBetaDate(iso: string | null): string {
  return iso ? endDateFormatter.format(new Date(iso)) : "";
}
