import type { HTMLAttributes } from "react";
import { clsx } from "clsx";
import { surfaceStyle, type SurfaceSolid, type SurfaceTone } from "@/lib/ui/surfaces";

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  /** Verre teinté de la couleur du message. */
  tone?: SurfaceTone;
  /** Mise en avant : verre jaune « attention » (action) ou fond plein (danger, primary). */
  solid?: SurfaceSolid;
  /** Reflet animé sur un fond plein. */
  shine?: boolean;
}

export function GlassCard({ className, style, tone, solid, shine, children, ...props }: GlassCardProps) {
  return (
    <div className={clsx("relative rounded-lg p-6", className)} style={{ ...surfaceStyle({ tone, solid }), ...style }} {...props}>
      {solid && shine ? (
        <>
          <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0 rounded-[inherit]" />
          <div className="relative">{children}</div>
        </>
      ) : (
        children
      )}
    </div>
  );
}
