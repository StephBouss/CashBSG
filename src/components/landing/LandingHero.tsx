import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { Reveal } from "@/components/landing/Reveal";
import { GlassBackdrop } from "@/components/ui/GlassBackdrop";
import dashboardPreview from "@/assets/screenshots/dashboard-preview.jpg";

const trustItems = [
  { icon: "credit-card", label: "Sans carte bancaire" },
  { icon: "gift", label: "Essai gratuit" },
  { icon: "shield", label: "Données sécurisées" },
  { icon: "smartphone", label: "Mobile & Web" },
];

export function LandingHero() {
  return (
    <div
      className="relative overflow-hidden"
      style={{ background: "var(--lp-bg-hero)" }}
    >
      <GlassBackdrop />
      {/* Voile clair sous la colonne de texte : calme les reflets du fond pour
          que le titre et le paragraphe restent lisibles. En haut sur mobile
          (texte au-dessus de l'aperçu), à gauche dès md. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-0 pointer-events-none md:hidden"
        style={{ background: "linear-gradient(180deg, rgba(var(--lp-surface-rgb), 0.72) 0%, rgba(var(--lp-surface-rgb), 0.55) 50%, rgba(var(--lp-surface-rgb), 0) 85%)" }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 z-0 pointer-events-none hidden md:block"
        style={{ background: "linear-gradient(90deg, rgba(var(--lp-surface-rgb), 0.75) 0%, rgba(var(--lp-surface-rgb), 0.55) 40%, rgba(var(--lp-surface-rgb), 0) 68%)" }}
      />
      <div
        className="absolute pointer-events-none animate-blob"
        style={{ top: "-100px", left: "60px", width: "520px", height: "520px", borderRadius: "50%", background: "radial-gradient(circle, rgba(16,185,129,0.14) 0%, transparent 70%)", zIndex: 0 }}
      />
      <div
        className="absolute pointer-events-none animate-blob-slow"
        style={{ bottom: "-80px", right: "80px", width: "400px", height: "400px", borderRadius: "50%", background: "radial-gradient(circle, rgba(59,130,246,0.12) 0%, transparent 70%)", zIndex: 0 }}
      />

      {/* Hero content */}
      <div className="relative z-10 flex flex-col md:flex-row items-center gap-14 px-8 md:px-16 pt-28 md:pt-32 pb-20">
        <div className="flex flex-col" style={{ maxWidth: "580px" }}>
          <Reveal>
            <div
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-medium mb-8 self-start"
              style={{
                background: "rgba(var(--lp-surface-rgb), 0.85)",
                backdropFilter: "blur(20px)",
                border: "1px solid rgba(16,185,129,0.35)",
                color: "var(--lp-accent-deep)",
                boxShadow: "0 2px 12px rgba(16,185,129,0.1)",
              }}
            >
              ✨ Le copilote financier personnel des particuliers et des entrepreneurs
            </div>
          </Reveal>

          <Reveal delay={80}>
            <h1 className="font-headings font-semibold leading-tight mb-6 text-foreground" style={{ fontSize: "48px", lineHeight: 1.1 }}>
              Reprenez le contrôle de chaque <span style={{ color: "var(--lp-accent-strong)" }}>FCFA</span> que vous gagnez.
            </h1>
          </Reveal>

          <Reveal delay={160}>
            <p className="mb-10 leading-relaxed" style={{ fontSize: "17px", color: "rgba(var(--lp-ink-rgb), 0.8)" }}>
              Iwadu Cash centralise vos revenus, dépenses, épargne et investissements dans une seule
              application intelligente. Suivez votre argent en temps réel et atteignez vos objectifs plus
              rapidement.
            </p>
          </Reveal>

          <Reveal delay={240}>
            <div className="flex flex-wrap items-center gap-4 mb-10">
              <Link
                to="/signup"
                className="px-7 py-4 rounded-xl text-sm font-semibold text-white transition-transform duration-200 hover:scale-105 hover:shadow-lg active:scale-95"
                style={{ background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 8px 28px rgba(16,185,129,0.32)" }}
              >
                Créer mon compte gratuitement
              </Link>
              <a
                href="#fonctionnalites"
                className="flex items-center gap-2 px-7 py-4 rounded-xl text-sm font-semibold text-foreground transition-transform duration-200 hover:scale-105 active:scale-95"
                style={{ background: "rgba(var(--lp-surface-rgb), 0.65)", backdropFilter: "blur(20px)", border: "1px solid rgba(var(--lp-edge-rgb), calc(0.85 * var(--lp-edge-k)))", boxShadow: "0 4px 16px rgba(var(--lp-shadow-rgb), 0.1)" }}
              >
                <Icon i="play-circle" size={16} style={{ color: "var(--lp-accent)" }} />
                Voir une démo
              </a>
            </div>
          </Reveal>

          <Reveal delay={320}>
            <div className="flex flex-wrap items-center gap-6">
              {trustItems.map((item) => (
                <div key={item.label} className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "rgba(var(--lp-ink-rgb), 0.72)" }}>
                  <Icon i={item.icon} size={13} style={{ color: "var(--lp-accent-strong)" }} />
                  {item.label}
                </div>
              ))}
            </div>
          </Reveal>
        </div>

        <Reveal delay={200} className="flex-1 flex justify-center md:justify-end w-full">
          <div
            className="rounded-2xl overflow-hidden w-full animate-hero-float"
            style={{
              maxWidth: "560px",
              boxShadow: "0 40px 100px rgba(var(--lp-shadow-rgb), 0.18), 0 8px 32px rgba(16,185,129,0.1)",
              border: "1px solid rgba(var(--lp-edge-rgb), calc(0.8 * var(--lp-edge-k)))",
              background: "#EEF0F5",
            }}
          >
            <div className="flex items-center gap-1.5 px-4 py-2.5" style={{ background: "rgba(var(--lp-surface-rgb), 0.7)" }}>
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#EF4444" }} />
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#F59E0B" }} />
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: "#10B981" }} />
            </div>
            <img
              src={dashboardPreview}
              alt="Tableau de bord Iwadu Cash"
              className="w-full block"
              style={{ aspectRatio: "16 / 10", objectFit: "cover", objectPosition: "top" }}
            />
          </div>
        </Reveal>
      </div>
    </div>
  );
}
