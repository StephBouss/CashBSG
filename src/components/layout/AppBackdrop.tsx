/**
 * Fond de l'application : le dégradé du thème (body) plus deux halos de
 * couleur qui dérivent lentement, comme sur l'accueil. Fixe, derrière tout.
 */
export function AppBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="animate-halo absolute rounded-full"
        style={{
          top: "-160px",
          left: "8%",
          width: "560px",
          height: "560px",
          background: "radial-gradient(circle, color-mix(in srgb, var(--color-primary) 22%, transparent) 0%, transparent 70%)",
        }}
      />
      <div
        className="animate-halo-slow absolute rounded-full"
        style={{
          bottom: "-140px",
          right: "4%",
          width: "480px",
          height: "480px",
          background: "radial-gradient(circle, color-mix(in srgb, var(--color-secondary) 18%, transparent) 0%, transparent 70%)",
        }}
      />
    </div>
  );
}
