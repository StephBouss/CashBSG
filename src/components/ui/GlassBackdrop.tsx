import glassWide from "@/assets/backgrounds/glass-hero-wide.webp";
import glassTall from "@/assets/backgrounds/glass-tall.webp";

/**
 * Fond décoratif en verre dépoli (formes 3D menthe / bleu ciel) placé sous le
 * contenu glassmorphism : les cartes floutées ont ainsi de la matière à
 * flouter. Visuel vertical sur mobile, panoramique dès `md`. Purement
 * décoratif : masqué aux lecteurs d'écran, sans interaction.
 */
export function GlassBackdrop({ className = "" }: { className?: string }) {
  const layer = "absolute inset-0 bg-cover bg-no-repeat pointer-events-none";
  return (
    <div aria-hidden="true" className={`absolute inset-0 z-0 ${className}`}>
      <div className={`${layer} md:hidden`} style={{ backgroundImage: `url(${glassTall})`, backgroundPosition: "center" }} />
      <div className={`${layer} hidden md:block`} style={{ backgroundImage: `url(${glassWide})`, backgroundPosition: "right center" }} />
      {/* Voile des thèmes sombres (transparent en clair) : garde la matière à
          flouter tout en assombrissant l'illustration claire. */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: "var(--backdrop-dim, transparent)" }} />
    </div>
  );
}
