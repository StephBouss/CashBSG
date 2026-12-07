import { Suspense, type ReactNode } from "react";

/** Chaque page est chargée à la demande (`lazy`) : sans ça, un visiteur
 * anonyme sur la landing page téléchargeait tout le code de l'app connectée
 * (Dashboard, Administration, IA...) avant même de se créer un compte. */
function PageFallback() {
  return (
    <div className="flex items-center justify-center min-h-[200px]">
      <div
        className="w-6 h-6 rounded-full border-2 animate-spin"
        style={{ borderColor: "rgba(16,185,129,0.2)", borderTopColor: "var(--color-primary)" }}
      />
    </div>
  );
}

export function LazyPage({ children }: { children: ReactNode }) {
  return <Suspense fallback={<PageFallback />}>{children}</Suspense>;
}
