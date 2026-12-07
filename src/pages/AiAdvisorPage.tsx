import { AIAdvisorChat } from "@/components/ai-advisor/AIAdvisorChat";
import { MonthlyReviewCard } from "@/components/ai-advisor/MonthlyReviewCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { OnboardingLock } from "@/components/onboarding/OnboardingLock";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";
import { AiConsentCard } from "@/components/ai-advisor/AiConsentCard";
import { useProfile } from "@/hooks/useProfile";

export default function AiAdvisorPage() {
  const status = useOnboardingStatus();
  const { data: profile, isLoading: profileLoading } = useProfile();

  return (
    <div className="flex flex-col min-w-0 h-full">
      <div className="mb-6">
        <h1 className="text-2xl font-headings font-semibold text-foreground">
          Iwadu
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Votre conseiller financier IA — obtenez des conseils personnalisés
        </p>
      </div>

      {!status.loading && !status.isComplete ? (
        <OnboardingLock status={status} />
      ) : profileLoading ? null : !profile?.aiConsentAt ? (
        <AiConsentCard />
      ) : (
        <>
          <MonthlyReviewCard />
          <GlassCard
            className="flex-1 flex flex-col p-0 overflow-hidden"
            style={{ minHeight: "500px" }}
          >
            <AIAdvisorChat />
          </GlassCard>
        </>
      )}
    </div>
  );
}
