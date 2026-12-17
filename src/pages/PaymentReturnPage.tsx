import { Link, useSearchParams } from "react-router-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { PageHeader } from "@/components/ui/PageHeader";
import { buttonClass, buttonStyle } from "@/lib/ui/button";
import { PLAN_LABELS } from "@/lib/plan";
import { CONFIRM_MAX_ATTEMPTS, usePaymentConfirmation } from "@/hooks/usePayment";
import { PaymentSuccessDialog } from "@/components/payment/PaymentSuccessDialog";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/**
 * Retour de la page de paiement SasPay. Le statut affiché vient du serveur,
 * qui relit l'état réel chez SasPay : la redirection seule ne prouve rien.
 */
export default function PaymentReturnPage() {
  const [params] = useSearchParams();
  const paymentId = params.get("paiement");
  const { data, isError, error, attempts, refetch, isFetching } = usePaymentConfirmation(paymentId);

  const pending = !data || data.status === "pending";
  const stillWaiting = pending && attempts < CONFIRM_MAX_ATTEMPTS && !isError;

  let icon = "clock";
  let color = "var(--color-primary)";
  let title = "Vérification du paiement…";
  let body: React.ReactNode = "Nous confirmons votre paiement auprès de SasPay. Cela prend en général quelques secondes.";

  if (!paymentId) {
    icon = "alert-triangle";
    color = "#B91C1C";
    title = "Paiement introuvable";
    body = "Ce lien de retour est incomplet. Si vous avez payé, votre formule sera activée dès la confirmation.";
  } else if (isError) {
    icon = "alert-triangle";
    color = "#B91C1C";
    title = "Vérification impossible pour le moment";
    body = `${(error as Error).message} Si vous avez payé, votre formule sera activée dès la confirmation de SasPay.`;
  } else if (data?.status === "paid") {
    icon = "check-circle";
    title = "Paiement confirmé";
    body = (
      <>
        Votre formule <strong>{PLAN_LABELS[data.plan]}</strong> est active
        {data.expiresAt ? <> jusqu&apos;au {dateFormatter.format(new Date(data.expiresAt))}</> : null}. Merci !
      </>
    );
  } else if (data && data.status !== "pending") {
    icon = "alert-triangle";
    color = "#B91C1C";
    title = data.status === "expired" ? "Le délai de paiement est dépassé" : "Paiement non abouti";
    body = "Aucun montant n'a été validé pour cette tentative. Vous pouvez relancer le paiement depuis la page des offres.";
  } else if (!stillWaiting) {
    title = "Paiement en attente de confirmation";
    body =
      "SasPay n'a pas encore confirmé votre paiement. Si vous avez validé l'opération sur votre téléphone, votre formule sera activée automatiquement dès la confirmation ; vous recevrez une notification.";
  }

  return (
    <div className="flex flex-col min-w-0 max-w-xl">
      <PageHeader title={<>Votre <PageHeader.Highlight>paiement</PageHeader.Highlight></>} />
      <GlassCard className="p-6 sm:p-8 flex flex-col items-center text-center gap-4" role="status" aria-live="polite">
        <span
          className="flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}
        >
          <Icon i={icon} size={26} className={stillWaiting && paymentId ? "animate-pulse" : undefined} />
        </span>
        <h2 className="font-headings text-lg font-semibold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
        <div className="flex flex-wrap justify-center gap-3 mt-2">
          {data?.status === "paid" ? (
            <Link to="/app" className={buttonClass("primary")} style={buttonStyle("primary")}>
              Aller à l&apos;accueil
            </Link>
          ) : (
            <>
              {paymentId && !stillWaiting && (
                <button
                  type="button"
                  onClick={() => refetch()}
                  disabled={isFetching}
                  className={buttonClass("primary")}
                  style={buttonStyle("primary")}
                >
                  {isFetching ? "Vérification…" : "Vérifier à nouveau"}
                </button>
              )}
              <Link to="/app/mise-a-niveau" className={buttonClass("glass")} style={buttonStyle("glass")}>
                Retour aux offres
              </Link>
            </>
          )}
        </div>
      </GlassCard>
      {data?.status === "paid" && (
        <PaymentSuccessDialog planLabel={PLAN_LABELS[data.plan] ?? data.plan} expiresAt={data.expiresAt} />
      )}
    </div>
  );
}
