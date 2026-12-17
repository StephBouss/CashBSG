import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { buttonClass, buttonStyle } from "@/lib/ui/button";

/** Durée d'affichage de la confirmation avant l'entrée dans l'espace. */
export const PAYMENT_SUCCESS_REDIRECT_SECONDS = 6;

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/**
 * Popup « Paiement réussi » : nom de la formule, compte à rebours, puis
 * redirection vers l'espace utilisateur (ou tout de suite, au clic).
 */
export function PaymentSuccessDialog({ planLabel, expiresAt }: { planLabel: string; expiresAt: string | null }) {
  const navigate = useNavigate();
  const [remaining, setRemaining] = useState(PAYMENT_SUCCESS_REDIRECT_SECONDS);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    buttonRef.current?.focus();
    const timer = window.setInterval(() => setRemaining((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (remaining === 0) navigate("/app", { replace: true });
  }, [remaining, navigate]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: "rgba(0, 0, 0, 0.40)" }}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-success-title"
        aria-describedby="payment-success-body"
        className="w-full max-w-sm rounded-2xl p-6 sm:p-8 text-center flex flex-col items-center gap-4"
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.97)",
          backdropFilter: "blur(40px)",
          boxShadow: "0 24px 64px rgba(4,120,87,0.25)",
        }}
      >
        <span
          className="flex h-16 w-16 items-center justify-center rounded-full"
          style={{ background: "rgba(16,185,129,0.14)", color: "#047857" }}
        >
          <Icon i="check-circle" size={32} />
        </span>
        <h2 id="payment-success-title" className="font-headings text-xl font-semibold text-foreground">
          Paiement réussi !
        </h2>
        <p id="payment-success-body" className="text-sm text-muted-foreground leading-relaxed">
          Votre formule <strong className="text-foreground">{planLabel}</strong> est activée
          {expiresAt ? <> jusqu&apos;au {dateFormatter.format(new Date(expiresAt))}</> : null}. Un email de
          confirmation vient de vous être envoyé.
        </p>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          Redirection vers votre espace dans {remaining} s…
        </p>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => navigate("/app", { replace: true })}
          className={buttonClass("primary")}
          style={buttonStyle("primary")}
        >
          Accéder à mon espace
        </button>
      </div>
    </div>
  );
}
