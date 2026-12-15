import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { GlassCard } from "@/components/ui/GlassCard";
import { Button } from "@/components/ui/Button";
import { useSavingsAccounts } from "@/hooks/useSavingsAccounts";
import { useProfile } from "@/hooks/useProfile";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";
import { effectivePlan } from "@/lib/plan";
import { SavingsAccountCard } from "@/components/finances/SavingsAccountCard";
import { NewSavingsAccountModal } from "@/components/finances/NewSavingsAccountModal";
import type { SavingsAccountType } from "@/types/budget";

interface SavingsSectionProps {
  type: SavingsAccountType;
  title: string;
  color: string;
}

export function SavingsSection({ type, title, color }: SavingsSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const { data: accounts = [], refetch } = useSavingsAccounts(type);
  const { data: profile } = useProfile();
  const { data: catalog } = usePlanCatalog();

  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";
  const entry = catalog?.find((c) => c.plan === plan);
  const limit = type === "epargne" ? entry?.savingsEpargneLimit ?? null : entry?.savingsInvestissementLimit ?? null;
  const limitReached = limit !== null && accounts.length >= limit;

  return (
    <div>
      <div className="flex items-center justify-between mb-2 px-2">
        <p className="text-sm font-semibold text-foreground">{title}</p>
        <button
          onClick={() => setModalOpen(true)}
          disabled={limitReached}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
          style={{
            background: `linear-gradient(135deg, ${color} 0%, ${color} 100%)`,
            boxShadow: `0 4px 16px ${color}40`,
          }}
        >
          <Icon i="plus" size={14} className="text-white" />
          Ajouter
        </button>
      </div>

      {limitReached && (
        <p className="text-xs mb-4 px-2" style={{ color: "#B91C1C" }}>
          Vous avez atteint la limite de {limit} compte{limit > 1 ? "s" : ""} pour votre formule.{" "}
          <Link to="/app/mise-a-niveau" className="underline font-medium">
            Passez à un plan supérieur
          </Link>
          .
        </p>
      )}

      {accounts.length === 0 ? (
        <GlassCard className="py-10 text-center">
          <Icon i="piggy-bank" size={30} className="mx-auto mb-2" style={{ color }} />
          <p className="text-sm font-medium text-foreground">Aucun compte pour l'instant</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {type === "epargne"
              ? "Tontine, compte épargne, coffre à la maison : créez-en un et suivez chaque dépôt."
              : "Actions, terrain, commerce : suivez la valeur de vos investissements."}
          </p>
          {!limitReached && (
            <Button className="mt-4" size="sm" onClick={() => setModalOpen(true)}>
              <Icon i="plus" size={14} />
              {type === "epargne" ? "Créer un compte d'épargne" : "Ajouter un investissement"}
            </Button>
          )}
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {accounts.map((account) => (
            <SavingsAccountCard key={account.id} account={account} color={color} onChanged={refetch} />
          ))}
        </div>
      )}

      {modalOpen && (
        <NewSavingsAccountModal type={type} onClose={() => setModalOpen(false)} onCreated={refetch} />
      )}
    </div>
  );
}
