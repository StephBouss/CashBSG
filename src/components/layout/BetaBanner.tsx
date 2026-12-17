import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { formatBetaDate, isBetaTester, useBetaTest } from "@/hooks/useBetaTest";
import { effectivePlan, formatFcfa } from "@/lib/plan";
import { TEST_PAYMENT_PATH, usePaymentTest } from "@/hooks/usePayment";

function readDismissed(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Stockage indisponible (navigation privée) : le bandeau reviendra, sans gravité.
  }
}

/**
 * Bandeau en haut de l'application :
 * - pendant la phase de test : rappel de la date de fin + « Donner mon avis » ;
 * - après le test : offre de lancement (-30 %) pour les testeurs repassés en Gratuit.
 * Masquable ; le choix est retenu dans ce navigateur.
 */
export function BetaBanner() {
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: beta } = useBetaTest();
  // Paiement de test SasPay (admins, ou tous si « public ») : à retirer après le test.
  const { data: paymentTest } = usePaymentTest();
  const showPaymentTest =
    !!paymentTest?.enabled && paymentTest.amountXaf > 0 && (paymentTest.public || !!profile?.isAdmin);

  const mode = !beta
    ? null
    : beta.active
    ? "test"
    : beta.offerActive &&
      isBetaTester(user?.created_at, beta.endsAt) &&
      profile &&
      effectivePlan(profile.plan, profile.planExpiresAt) === "free"
    ? "offer"
    : null;
  const storageKey = `iwadu.beta-banner.${mode}.${beta?.endsAt ?? ""}`;
  const [dismissed, setDismissed] = useState(() => readDismissed(storageKey));

  if (!mode || !beta || dismissed || readDismissed(storageKey)) return null;

  const close = () => {
    writeDismissed(storageKey);
    setDismissed(true);
  };

  return (
    <div
      className="flex items-center gap-3 px-4 md:px-8 py-2.5 text-sm"
      style={{
        background: "linear-gradient(90deg, var(--highlight-from), var(--highlight-to))",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        borderBottom: "1px solid var(--highlight-border)",
        color: "var(--color-foreground)",
      }}
      role="status"
    >
      <Icon i={mode === "test" ? "sparkles" : "gift"} size={16} style={{ flexShrink: 0, color: "var(--color-primary-dark)" }} />
      <p className="flex-1 min-w-0">
        {mode === "test" ? (
          <>
            <strong>Phase de test</strong> : tout est gratuit jusqu&apos;au {formatBetaDate(beta.endsAt)}.{" "}
            <Link to="/app/avis" className="underline font-semibold">
              Donner mon avis
            </Link>
            {showPaymentTest && paymentTest && (
              <>
                {" · "}
                <Link to={TEST_PAYMENT_PATH} className="underline font-semibold">
                  Tester le paiement ({formatFcfa(paymentTest.amountXaf)})
                </Link>
              </>
            )}
          </>
        ) : (
          <>
            <strong>Merci d&apos;avoir testé !</strong> Essentiel et Pro à -{beta.offerDiscountPct} % pendant{" "}
            {beta.offerMonths} mois, jusqu&apos;au {formatBetaDate(beta.offerValidUntil)}.{" "}
            <Link to="/app/mise-a-niveau" className="underline font-semibold">
              Voir l&apos;offre
            </Link>
          </>
        )}
      </p>
      <button type="button" onClick={close} aria-label="Masquer le bandeau" className="w-8 h-8 flex items-center justify-center rounded-lg flex-shrink-0">
        <Icon i="x" size={14} />
      </button>
    </div>
  );
}
