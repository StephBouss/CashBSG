import { Link } from "react-router-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { buttonClass, buttonStyle } from "@/lib/ui/button";
import { formatFcfa } from "@/lib/plan";
import { useProfile } from "@/hooks/useProfile";
import { usePaymentTest, useStartCheckout } from "@/hooks/usePayment";

/**
 * Paiement de test SasPay (app_settings.payment_test) : Essentiel 1 mois pour
 * un petit montant, ouvert aux testeurs quand « public » est vrai. Temporaire.
 */
export default function TestPaymentPage() {
  const { data: profile } = useProfile();
  const { data: test, isLoading } = usePaymentTest();
  const checkout = useStartCheckout();

  if (isLoading || !profile) return null;
  const open = !!test?.enabled && test.amountXaf > 0 && (test.public || profile.isAdmin);

  return (
    <div className="flex flex-col min-w-0 max-w-xl">
      <PageHeader title={<>Test du <PageHeader.Highlight>paiement</PageHeader.Highlight></>} />
      <GlassCard className="p-6 sm:p-8 flex flex-col gap-4" style={{ border: "2px dashed #047857" }}>
        {open && test ? (
          <>
            <p className="text-sm text-muted-foreground">
              Merci de nous aider à tester le paiement en ligne ! Vous payez{" "}
              <strong className="text-foreground">{formatFcfa(test.amountXaf)}</strong> en Mobile Money sur la page
              sécurisée de SasPay, et la formule <strong className="text-foreground">Essentiel</strong> est activée
              pour 1 mois.
            </p>
            <p className="font-headings font-bold text-foreground" style={{ fontSize: "36px", lineHeight: 1 }}>
              {formatFcfa(test.amountXaf)}
            </p>
            <button
              type="button"
              onClick={() => checkout.mutate({ plan: "essentiel", period: "monthly" })}
              disabled={checkout.isPending}
              className={buttonClass("primary")}
              style={buttonStyle("primary")}
            >
              {checkout.isPending ? "Redirection vers le paiement…" : `Payer ${formatFcfa(test.amountXaf)}`}
            </button>
            {checkout.isError && (
              <p role="alert" className="text-sm" style={{ color: "var(--color-danger)" }}>
                {checkout.error.message}
              </p>
            )}
            <p className="text-xs text-muted-foreground">Un seul paiement de test par compte.</p>
          </>
        ) : (
          <>
            <p className="flex items-center gap-2 font-semibold text-foreground">
              <Icon i="info" size={16} /> Le test du paiement est terminé.
            </p>
            <Link to="/app" className={buttonClass("glass")} style={buttonStyle("glass")}>
              Retour à l&apos;accueil
            </Link>
          </>
        )}
      </GlassCard>
    </div>
  );
}
