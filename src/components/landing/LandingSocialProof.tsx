import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/landing/Reveal";
import logoIcon from "@/assets/logo-icon.svg";
import { usePlanCatalog, type PlanCatalogEntry } from "@/hooks/usePlanCatalog";
import { useBetaTest } from "@/hooks/useBetaTest";
import { LandingBetaTest } from "@/components/landing/LandingBetaTest";
import { PLAN_LABELS, PLAN_ORDER, planFeatureList } from "@/lib/plan";
import type { Plan as PlanKey } from "@/types/budget";

const forWho = [
  { icon: "briefcase", label: "Salariés" },
  { icon: "trending-up", label: "Entrepreneurs" },
  { icon: "laptop", label: "Freelances" },
  { icon: "users", label: "Couples" },
  { icon: "home", label: "Familles" },
  { icon: "book-open", label: "Étudiants" },
  { icon: "bar-chart-2", label: "Investisseurs" },
  { icon: "zap", label: "Jeunes actifs" },
];

const faqs = [
  { q: "Puis-je gérer plusieurs comptes ?", a: "Oui, Iwadu Cash supporte plusieurs comptes d'épargne et d'investissement — le nombre exact dépend de votre formule (limité en Free, illimité à partir de Pro)." },
  { q: "Mes données sont-elles sécurisées ?", a: "Vos données sont hébergées de façon sécurisée via Supabase et ne sont jamais revendues." },
  { q: "Existe-t-il une application mobile ?", a: "Iwadu Cash est disponible en version Web, accessible depuis n'importe quel navigateur mobile." },
  { q: "Puis-je exporter mes données ?", a: "Oui. Toutes les formules permettent de télécharger l'ensemble de vos données (fichier JSON). L'export de vos transactions au format CSV, compatible Excel, est inclus dans Pro et Duo." },
  { q: "Comment fonctionne l'offre Duo ?", a: "Duo réunit deux comptes Pro pour un couple : chacun garde ses données personnelles privées, et vous partagez un espace commun pour les dépenses et les objectifs du foyer." },
];

// Grille tarifaire lue dans le catalogue serveur (plan_catalog via
// usePlanCatalog, accessible sans connexion) : mêmes prix et mêmes
// fonctionnalités que la page Mise à niveau, aucune valeur en dur ici.
const LANDING_SUBTITLES: Partial<Record<PlanKey, string>> = {
  free: "Pour découvrir Iwadu Cash",
  essentiel: "Pour reprendre le contrôle de son budget",
  pro: "Tout Iwadu Cash, pour une personne",
  duo: "Le budget à deux, chacun ses données",
};

interface LandingPlan {
  key: PlanKey;
  title: string;
  subtitle: string;
  items: string[];
  prixAppel: number;
  featured: boolean;
  free: boolean;
}

function buildLandingPlans(catalog: PlanCatalogEntry[] | undefined): LandingPlan[] {
  return PLAN_ORDER.flatMap((key) => {
    const entry = catalog?.find((c) => c.plan === key);
    if (!entry || !entry.commercialisable) return [];
    return [
      {
        key,
        title: PLAN_LABELS[key],
        subtitle: LANDING_SUBTITLES[key] ?? "",
        items: planFeatureList(entry),
        prixAppel: entry.priceMonthlyXaf,
        featured: key === "pro",
        free: entry.priceMonthlyXaf === 0,
      },
    ];
  });
}

const priceFormatter = new Intl.NumberFormat("fr-FR");

function GlassSection({
  children,
  background,
  id,
  dark = false,
}: {
  children: ReactNode;
  background: string;
  id?: string;
  dark?: boolean;
}) {
  return (
    <div
      id={id}
      className="relative overflow-hidden px-8 md:px-16 py-24"
      style={{ background, colorScheme: dark ? "dark" : "light" }}
    >
      {children}
    </div>
  );
}

export function LandingSocialProof() {
  const { data: catalog } = usePlanCatalog();
  const plans = buildLandingPlans(catalog);
  // Phase de test : la section Tarifs (et l'ancienne invitation « Bêta ») est
  // remplacée par la section Test ; rien n'est affiché tant que l'état est inconnu.
  const { data: beta, isLoading: betaLoading } = useBetaTest();
  const betaActive = !!beta?.active;
  const showPricing = !betaLoading && !betaActive;
  return (
    <>
      {/* Comparison */}
      <GlassSection id="comparaison" background="var(--lp-bg-sky-alt)">
        <Reveal className="text-center mb-14 relative z-10">
          <h2 className="font-headings font-semibold text-foreground" style={{ fontSize: "36px" }}>
            Pourquoi choisir Iwadu Cash ?
          </h2>
        </Reveal>

        <div className="flex flex-col sm:flex-row gap-6 max-w-2xl mx-auto relative z-10">
          <Reveal className="flex-1">
            <div className="rounded-2xl overflow-hidden transition-transform duration-300 hover:-translate-y-1" style={{ boxShadow: "0 8px 32px rgba(var(--lp-shadow-rgb), 0.09)" }}>
              <div className="px-6 py-4 text-center" style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.18)", borderRadius: "16px 16px 0 0" }}>
                <p className="text-sm font-semibold" style={{ color: "var(--lp-danger)" }}>Sans Iwadu Cash</p>
              </div>
              <div className="p-6 flex flex-col gap-3" style={{ background: "rgba(var(--lp-surface-rgb), 0.6)", backdropFilter: "blur(32px)", border: "1px solid rgba(239,68,68,0.12)", borderTop: "none", borderRadius: "0 0 16px 16px" }}>
                {["Excel", "Calculs manuels", "Factures oubliées", "Vision floue", "Stress"].map((v) => (
                  <div key={v} className="flex items-center gap-3">
                    <Icon i="x" size={14} style={{ color: "var(--lp-danger)" }} />
                    <p className="text-sm text-foreground" style={{ opacity: 0.65 }}>{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <Reveal className="flex-1" delay={120}>
            <div className="rounded-2xl overflow-hidden transition-transform duration-300 hover:-translate-y-1" style={{ boxShadow: "0 8px 32px rgba(16,185,129,0.12)" }}>
              <div className="px-6 py-4 text-center" style={{ background: "rgba(16,185,129,0.15)", border: "1px solid rgba(16,185,129,0.28)", borderRadius: "16px 16px 0 0" }}>
                <p className="text-sm font-semibold" style={{ color: "var(--lp-accent)" }}>Avec Iwadu Cash ✨</p>
              </div>
              <div className="p-6 flex flex-col gap-3" style={{ background: "rgba(var(--lp-surface-rgb), 0.6)", backdropFilter: "blur(32px)", border: "1px solid rgba(16,185,129,0.18)", borderTop: "none", borderRadius: "0 0 16px 16px" }}>
                {["Rappels automatiques", "Calculs en temps réel", "Suggestions d'épargne", "Tableau de bord clair", "Contrôle total"].map((v) => (
                  <div key={v} className="flex items-center gap-3">
                    <Icon i="check" size={14} style={{ color: "var(--lp-accent)" }} />
                    <p className="text-sm font-medium text-foreground">{v}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </GlassSection>

      {betaActive && beta && <LandingBetaTest beta={beta} />}

      {/* Pricing */}
      {showPricing && (
      <GlassSection id="tarifs" dark background="linear-gradient(160deg, #0F1C2B 0%, #16283C 100%)">
        <div
          className="absolute pointer-events-none animate-blob"
          style={{ top: "-100px", left: "50%", transform: "translateX(-50%)", width: "560px", height: "560px", borderRadius: "50%", background: "radial-gradient(circle, rgba(16,185,129,0.16) 0%, transparent 70%)" }}
        />
        <Reveal>
          <div className="text-center mb-14 relative z-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest mb-5" style={{ background: "rgba(16,185,129,0.18)", border: "1px solid rgba(16,185,129,0.35)", color: "#34D399" }}>
              Tarifs
            </div>
            <h2 className="font-headings font-semibold mb-3" style={{ fontSize: "36px", color: "#FFFFFF" }}>
              Choisissez votre formule
            </h2>
            <p className="text-sm max-w-lg mx-auto" style={{ color: "rgba(255,255,255,0.6)" }}>
              Le tracker est illimité dans toutes les formules. Commencez gratuitement, passez à la
              formule supérieure quand vous en avez besoin. Paiement annuel : 2 mois offerts.
            </p>
          </div>
        </Reveal>

        {/* Flex centré plutôt que grille fixe : le nombre de formules en vente varie
            (Duo hors vente = 3 cartes), la rangée reste centrée dans tous les cas. */}
        <div className="flex flex-wrap justify-center gap-6 max-w-6xl mx-auto relative z-10 items-start">
          {plans.map((plan, planIndex) => {
            return (
              <Reveal key={plan.key} delay={planIndex * 140} className="w-full sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)]">
                <div
                  className={`rounded-3xl overflow-hidden transition-transform duration-300 relative h-full flex flex-col ${
                    plan.featured ? "lg:-translate-y-3 hover:lg:-translate-y-4" : "hover:-translate-y-1.5"
                  }`}
                  style={{
                    background: plan.featured
                      ? "linear-gradient(160deg, #0F2D22 0%, #0B1F2E 100%)"
                      : "rgba(var(--lp-surface-rgb), 0.96)",
                    backdropFilter: "blur(40px)",
                    border: plan.featured ? "2px solid #34D399" : "1px solid rgba(16,185,129,0.3)",
                    boxShadow: plan.featured
                      ? "0 44px 110px rgba(16,185,129,0.4), 0 8px 32px rgba(0,0,0,0.35)"
                      : "0 32px 80px rgba(0,0,0,0.22)",
                  }}
                >
                  {plan.featured && (
                    <div
                      className="absolute top-0 right-0 px-4 py-1.5 rounded-bl-2xl text-xs font-semibold text-white"
                      style={{ background: "linear-gradient(135deg, #047857, #065F46)" }}
                    >
                      Recommandé
                    </div>
                  )}

                  <div
                    className="px-8 py-6 border-b"
                    style={{ borderColor: plan.featured ? "rgba(52,211,153,0.25)" : "rgba(16,185,129,0.15)" }}
                  >
                    <p
                      className="font-headings font-semibold"
                      style={{ color: plan.featured ? "#34D399" : "#10B981", fontSize: "22px" }}
                    >
                      {plan.title}
                    </p>
                    <p
                      className="text-xs mt-1"
                      style={{ color: plan.featured ? "rgba(255,255,255,0.55)" : undefined }}
                    >
                      {!plan.featured && <span className="text-muted-foreground">{plan.subtitle}</span>}
                      {plan.featured && plan.subtitle}
                    </p>
                  </div>

                  <div className="px-8 py-8 flex-1 flex flex-col">
                    <div className="flex flex-col gap-3">
                      {plan.items.map((item) => (
                        <div key={item} className="flex items-start gap-2">
                          <Icon
                            i="check-circle"
                            size={14}
                            style={{ color: plan.featured ? "#34D399" : "#19AE94", flexShrink: 0, marginTop: "2px" }}
                          />
                          <p
                            className="text-sm"
                            style={{ color: plan.featured ? "rgba(255,255,255,0.85)" : "var(--color-ink)", opacity: plan.featured ? 1 : 0.8 }}
                          >
                            {item}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-auto">
                      <div className="text-center mb-6 mt-6">
                        {plan.free ? (
                          <p className="font-headings font-semibold" style={{ fontSize: "44px", lineHeight: 1 }}>
                            <span style={{ color: "#10B981" }}>Gratuit</span>
                          </p>
                        ) : (
                          <>
                            <p
                              className="text-sm font-medium mb-1"
                              style={{ color: plan.featured ? "rgba(255,255,255,0.6)" : undefined }}
                            >
                              <span className={plan.featured ? "" : "text-muted-foreground"}>
                                {plan.key === "duo" ? "Pour 2 comptes" : "Pour 1 compte"}
                              </span>
                            </p>
                            <p
                              className="font-headings font-semibold"
                              style={{ fontSize: "38px", lineHeight: 1, color: plan.featured ? "white" : "var(--color-ink)" }}
                            >
                              <span style={{ color: plan.featured ? "#34D399" : "#10B981" }}>
                                {priceFormatter.format(plan.prixAppel)}
                              </span>
                            </p>
                            <p
                              className="text-sm mt-1"
                              style={{ color: plan.featured ? "rgba(255,255,255,0.55)" : undefined }}
                            >
                              <span className={plan.featured ? "" : "text-muted-foreground"}>FCFA/mois</span>
                            </p>
                            <p
                              className="text-xs mt-1"
                              style={{ color: plan.featured ? "rgba(255,255,255,0.55)" : undefined }}
                            >
                              <span className={plan.featured ? "" : "text-muted-foreground"}>
                                + frais de paiement Mobile Money
                              </span>
                            </p>
                          </>
                        )}
                      </div>

                      <Link
                        to="/signup"
                        className="block text-center w-full py-4 rounded-xl text-sm font-semibold text-white transition-transform duration-200 hover:scale-[1.02] active:scale-95"
                        style={
                          plan.featured
                            ? { background: "linear-gradient(135deg, #047857, #065F46)", boxShadow: "0 8px 32px rgba(16,185,129,0.4)" }
                            : { background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 8px 32px rgba(16,185,129,0.32)" }
                        }
                      >
                        {plan.free ? "Commencer gratuitement" : "Créer mon compte gratuitement"}
                      </Link>
                    </div>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </GlassSection>
      )}

      {/* Beta invite — IC-016 : pas de témoignage tant qu'aucun retour vérifiable
          et autorisé n'a été recueilli. Masquée pendant la phase de test (doublon). */}
      {showPricing && (
      <GlassSection id="temoignages" background="var(--lp-bg-paper-alt)">
        <Reveal className="text-center relative z-10 max-w-xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest mb-5" style={{ background: "rgba(59,130,246,0.1)", border: "1px solid rgba(59,130,246,0.22)", color: "var(--lp-info)" }}>
            Bêta privée
          </div>
          <h2 className="font-headings font-semibold text-foreground mb-4" style={{ fontSize: "36px" }}>
            Rejoignez les premiers testeurs
          </h2>
          <p className="text-sm leading-relaxed text-foreground" style={{ opacity: 0.72 }}>
            Iwadu Cash est en bêta privée : nous construisons encore avec un petit groupe d&apos;utilisateurs.
            Aucun témoignage affiché ici tant qu&apos;il n&apos;a pas été recueilli et autorisé par un vrai
            testeur — créez votre compte pour faire partie des premiers retours.
          </p>
        </Reveal>
      </GlassSection>
      )}

      {/* For Who */}
      <GlassSection id="pour-qui" background="var(--lp-bg-sage)">
        <Reveal className="text-center mb-14 relative z-10">
          <h2 className="font-headings font-semibold text-foreground" style={{ fontSize: "36px" }}>
            Pour qui ?
          </h2>
        </Reveal>
        <div className="flex justify-center gap-4 flex-wrap relative z-10">
          {forWho.map((w, i) => (
            <Reveal key={w.label} delay={i * 50}>
              <div
                className="flex items-center gap-3 px-6 py-4 rounded-2xl transition-all duration-300 hover:-translate-y-1 hover:shadow-md"
                style={{
                  background: "rgba(var(--lp-surface-rgb), 0.6)",
                  backdropFilter: "blur(32px)",
                  border: "1px solid rgba(var(--lp-edge-rgb), calc(0.8 * var(--lp-edge-k)))",
                  boxShadow: "0 4px 16px rgba(var(--lp-shadow-rgb), 0.07)",
                }}
              >
                <Icon i={w.icon} size={18} style={{ color: "var(--lp-accent)" }} />
                <span className="text-sm font-medium text-foreground">{w.label}</span>
              </div>
            </Reveal>
          ))}
        </div>
      </GlassSection>

      {/* FAQ */}
      <GlassSection id="faq" background="var(--lp-bg-sky-alt)">
        <Reveal className="text-center mb-14 relative z-10">
          <h2 className="font-headings font-semibold text-foreground" style={{ fontSize: "36px" }}>
            Questions fréquentes
          </h2>
        </Reveal>
        {/* Mobile : 1 colonne ; ordinateur : 2 colonnes. Réponses repliées par
            défaut, « + » pour ouvrir, « − » pour fermer. items-start évite
            qu'une question ouverte étire sa voisine de ligne. */}
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 items-start gap-4 relative z-10">
          {faqs.map((f, i) => (
            <Reveal key={f.q} delay={i * 60}>
              <details
                className="group rounded-2xl transition-all duration-300 hover:-translate-y-0.5"
                style={{
                  background: "rgba(var(--lp-surface-rgb), 0.6)",
                  backdropFilter: "blur(32px)",
                  border: "1px solid rgba(var(--lp-edge-rgb), calc(0.8 * var(--lp-edge-k)))",
                  boxShadow: "0 4px 16px rgba(var(--lp-shadow-rgb), 0.07)",
                }}
              >
                <summary className="flex items-center justify-between gap-4 p-6 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                  <span className="text-sm font-semibold text-foreground">
                    <span style={{ color: "var(--lp-accent)" }}>Q. </span>{f.q}
                  </span>
                  <span
                    aria-hidden="true"
                    className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-lg font-semibold leading-none"
                    style={{ background: "rgba(16,185,129,0.12)", color: "var(--lp-accent)" }}
                  >
                    <span className="group-open:hidden">+</span>
                    <span className="hidden group-open:inline">−</span>
                  </span>
                </summary>
                <p className="px-6 pb-6 -mt-2 text-sm text-foreground" style={{ opacity: 0.6 }}>{f.a}</p>
              </details>
            </Reveal>
          ))}
        </div>
      </GlassSection>

      {/* Final CTA */}
      <div
        className="relative overflow-hidden px-8 md:px-16 py-28 text-center"
        style={{ background: "var(--lp-bg-hero)" }}
      >
        <div
          className="absolute pointer-events-none animate-blob"
          style={{ top: "-80px", left: "50%", transform: "translateX(-50%)", width: "600px", height: "600px", borderRadius: "50%", background: "radial-gradient(circle, rgba(16,185,129,0.12) 0%, transparent 70%)" }}
        />

        <Reveal className="relative z-10">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-widest mb-6" style={{ background: "rgba(16,185,129,0.12)", border: "1px solid rgba(16,185,129,0.28)", color: "var(--lp-accent)" }}>
            Commencez maintenant
          </div>
          <h2 className="font-headings font-semibold text-foreground mb-6" style={{ fontSize: "44px", lineHeight: 1.1 }}>
            Votre avenir financier
            <br />
            <span style={{ color: "var(--lp-accent)" }}>commence aujourd&apos;hui.</span>
          </h2>
          <p className="text-lg leading-relaxed mb-12 mx-auto" style={{ color: "rgba(var(--lp-ink-rgb), 0.58)", maxWidth: "540px" }}>
            Arrêtez de subir vos finances. Commencez à les piloter avec un système conçu pour vous aider à
            économiser, investir et atteindre vos objectifs.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/signup"
              className="px-8 py-4 rounded-xl text-sm font-semibold text-white transition-transform duration-200 hover:scale-105 active:scale-95"
              style={{ background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 8px 32px rgba(16,185,129,0.32)" }}
            >
              Créer mon compte gratuitement
            </Link>
            <Link
              to="/login"
              className="px-8 py-4 rounded-xl text-sm font-semibold text-foreground transition-transform duration-200 hover:scale-105 active:scale-95"
              style={{ background: "rgba(var(--lp-surface-rgb), 0.65)", backdropFilter: "blur(20px)", border: "1px solid rgba(var(--lp-edge-rgb), calc(0.85 * var(--lp-edge-k)))", boxShadow: "0 4px 16px rgba(var(--lp-shadow-rgb), 0.1)" }}
            >
              J&apos;ai déjà un compte
            </Link>
          </div>
        </Reveal>
      </div>

      {/* Footer */}
      <div
        className="px-8 md:px-16 py-12"
        style={{ background: "rgba(var(--lp-surface-rgb), 0.72)", backdropFilter: "blur(20px)", borderTop: "1px solid rgba(var(--lp-line-rgb), 0.07)" }}
      >
        <div className="flex flex-col md:flex-row justify-between items-start gap-10 mb-10">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <img src={logoIcon} alt="Iwadu Cash" className="w-9 h-9" />
              <span className="font-headings font-semibold text-lg text-foreground">Iwadu Cash</span>
            </div>
            <p className="text-xs max-w-xs text-muted-foreground leading-relaxed">
              Le copilote financier personnel pensé pour les particuliers et entrepreneurs d&apos;Afrique
              francophone.
            </p>
          </div>
          <div className="flex flex-wrap gap-16">
            {[
              {
                title: "Produit",
                links: [
                  { label: "Fonctionnalités", href: "#fonctionnalites" },
                  betaActive ? { label: "Test gratuit", href: "#test" } : { label: "Tarifs", href: "#tarifs" },
                  ...(betaActive ? [{ label: "Donner mon avis", href: "/avis" }] : []),
                ],
              },
              { title: "Compte", links: [{ label: "Connexion", href: "/login" }, { label: "Créer un compte", href: "/signup" }] },
              {
                title: "Légal",
                links: [
                  { label: "Mentions légales", href: "/mentions-legales" },
                  { label: "CGU", href: "/cgu" },
                  { label: "Confidentialité", href: "/confidentialite" },
                ],
              },
            ].map((col) => (
              <div key={col.title}>
                <p className="text-xs font-semibold uppercase tracking-widest mb-4" style={{ color: "var(--lp-accent)" }}>{col.title}</p>
                <div className="flex flex-col gap-2">
                  {col.links.map((link) =>
                    link.href.startsWith("#") ? (
                      <a key={link.label} href={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                        {link.label}
                      </a>
                    ) : (
                      <Link key={link.label} to={link.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground">
                        {link.label}
                      </Link>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="pt-6" style={{ borderTop: "1px solid rgba(var(--lp-line-rgb), 0.07)" }}>
          <p className="text-xs text-muted-foreground">© 2026 Iwadu Cash. Tous droits réservés.</p>
        </div>
      </div>
    </>
  );
}
