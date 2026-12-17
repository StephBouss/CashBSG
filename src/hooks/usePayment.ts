import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { Plan } from "@/types/budget";

export type BillingPeriod = "monthly" | "yearly";
export type PaymentStatus = "pending" | "paid" | "failed" | "expired" | "cancelled";

interface ConfirmResult {
  status: PaymentStatus;
  plan: Plan;
  expiresAt: string | null;
}

/** Message d'erreur renvoyé par une fonction Edge (corps JSON { error }). */
async function edgeError(error: unknown, fallback: string): Promise<Error> {
  const context = (error as { context?: Response })?.context;
  if (context && typeof context.json === "function") {
    const body = await context.json().catch(() => null);
    if (body?.error) return new Error(body.error);
  }
  return new Error(fallback);
}

/**
 * Démarre un paiement SasPay et redirige vers la page de paiement hébergée.
 * Le prix est calculé côté serveur : seuls la formule et la période partent.
 */
/**
 * Montant de l'offre test (app_settings.payment_test, migrations 20261217100000
 * et 20261217110000). Garder aligné avec le serveur ; à retirer après le test.
 */
export const ADMIN_TEST_AMOUNT_XAF = 200;

/** Page de l'app qui lance le paiement de test (ouverte aux testeurs si « public »). */
export const TEST_PAYMENT_PATH = "/app/test-paiement";

export type PaymentTest = { enabled: boolean; amountXaf: number; public: boolean };

/** Réglage du paiement de test, lisible sans connexion (get_payment_test). */
export function usePaymentTest() {
  return useQuery({
    queryKey: ["payment-test"],
    staleTime: 60_000,
    queryFn: async (): Promise<PaymentTest> => {
      const { data, error } = await supabase.rpc("get_payment_test");
      if (error) throw error;
      const row = (data ?? {}) as { enabled?: boolean; amount_xaf?: number; public?: boolean };
      return { enabled: !!row.enabled, amountXaf: row.amount_xaf ?? 0, public: !!row.public };
    },
  });
}

export function useStartCheckout() {
  return useMutation({
    mutationFn: async ({ plan, period }: { plan: Plan; period: BillingPeriod }) => {
      const { data, error } = await supabase.functions.invoke("saspay-checkout", { body: { plan, period } });
      if (error) throw await edgeError(error, "Le paiement n'a pas pu démarrer. Réessayez dans un instant.");
      if (!data?.checkoutUrl) throw new Error("Le paiement n'a pas pu démarrer. Réessayez dans un instant.");
      return data as { paymentId: string; checkoutUrl: string };
    },
    onSuccess: ({ checkoutUrl }) => {
      window.location.assign(checkoutUrl);
    },
  });
}

/** Intervalle et durée de la vérification au retour de la page de paiement. */
export const CONFIRM_POLL_MS = 4000;
export const CONFIRM_MAX_ATTEMPTS = 30;

/**
 * État d'un paiement au retour : le serveur relit l'état réel chez SasPay.
 * Revérifie tant que le paiement est en attente, dans la limite de
 * CONFIRM_MAX_ATTEMPTS (le webhook prend ensuite le relais).
 */
export function usePaymentConfirmation(paymentId: string | null) {
  const queryClient = useQueryClient();
  const queryKey = ["payment-confirmation", paymentId];
  const query = useQuery({
    queryKey,
    enabled: !!paymentId,
    retry: 1,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<ConfirmResult> => {
      const { data, error } = await supabase.functions.invoke("saspay-confirm", { body: { paymentId } });
      if (error) throw await edgeError(error, "Impossible de vérifier le paiement pour le moment.");
      const result = data as ConfirmResult;
      if (result.status === "paid") {
        // La formule vient d'être activée : profil, limites et notifications changent.
        queryClient.invalidateQueries({ queryKey: ["profile"] });
        queryClient.invalidateQueries({ queryKey: ["notifications"] });
        queryClient.invalidateQueries({ queryKey: ["payments"] });
      }
      return result;
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status && status !== "pending") return false;
      return query.state.dataUpdateCount < CONFIRM_MAX_ATTEMPTS ? CONFIRM_POLL_MS : false;
    },
  });
  // Nombre de vérifications faites (le résultat de useQuery ne l'expose pas).
  const attempts = queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0;
  return { ...query, attempts };
}

/**
 * Nombre de paiements déjà réglés avec la remise de fin de test : la remise ne
 * vaut que pour les `offerMonths` premiers paiements (même règle que
 * prepare_payment côté serveur, qui reste seul juge du prix).
 */
export function useUsedOfferPayments(enabled: boolean) {
  return useQuery({
    queryKey: ["payments", "offer-used"],
    enabled,
    queryFn: async (): Promise<number> => {
      const { count, error } = await supabase
        .from("payments")
        .select("id", { count: "exact", head: true })
        .eq("status", "paid")
        .like("offer_code", "beta%");
      if (error) throw error;
      return count ?? 0;
    },
  });
}
