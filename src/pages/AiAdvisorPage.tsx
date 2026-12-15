import { AIAdvisorChat } from "@/components/ai-advisor/AIAdvisorChat";
import { MonthlyReviewCard } from "@/components/ai-advisor/MonthlyReviewCard";
import { GlassCard } from "@/components/ui/GlassCard";
import { OnboardingLock } from "@/components/onboarding/OnboardingLock";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";
import { AiConsentCard } from "@/components/ai-advisor/AiConsentCard";
import { useProfile } from "@/hooks/useProfile";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";
import { Icon } from "@/components/ui/Icon";

export default function AiAdvisorPage() {
  const status = useOnboardingStatus();
  const { data: profile, isLoading: profileLoading } = useProfile();

  return (
    <div className="flex flex-col min-w-0 h-full">
      <PageHeader
        badge={
          <Pill>
            <Icon i="sparkles" size={12} />
            Conseiller IA
          </Pill>
        }
        title={
          <>
            Posez vos questions à <PageHeader.Highlight>Iwadu</PageHeader.Highlight>
          </>
        }
        subtitle="Des conseils personnalisés à partir de votre budget."
      />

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
