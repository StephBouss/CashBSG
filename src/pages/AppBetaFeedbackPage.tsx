import { BetaFeedbackForm } from "@/components/feedback/BetaFeedbackForm";
import { useProfile } from "@/hooks/useProfile";
import { MARKET_COUNTRIES } from "@/lib/betaMarket";

/** /app/avis : même formulaire que la page publique, prérempli avec le profil. */
export default function AppBetaFeedbackPage() {
  const { data: profile } = useProfile();
  if (!profile) return null;
  const country = MARKET_COUNTRIES.some((c) => c.code === profile.pays) ? profile.pays! : "GA";

  return (
    <div className="flex flex-col min-w-0 max-w-3xl">
      <div className="mb-6">
        <h1 className="text-2xl font-headings font-semibold text-foreground">Donner mon avis</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Vous testez Iwadu Cash : dites-nous ce qui vous plaît, ce qu&apos;il faut changer ou ajouter.
        </p>
      </div>
      <BetaFeedbackForm defaultName={profile.nom ?? ""} defaultCountry={country} />
    </div>
  );
}
