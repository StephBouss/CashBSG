import { Link } from "react-router-dom";
import { BetaFeedbackForm } from "@/components/feedback/BetaFeedbackForm";
import { formatBetaDate, useBetaTest } from "@/hooks/useBetaTest";
import logoFull from "@/assets/logo-full.svg";

/** Page publique /avis : avis des testeurs, sans compte. */
export default function BetaFeedbackPage() {
  const { data: beta } = useBetaTest();
  const endDate = beta?.active ? formatBetaDate(beta.endsAt) : "";

  return (
    <div className="min-h-screen font-body" style={{ background: "linear-gradient(160deg, #EAF0FA 0%, #EEF0F5 45%, #EBF0EC 100%)" }}>
      <header className="flex items-center justify-between px-5 md:px-16 py-5">
        <Link to="/" aria-label="Retour à l'accueil">
          <img src={logoFull} alt="Iwadu Cash" className="h-10 md:h-12" />
        </Link>
        <Link
          to="/signup"
          className="px-4 py-2.5 rounded-xl text-sm font-semibold text-white"
          style={{ background: "linear-gradient(135deg, #10B981, #059669)" }}
        >
          Tester l&apos;application
        </Link>
      </header>

      <main className="max-w-3xl mx-auto px-4 pb-20 pt-4">
        <div className="text-center mb-8">
          <span
            className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest mb-4"
            style={{ background: "rgba(245,158,11,0.15)", border: "1px solid rgba(217,119,6,0.35)", color: "#B45309" }}
          >
            Phase de test{endDate && ` · jusqu'au ${endDate}`}
          </span>
          <h1 className="font-headings font-semibold text-foreground" style={{ fontSize: "32px", lineHeight: 1.15 }}>
            Votre avis sur Iwadu Cash
          </h1>
          <p className="text-sm text-muted-foreground mt-3 max-w-xl mx-auto">
            Deux minutes pour nous dire ce que vous pensez de l&apos;application, ce qu&apos;il faut changer ou
            ajouter, et comment elle pourrait s&apos;adapter à votre pays.
          </p>
        </div>
        <BetaFeedbackForm />
      </main>
    </div>
  );
}
