import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useChooseFreePlan, useProfile } from "@/hooks/useProfile";
import { useFounderOffer } from "@/hooks/useUpgradeRequest";
import { ADMIN_TEST_AMOUNT_XAF, useStartCheckout, useUsedOfferPayments, type BillingPeriod } from "@/hooks/usePayment";
import { findPlanEntry, usePlanCatalog } from "@/hooks/usePlanCatalog";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { effectivePlan, formatFcfa, PLAN_LABELS, PLAN_ORDER, planFeatureList, UPGRADE_DISPLAY_ORDER, upgradeOptions } from "@/lib/plan";
import type { Plan } from "@/types/budget";
import { useAuth } from "@/hooks/useAuth";
import { discountedPrice, formatBetaDate, isBetaTester, toBetaTest, useBetaTest, type BetaTest } from "@/hooks/useBetaTest";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pill } from "@/components/ui/Pill";

function BetaTestNotice({ beta }: { beta: BetaTest }) {
  return (
    <div className="flex flex-col min-w-0 max-w-3xl">
      <PageHeader
        badge={
          <Pill tone="action">
            <Icon i="gift" size={12} />
            Offert pendant la phase de test
          </Pill>
        }
        title={
          <>
            Tout est <PageHeader.Highlight>ouvert</PageHeader.Highlight>
          </>
        }
      />
      <GlassCard className="p-6 sm:p-8 flex flex-col gap-4" style={{ borderColor: "rgba(16,185,129,0.5)" }}>
        <div className="flex items-center gap-3">
          <Icon i="gift" size={22} style={{ color: "#047857" }} />
          <p className="font-headings font-semibold text-foreground" style={{ fontSize: "18px" }}>
            Tout Iwadu Cash est ouvert jusqu&apos;au {formatBetaDate(beta.endsAt)}
          </p>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Pendant la phase de test, aucune formule n&apos;est en vente : toutes les fonctionnalités Pro sont débloquées
          gratuitement
          {beta.aiWeeklyLimit != null && <>, avec {beta.aiWeeklyLimit} questions par semaine au conseiller IA Iwadu</>}.
          Vos données sont conservées après le test.
        </p>
        <Link
          to="/app/avis"
          className="self-start min-h-[44px] inline-flex items-center gap-2 px-5 rounded-xl text-sm font-semibold"
          style={{ background: "#047857", color: "#fff" }}
        >
          <Icon i="message-circle" size={16} />
          Donner mon avis
        </Link>
      </GlassCard>
    </div>
  );
}

// Désactivable sans redéploiement côté base (app_settings.founder_pricing),
// et masquable côté front par VITE_FOUNDER_PRICING=false.
const FOUNDER_UI_ENABLED = import.meta.env.VITE_FOUNDER_PRICING !== "false";

/**
 * `onboarding` : écran de choix juste après l'inscription (page /bienvenue).
 * Toutes les formules en vente, de Gratuit à Pro ; Gratuit ouvre l'app,
 * une formule payante part vers SasPay.
 */
export default function UpgradePage({ onboarding = false }: { onboarding?: boolean }) {
  const { data: profile } = useProfile();
  const navigate = useNavigate();
  const chooseFree = useChooseFreePlan();
  const { data: catalog, isLoading: loadingCatalog, isError: catalogError } = usePlanCatalog();
  const { data: founderOffer } = useFounderOffer();
  const checkout = useStartCheckout();
  const { user } = useAuth();
  const { data: betaData, isError: betaError } = useBetaTest();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  // Réglage illisible : page normale (sans test ni offre) plutôt qu'un écran vide.
  const beta = betaData ?? (betaError ? toBetaTest(null) : undefined);
  const eligibleTester = !!beta?.offerActive && isBetaTester(user?.created_at, beta?.endsAt ?? null);
  const { data: usedOfferPayments } = useUsedOfferPayments(eligibleTester);

  if (!profile || !beta) return null;

  // Phase de test : rien n'est en vente, la page présente le test à la place
  // des formules. Exception : les admins peuvent payer, pour tester le
  // parcours réel (même règle que prepare_payment côté serveur).
  const adminTest = beta.active && profile.isAdmin;
  if (beta.active && !adminTest && !onboarding) return <BetaTestNotice beta={beta} />;

  // Offre de fin de test (-30 % sur Essentiel et Pro) pour les comptes créés
  // pendant le test, sur leurs `offerMonths` premiers paiements mensuels.
  const offer =
    eligibleTester && usedOfferPayments !== undefined && usedOfferPayments < beta.offerMonths ? beta : null;
  const offerPrice = (plan: Plan, price: number) =>
    offer && offer.offerPlans.includes(plan) ? discountedPrice(price, offer.offerDiscountPct) : null;

  const currentPlan = effectivePlan(profile.plan, profile.planExpiresAt);
  const available = new Set(upgradeOptions(currentPlan));
  // Une offre non commercialisable (Business) reste en base mais n'est jamais proposée.
  const displayed = onboarding
    ? PLAN_ORDER.filter((plan) => findPlanEntry(catalog, plan)?.commercialisable)
    : UPGRADE_DISPLAY_ORDER.filter((plan) => {
        const entry = findPlanEntry(catalog, plan);
        return entry?.commercialisable && (adminTest || available.has(plan) || plan === currentPlan);
      });

  const proEntry = findPlanEntry(catalog, "pro");
  const showFounder =
    FOUNDER_UI_ENABLED && !!founderOffer?.enabled && founderOffer.remainingSlots > 0 && !profile.founderPriceLocked;

  // Formule sans prix annuel (Start) : toujours payée au mois.
  const monthlyOnly = (plan: Plan) => (findPlanEntry(catalog, plan)?.priceAnnualXaf ?? 0) <= 0;
  const pay = (plan: Plan) => checkout.mutate({ plan, period: monthlyOnly(plan) ? "monthly" : period });
  const startFree = () => chooseFree.mutate(undefined, { onSuccess: () => navigate("/app", { replace: true }) });

  return (
    <div className="flex flex-col min-w-0 max-w-5xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-3">
            <Pill>
              <Icon i="rocket" size={12} />
              {onboarding ? "Bienvenue sur Iwadu Cash" : <>Formule actuelle : {PLAN_LABELS[currentPlan]}</>}
            </Pill>
          </div>
          <h1 className="font-headings text-2xl font-semibold leading-tight text-foreground md:text-3xl">
            {onboarding ? (
              <>
                Choisissez votre <PageHeader.Highlight>formule</PageHeader.Highlight>
              </>
            ) : (
              <>
                Passez à la <PageHeader.Highlight>vitesse supérieure</PageHeader.Highlight>
              </>
            )}
          </h1>
          {onboarding && (
            <p className="mt-2 text-sm text-muted-foreground">
              Vous pourrez changer de formule à tout moment depuis l&apos;app.
            </p>
          )}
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
              style={period === p ? { background: "#047857", color: "#fff" } : { color: "var(--color-ink)" }}
            >
              {p === "monthly" ? "Mensuel" : "Annuel · 2 mois offerts"}
            </button>
          ))}
        </div>
      </div>

      {offer && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" style={{ borderColor: "rgba(16,185,129,0.55)", background: "rgba(16,185,129,0.08)" }}>
          <Icon i="gift" size={20} style={{ color: "#047857", flexShrink: 0 }} />
          <p className="text-sm text-foreground">
            <strong>Merci d&apos;avoir testé Iwadu Cash !</strong> Essentiel et Pro sont à{" "}
            <strong>-{offer.offerDiscountPct} % pendant {offer.offerMonths} mois</strong>, offre valable jusqu&apos;au{" "}
            {formatBetaDate(offer.offerValidUntil)}.
          </p>
        </GlassCard>
      )}

      {showFounder && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" style={{ borderColor: "rgba(25,174,148,0.45)" }}>
          <Icon i="star" size={18} style={{ color: "#10B981" }} />
          <p className="text-sm text-foreground">
            <strong>Tarif fondateur</strong> : les {founderOffer!.totalSlots} premiers abonnés gardent leur prix à vie.
            Plus que <strong>{founderOffer!.remainingSlots}</strong> places.
          </p>
        </GlassCard>
      )}

      {adminTest && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" role="note" style={{ borderColor: "rgba(185,28,28,0.4)" }}>
          <Icon i="alert-triangle" size={18} style={{ color: "#B91C1C", flexShrink: 0 }} />
          <p className="text-sm text-foreground">
            <strong>Mode test admin</strong> : pendant la phase de test, seuls les admins voient cette page. Le
            paiement est réel, et la formule achetée remplace votre accès actuel pour la durée payée. Tant que le montant
            de test est actif, tout paiement admin est facturé {formatFcfa(ADMIN_TEST_AMOUNT_XAF)}, quelle que soit la carte.
          </p>
        </GlassCard>
      )}

      {chooseFree.isError && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" role="alert" style={{ borderColor: "rgba(239,68,68,0.4)" }}>
          <Icon i="alert-triangle" size={18} style={{ color: "#EF4444" }} />
          <p className="text-sm text-foreground">Impossible d&apos;enregistrer votre choix. Réessayez dans un instant.</p>
        </GlassCard>
      )}

      {checkout.isError && (
        <GlassCard className="mb-6 flex items-center gap-3 p-4" role="alert" style={{ borderColor: "rgba(239,68,68,0.4)" }}>
          <Icon i="alert-triangle" size={18} style={{ color: "#EF4444" }} />
          <p className="text-sm text-foreground">{(checkout.error as Error).message}</p>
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
            const isCurrent = !onboarding && plan === currentPlan;
            const isFree = entry.priceMonthlyXaf === 0;
            const featured = plan === "duo";
            const planPeriod: BillingPeriod = monthlyOnly(plan) ? "monthly" : period;
            const fullPrice = planPeriod === "yearly" ? entry.priceAnnualXaf : entry.priceMonthlyXaf;
            // L'offre porte sur les mensualités (3 mois) : prix réduit en mensuel uniquement.
            const reduced = planPeriod === "monthly" ? offerPrice(plan, fullPrice) : null;
            const price = reduced ?? fullPrice;
            return (
              <GlassCard
                key={plan}
                className="p-6 flex flex-col"
                style={featured ? { border: "2px solid #10B981", boxShadow: "0 12px 32px rgba(4,120,87,0.18)" } : undefined}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-headings font-semibold text-foreground" style={{ fontSize: "18px" }}>
                    {PLAN_LABELS[plan]}
                  </p>
                  {featured && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: "#10B981", color: "#fff" }}>
                      Pour 2
                    </span>
                  )}
                </div>

                {reduced != null && (
                  <p className="mt-2 text-sm text-muted-foreground">
                    <span className="line-through">{formatFcfa(fullPrice)}</span>{" "}
                    <span className="font-semibold" style={{ color: "#047857" }}>
                      -{offer!.offerDiscountPct} % pendant {offer!.offerMonths} mois
                    </span>
                  </p>
                )}
                <p className="mt-2 font-headings font-bold text-foreground" style={{ fontSize: "26px" }}>
                  {isFree ? "Gratuit" : formatFcfa(price)}
                  {!isFree && (
                    <span className="text-sm font-normal text-muted-foreground"> /{planPeriod === "yearly" ? "an" : "mois"}</span>
                  )}
                </p>
                {!isFree && period === "yearly" && planPeriod === "monthly" && (
                  <p className="text-xs text-muted-foreground">Formule mensuelle uniquement</p>
                )}
                {!isFree && planPeriod === "yearly" && (
                  <p className="text-xs text-muted-foreground">soit {formatFcfa(Math.round(entry.priceAnnualXaf / 12))} par mois</p>
                )}
                {!isFree && (
                  <p className="text-xs text-muted-foreground mt-1">+ frais de paiement Mobile Money</p>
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
                      <Icon i="check" size={14} style={{ color: "#10B981", marginTop: "3px", flexShrink: 0 }} />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>

                {isFree && onboarding ? (
                  <button
                    type="button"
                    disabled={chooseFree.isPending || checkout.isPending}
                    onClick={startFree}
                    className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-transform duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
                    style={{ background: "transparent", color: "#047857", border: "1.5px solid #047857" }}
                  >
                    {chooseFree.isPending ? "Ouverture de votre espace…" : "Commencer gratuitement"}
                  </button>
                ) : isFree ? (
                  isCurrent ? (
                    <p className="text-sm text-center font-medium text-muted-foreground py-2.5">Votre formule actuelle</p>
                  ) : null
                ) : (
                  <button
                    type="button"
                    disabled={checkout.isPending}
                    onClick={() => pay(plan)}
                    className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-transform duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
                    style={
                      featured
                        ? { background: "#047857", color: "#fff" }
                        : { background: "transparent", color: "#047857", border: "1.5px solid #047857" }
                    }
                  >
                    {checkout.isPending && checkout.variables?.plan === plan
                      ? "Redirection vers le paiement…"
                      : isCurrent
                        ? `Prolonger d'${planPeriod === "yearly" ? "un an" : "un mois"}`
                        : onboarding
                          ? `Choisir ${PLAN_LABELS[plan]}`
                          : `Payer et passer à ${PLAN_LABELS[plan]}`}
                  </button>
                )}
              </GlassCard>
            );
          })}
          {adminTest && (
            <GlassCard className="p-6 flex flex-col" style={{ border: "2px dashed #047857" }}>
              <div className="flex items-center justify-between gap-2">
                <p className="font-headings font-semibold text-foreground" style={{ fontSize: "18px" }}>
                  Offre test
                </p>
                <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ background: "#047857", color: "#fff" }}>
                  Admin
                </span>
              </div>
              <p className="mt-2 font-headings font-bold text-foreground" style={{ fontSize: "26px" }}>
                {formatFcfa(ADMIN_TEST_AMOUNT_XAF)}
              </p>
              <p className="text-xs text-muted-foreground mt-1">+ frais de paiement Mobile Money</p>
              <p className="text-sm text-foreground my-5 flex-1">
                Paiement réel de petit montant pour vérifier tout le parcours : page SasPay, retour dans l&apos;app,
                activation d&apos;Essentiel pour un mois.
              </p>
              <button
                type="button"
                disabled={checkout.isPending}
                onClick={() => checkout.mutate({ plan: "essentiel", period: "monthly" })}
                className="w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-transform duration-200 hover:scale-[1.03] active:scale-95 disabled:opacity-50 disabled:hover:scale-100"
                style={{ background: "#047857", color: "#fff" }}
              >
                {checkout.isPending ? "Redirection vers le paiement…" : `Payer ${formatFcfa(ADMIN_TEST_AMOUNT_XAF)}`}
              </button>
            </GlassCard>
          )}
        </div>
      )}

      <div className="grid gap-4 mt-6 lg:grid-cols-2">
        <GlassCard className="p-5 flex items-start gap-3">
          <Icon i="shield" size={20} style={{ color: "#10B981", flexShrink: 0, marginTop: "2px" }} />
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
          <Icon i="gift" size={20} style={{ color: "#10B981", flexShrink: 0, marginTop: "2px" }} />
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
        Paiement sécurisé par SasPay, en Mobile Money : vous êtes redirigé vers sa page de paiement,
        puis ramené ici. Les frais de paiement s&apos;ajoutent au prix de la formule. Votre formule est activée dès
        que le paiement est confirmé, pour la durée payée ; il n&apos;y a pas de renouvellement automatique.
      </p>
    </div>
  );
}
