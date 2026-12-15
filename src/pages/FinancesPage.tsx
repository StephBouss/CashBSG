import { useState } from "react";
import { SavingsSection } from "@/components/finances/SavingsSection";
import { PageHeader } from "@/components/ui/PageHeader";

const TABS = [
  { key: "epargne", label: "Épargne" },
  { key: "investissement", label: "Investissement" },
] as const;

export default function FinancesPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("epargne");

  return (
    <div className="flex flex-col min-w-0">
      <PageHeader
        title={
          <>
            Faites <PageHeader.Highlight>grandir</PageHeader.Highlight> votre argent
          </>
        }
        subtitle="Vos comptes d'épargne et vos investissements, au même endroit."
      />

      <div
        role="tablist"
        aria-label="Type de compte"
        className="mb-6 inline-flex self-start rounded-2xl p-1"
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)",
          border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
          backdropFilter: "blur(20px)",
        }}
      >
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className="rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors"
            style={
              tab === t.key
                ? { background: "var(--primary-gradient)", color: "#ffffff", boxShadow: "0 6px 16px rgba(4,120,87,0.25)" }
                : { color: "var(--color-muted-foreground)" }
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "epargne" && <SavingsSection type="epargne" title="Mes épargnes" color="var(--color-secondary)" />}
      {tab === "investissement" && (
        <SavingsSection type="investissement" title="Mes investissements" color="#6366F1" />
      )}
    </div>
  );
}
