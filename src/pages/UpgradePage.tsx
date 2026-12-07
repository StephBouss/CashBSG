import { useState } from "react";
import { Link } from "react-router-dom";
import { useProfile } from "@/hooks/useProfile";
import {
  useCreateUpgradeRequest,
  useFounderOffer,
  usePendingUpgradeRequest,
  type BillingPeriod,
} from "@/hooks/useUpgradeRequest";
import { findPlanEntry, usePlanCatalog } from "@/hooks/usePlanCatalog";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { effectivePlan, formatFcfa, mobileMoneyAmount, PLAN_LABELS, planFeatureList, UPGRADE_DISPLAY_ORDER, upgradeOptions } from "@/lib/plan";
import type { Plan } from "@/types/budget";

// Désactivable sans redéploiement côté base (app_settings.founder_pricing),
// et masquable côté front par VITE_FOUNDER_PRICING=false.
const FOUNDER_UI_ENABLED = import.meta.env.VITE_FOUNDER_PRICING !== "false";

export default function UpgradePage() {
  const { data: profile } = useProfile();
  const { data: pendingRequest, isLoading: loadingPending } = usePendingUpgradeRequest();
  const { data: catalog, isLoading: loadingCatalog, isError: catalogError } = usePlanCatalog();
  const { data: founderOffer } = useFounderOffer();
  const createRequest = useCreateUpgradeRequest();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");

  if (!profile) return null;

  const currentPlan = effectivePlan(profile.plan, profile.planExpiresAt);
  const available = new Set(upgradeOptions(currentPlan));
  // Une offre non commercialisable (Business) reste en base mais n'est jamais proposée.
  const displayed = UPGRADE_DISPLAY_ORDER.filter((plan) => {
    const entry = findPlanEntry(catalog, plan);
    return entry?.commercialisable && (available.has(plan) || plan === currentPlan);
  });

  const proEntry = findPlanEntry(catalog, "pro");
  const showFounder =
    FOUNDER_UI_ENABLED && !!founderOffer?.enabled && founderOffer.remainingSlots > 0 && !profile.founderPriceLocked;

  const request = (plan: Plan) =>
    createRequest.mutate({ currentPlan: profile.plan, requestedPlan: plan, billingPeriod: period });

  return (
    <div className="flex flex-col min-w-0 max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-headings font-semibold text-foreground">Mettre à niveau votre offre</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Votre formule actuelle : <strong>{PLAN_LABELS[currentPlan]}</strong>.
          </p>
        </div>
        <div
          className="inline-flex rounded-full p-1 border"
          role="group"
          aria-label="Période de facturation"
          style={{ borderColor: "rgba(0,0,0,0.12)", background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)" }}
        >
          {(["monthly", "yearly"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className="min-h-[40px] px-4 rounded-full text-sm font-semibold transition-colors"
              style={period === p ? { background: "#0F5F51", color: "#fff" } : { color: "var(--color-ink)" }}
            >
              {p === "monthly" ? "Mensuel" : "Annuel · 2 mois offerts"}
            </button>
          ))}
        </div>
      </div>

      {showFounder && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" style={{ borderColor: "rgba(25,174,148,0.45)" }}>
          <Icon i="star" size={18} style={{ color: "#19AE94" }} />
          <p className="text-sm text-foreground">
            <strong>Tarif fondateur</strong> : les {founderOffer!.totalSlots} premiers abonnés gardent leur prix à vie.
            Plus que <strong>{founderOffer!.remainingSlots}</strong> places.
          </p>
        </GlassCard>
      )}

      {createRequest.isError && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" style={{ borderColor: "rgba(239,68,68,0.4)" }}>
          <Icon i="alert-triangle" size={18} style={{ color: "#EF4444" }} />
          <p className="text-sm text-foreground">
            {(createRequest.error as { code?: string })?.code === "23505"
              ? "Vous avez déjà une demande en attente de traitement."
              : "Votre demande n'a pas pu être envoyée, réessayez dans un instant."}
          </p>
        </GlassCard>
      )}

      {pendingRequest && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" style={{ borderColor: "rgba(25,174,148,0.45)" }}>
          <Icon i="clock" size={18} style={{ color: "#19AE94" }} />
          <p className="text-sm text-foreground">
            Votre demande de passage à <strong>{PLAN_LABELS[pendingRequest.requested_plan]}</strong> (
            {pendingRequest.billing_period === "yearly" ? "annuel" : "mensuel"}) a bien été reçue. Nous vous
            contactons pour finaliser le paiement.
          </p>
        </GlassCard>
      )}

      {catalogError ? (
        <GlassCard className="p-8 text-center">
          <Icon i="alert-triangle" size={28} style={{ color: "#EF4444" }} className="mx-auto mb-3" />
          <p className="text-sm text-foreground">Les offres ne sont pas disponibles pour le moment. Réessayez dans un instant.</p>
        </GlassCard>
      ) : loadingCatalog || !catalog ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <GlassCard key={i} className="p-6 h-72 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {displayed.map((plan) => {
            const entry = findPlanEntry(catalog, plan)!;
            const isCurrent = plan === currentPlan;
            const isFree = entry.priceMonthlyXaf === 0;
            const featured = plan === "duo";
            const price = period === "yearly" ? entry.priceAnnualXaf : entry.priceMonthlyXaf;
            return (
              <GlassCard
                key={plan}
                className="p-6 flex flex-col"
                style={featured ? { border: "2px solid #19AE94", boxShadow: "0 12px 32px rgba(15,95,81,0.18)" } : undefined}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-headings font-semibold text-foreground" style={{ fontSize: "18px" }}>
                    {PLAN_LABELS[plan]}
                  </p>
                  {featured && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: "#19AE94", color: "#fff" }}>
                      Pour 2
                    </span>
                  )}
                </div>

                <p className="mt-2 font-headings font-bold text-foreground" style={{ fontSize: "26px" }}>
                  {isFree ? "Gratuit" : formatFcfa(price)}
                  {!isFree && (
                    <span className="text-sm font-normal text-muted-foreground"> /{period === "yearly" ? "an" : "mois"}</span>
                  )}
                </p>
                {!isFree && period === "yearly" && (
                  <p className="text-xs text-muted-foreground">soit {formatFcfa(Math.round(entry.priceAnnualXaf / 12))} par mois</p>
                )}
                {!isFree && (
                  <p className="text-xs text-muted-foreground mt-1">
                    <strong className="text-foreground">{formatFcfa(mobileMoneyAmount(price))}</strong> à régler en
                    Mobile Money (frais inclus)
                  </p>
                )}

                {featured && proEntry && (
                  <p className="text-xs mt-2 px-2 py-1.5 rounded-md" style={{ background: "rgba(25,174,148,0.12)", color: "var(--color-ink)" }}>
                    2 comptes Pro = <span className="line-through">{formatFcfa(proEntry.priceMonthlyXaf * 2)}</span> →{" "}
                    <strong>Duo : {formatFcfa(entry.priceMonthlyXaf)}</strong>
                  </p>
                )}

                <ul className="flex flex-col gap-2 my-5 flex-1">
                  {planFeatureList(entry).map((perk) => (
                    <li key={perk} className="flex items-start gap-2 text-sm text-foreground">
                      <Icon i="check" size={14} style={{ color: "#19AE94", marginTop: "3px", flexShrink: 0 }} />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>

                {isCurrent ? (
                  <p className="text-sm text-center font-medium text-muted-foreground py-2.5">Votre formule actuelle</p>
                ) : isFree ? null : (
                  <button
                    type="button"
                    disabled={!!pendingRequest || loadingPending || createRequest.isPending}
                    onClick={() => request(plan)}
                    className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-transform duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
                    style={
                      featured
                        ? { background: "#0F5F51", color: "#fff" }
                        : { background: "transparent", color: "#0F5F51", border: "1.5px solid #0F5F51" }
                    }
                  >
                    Passer à {PLAN_LABELS[plan]}
                  </button>
                )}
              </GlassCard>
            );
          })}
        </div>
      )}

      <div className="grid gap-4 mt-6 lg:grid-cols-2">
        <GlassCard className="p-5 flex items-start gap-3">
          <Icon i="shield" size={20} style={{ color: "#19AE94", flexShrink: 0, marginTop: "2px" }} />
          <div>
            <p className="text-sm font-semibold text-foreground">Garantie Iwadu Cash</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Si, après 30 jours d&apos;utilisation du tracker, vous n&apos;avez pas repéré au moins 10 000 FCFA de
              dépenses évitables, votre mois suivant est offert. Il suffit de nous écrire ; le mois est ajouté à votre
              prochain renouvellement (pas de remboursement en argent).{" "}
              <Link to="/cgu#garantie" className="underline">
                Conditions
              </Link>
            </p>
          </div>
        </GlassCard>
        <GlassCard className="p-5 flex items-start gap-3">
          <Icon i="gift" size={20} style={{ color: "#19AE94", flexShrink: 0, marginTop: "2px" }} />
          <div>
            <p className="text-sm font-semibold text-foreground">Parrainez, gagnez des mois</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Chaque personne inscrite avec votre lien qui passe à une formule payante vous rapporte un mois offert.
              Votre lien se trouve dans{" "}
              <Link to="/app/parametres" className="underline">
                Paramètres
              </Link>
              .{" "}
              <Link to="/cgu#parrainage" className="underline">
                Règles
              </Link>
            </p>
          </div>
        </GlassCard>
      </div>

      <p className="text-xs text-muted-foreground mt-6">
        Le paiement en ligne n&apos;est pas encore disponible : après votre demande, notre équipe vous contacte pour
        organiser le règlement (Mobile Money) et activer votre nouvelle offre. Les frais de transaction Mobile
        Money sont inclus dans le montant à régler indiqué sous chaque prix.
      </p>
    </div>
  );
}
