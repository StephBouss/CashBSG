import type { Plan } from "@/components/landing/pricingData";
import { priceFormatter } from "@/components/landing/pricingData";

interface PlanPriceBlockProps {
  plan: Plan;
}

/** Bloc prix (avec réduction éventuelle) partagé entre la carte et la modale de détail. */
export function PlanPriceBlock({ plan }: PlanPriceBlockProps) {
  const accent = plan.featured ? "#B45309" : "#10B981";

  if (plan.free) {
    return (
      <div className="text-center">
        <p className="font-headings font-semibold" style={{ fontSize: "44px", lineHeight: 1 }}>
          <span style={{ color: accent }}>Gratuit</span>
        </p>
      </div>
    );
  }

  const reduction = plan.prixBarre
    ? Math.round((1 - plan.prixAppel / plan.prixBarre) * 100)
    : null;

  return (
    <div className="text-center">
      {reduction !== null && plan.prixBarre ? (
        <div className="flex items-center justify-center gap-2 mb-1">
          <span className="text-sm line-through text-muted-foreground">
            {priceFormatter.format(plan.prixBarre)} FCFA
          </span>
          <span
            className="text-xs font-semibold px-2 py-0.5 rounded-full text-white"
            style={{ background: "linear-gradient(135deg, #F59E0B, #D97706)" }}
          >
            -{reduction}%
          </span>
        </div>
      ) : (
        <p className="text-sm font-medium mb-1 text-muted-foreground">Aujourd&apos;hui, à partir de</p>
      )}
      <p className="font-headings font-semibold" style={{ fontSize: "38px", lineHeight: 1, color: "var(--color-ink)" }}>
        <span style={{ color: accent }}>{priceFormatter.format(plan.prixAppel)}</span>
      </p>
      <p className="text-sm mt-1 text-muted-foreground">FCFA/mois</p>
    </div>
  );
}
