import { BetaFeedbackForm } from "@/components/feedback/BetaFeedbackForm";
import { useProfile } from "@/hooks/useProfile";
import { MARKET_COUNTRIES } from "@/lib/betaMarket";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";

/** /app/avis : même formulaire que la page publique, prérempli avec le profil. */
export default function AppBetaFeedbackPage() {
  const { data: profile } = useProfile();
  if (!profile) return null;
  const country = MARKET_COUNTRIES.some((c) => c.code === profile.pays) ? profile.pays! : "GA";

  return (
    <div className="flex flex-col min-w-0 max-w-3xl">
      <PageHeader
        badge={
          <Pill tone="action">
            <Icon i="message-circle" size={12} />
            Phase de test
          </Pill>
        }
        title={
          <>
            Votre <PageHeader.Highlight>avis</PageHeader.Highlight> compte
          </>
        }
        subtitle="Vous testez Iwadu Cash : dites-nous ce qui vous plaît, ce qu'il faut changer ou ajouter."
      />
      <BetaFeedbackForm defaultName={profile.nom ?? ""} defaultCountry={country} />
    </div>
  );
}
