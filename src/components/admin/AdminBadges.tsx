import { COUNTRIES } from "@/lib/preferences";
import type { AdminPlan, AdminStatus } from "@/hooks/useAdminDashboard";

const countryByCode = new Map(COUNTRIES.map((c) => [c.code, c]));

export function CountryTag({ pays }: { pays: string | null }) {
  const country = pays ? countryByCode.get(pays) : undefined;
  if (!country) {
    return <span className="text-xs text-muted-foreground">Non renseigné</span>;
  }
  return (
    <span className="text-xs text-foreground whitespace-nowrap">
      {country.flag} {country.label}
    </span>
  );
}

const PLAN_META: Record<AdminPlan, { label: string; color: string }> = {
  free: { label: "Gratuit", color: "#64748B" },
  start: { label: "Start", color: "#0EA5E9" },
  essentiel: { label: "Essentiel", color: "var(--color-secondary)" },
  pro: { label: "Pro", color: "#047857" },
  duo: { label: "Duo", color: "#10B981" },
  business: { label: "Business (ancien)", color: "#D97706" },
};

export function PlanBadge({ plan }: { plan: AdminPlan }) {
  const meta = PLAN_META[plan] ?? PLAN_META.free;
  return (
    <span
      className="text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap"
      style={{ background: `${meta.color}18`, color: meta.color }}
    >
      {meta.label}
    </span>
  );
}

export function StatusBadge({ status }: { status: AdminStatus }) {
  const active = status === "actif";
  const color = active ? "#10B981" : "#94A3B8";
  return (
    <span
      className="text-xs font-medium px-2 py-0.5 rounded-full whitespace-nowrap inline-flex items-center gap-1"
      style={{ background: `${color}18`, color }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {active ? "Actif" : "Inactif"}
    </span>
  );
}
