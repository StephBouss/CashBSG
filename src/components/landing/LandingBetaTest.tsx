import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/landing/Reveal";
import { formatBetaDate, type BetaTest } from "@/hooks/useBetaTest";
import { useProfile } from "@/hooks/useProfile";
import { ADMIN_TEST_AMOUNT_XAF, useStartCheckout } from "@/hooks/usePayment";
import { formatFcfa } from "@/lib/plan";

const unlocked = [
  "Revenus, dépenses et tracker illimités",
  "Épargne, investissements et objectifs sans limite",
  "Rapports avancés et export de vos données",
  "Toutes les fonctionnalités Pro débloquées",
];

/**
 * Remplace la section Tarifs pendant la phase de test (app_settings.beta_test).
 * Les tarifs reviennent automatiquement à la fin du test.
 */
export function LandingBetaTest({ beta }: { beta: BetaTest }) {
  const endDate = formatBetaDate(beta.endsAt);
  // Test du paiement SasPay : visible seulement pour un admin connecté.
  const { data: profile } = useProfile();
  const checkout = useStartCheckout();
  return (
    <div
      id="test"
      className="relative overflow-hidden px-8 md:px-16 py-24"
      style={{ background: "linear-gradient(160deg, #0F1C2B 0%, #16283C 100%)", colorScheme: "dark" }}
    >
      <div
        className="absolute pointer-events-none animate-blob"
        style={{ top: "-100px", left: "50%", transform: "translateX(-50%)", width: "560px", height: "560px", borderRadius: "50%", background: "radial-gradient(circle, rgba(16,185,129,0.16) 0%, transparent 70%)" }}
      />
      <Reveal>
        <div className="text-center mb-12 relative z-10 max-w-2xl mx-auto">
          <div
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest mb-5"
            style={{ background: "rgba(16,185,129,0.18)", border: "1px solid rgba(16,185,129,0.4)", color: "#34D399" }}
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: "#34D399" }} />
              <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: "#34D399" }} />
            </span>
            Phase de test
          </div>
          <h2 className="font-headings font-semibold mb-4" style={{ fontSize: "36px", color: "#FFFFFF", lineHeight: 1.15 }}>
            Testez Iwadu Cash gratuitement
            {endDate && (
              <>
                <br />
                <span style={{ color: "#34D399" }}>jusqu&apos;au {endDate}</span>
              </>
            )}
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.68)" }}>
            Pendant un mois, toute l&apos;application est ouverte, sans carte ni paiement. En échange, dites-nous ce
            que vous en pensez : vos retours décident de la suite.
          </p>
        </div>
      </Reveal>

      <Reveal delay={120}>
        <div
          className="relative z-10 max-w-3xl mx-auto rounded-3xl p-8 md:p-10 grid gap-8 md:grid-cols-2"
          style={{
            background: "linear-gradient(135deg, rgba(16,185,129,0.14), rgba(16,185,129,0.10))",
            border: "1px solid rgba(255,255,255,0.14)",
            boxShadow: "0 24px 64px rgba(0,0,0,0.28)",
          }}
        >
          <ul className="flex flex-col gap-3">
            {unlocked.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm" style={{ color: "rgba(255,255,255,0.88)" }}>
                <Icon i="check" size={16} style={{ color: "#34D399", flexShrink: 0, marginTop: "2px" }} />
                <span>{item}</span>
              </li>
            ))}
            {beta.aiWeeklyLimit != null && (
              <li className="flex items-start gap-3 text-sm" style={{ color: "rgba(255,255,255,0.88)" }}>
                <Icon i="bot" size={16} style={{ color: "#34D399", flexShrink: 0, marginTop: "2px" }} />
                <span>
                  Conseiller IA Iwadu : <strong>{beta.aiWeeklyLimit} questions par semaine</strong>
                </span>
              </li>
            )}
          </ul>

          <div className="flex flex-col justify-center gap-4">
            <p className="font-headings font-bold" style={{ fontSize: "44px", lineHeight: 1, color: "#FFFFFF" }}>
              0 <span style={{ fontSize: "20px", color: "#34D399" }}>FCFA</span>
            </p>
            <p className="text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>
              Pendant toute la phase de test. Vos données sont conservées après le test.
            </p>
            <Link
              to="/signup"
              className="text-center px-6 py-3.5 rounded-xl text-sm font-semibold text-white transition-transform duration-200 hover:scale-105 active:scale-95"
              style={{ background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 8px 28px rgba(16,185,129,0.35)" }}
            >
              Créer mon compte de test
            </Link>
            <Link
              to="/avis"
              className="text-center px-6 py-3.5 rounded-xl text-sm font-semibold transition-transform duration-200 hover:scale-105 active:scale-95"
              style={{ color: "#34D399", border: "1.5px solid rgba(52,211,153,0.6)" }}
            >
              Donner mon avis
            </Link>
            {profile?.isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => checkout.mutate({ plan: "essentiel", period: "monthly" })}
                  disabled={checkout.isPending}
                  className="text-center px-6 py-3.5 rounded-xl text-sm font-semibold transition-transform duration-200 hover:scale-105 active:scale-95 disabled:opacity-60 disabled:hover:scale-100"
                  style={{ color: "#FFFFFF", border: "1.5px dashed rgba(52,211,153,0.7)", background: "rgba(16,185,129,0.12)" }}
                >
                  {checkout.isPending ? "Redirection vers le paiement…" : `Tester le paiement (${formatFcfa(ADMIN_TEST_AMOUNT_XAF)})`}
                </button>
                {checkout.isError && (
                  <p role="alert" className="text-xs text-center" style={{ color: "#FCA5A5" }}>
                    {checkout.error.message}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </Reveal>
    </div>
  );
}
