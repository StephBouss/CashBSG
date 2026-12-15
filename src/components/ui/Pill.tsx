import type { ReactNode } from "react";
import { clsx } from "clsx";

const TONES = {
  primary: {
    background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
    border: "1px solid color-mix(in srgb, var(--color-primary) 35%, transparent)",
    color: "var(--color-primary-dark)",
  },
  action: {
    background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
    border: "1px solid color-mix(in srgb, var(--accent-text) 30%, transparent)",
    color: "var(--accent-text)",
  },
  danger: { background: "rgba(254,226,226,0.9)", border: "1px solid rgba(220,38,38,0.35)", color: "#991B1B" },
  neutral: {
    background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
    border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)",
    color: "var(--color-muted-foreground)",
  },
} as const;

/** Badge arrondi, comme celui du haut de l'accueil. */
export function Pill({ children, tone = "primary", className }: { children: ReactNode; tone?: keyof typeof TONES; className?: string }) {
  return (
    <span
      className={clsx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium backdrop-blur-glass", className)}
      style={TONES[tone]}
    >
      {children}
    </span>
  );
}
