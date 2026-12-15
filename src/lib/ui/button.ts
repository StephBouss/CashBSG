import type { CSSProperties } from "react";
import { clsx } from "clsx";

export type ButtonVariant = "primary" | "glass" | "ghost" | "action" | "danger";
export type ButtonSize = "sm" | "md";

const SIZES: Record<ButtonSize, string> = {
  sm: "px-3 py-2 text-xs",
  md: "px-5 py-3 text-sm",
};

/** Classes d'un bouton ; aussi utilisables sur un <Link> stylé en bouton. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-transform duration-200",
    "hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
    variant === "ghost" ? "text-foreground hover:bg-black/5" : variant === "glass" ? "text-foreground" : "text-white",
    SIZES[size]
  );
}

export function buttonStyle(variant: ButtonVariant = "primary"): CSSProperties {
  switch (variant) {
    case "primary":
      return { background: "var(--primary-gradient)", boxShadow: "0 8px 24px rgba(4,120,87,0.28)" };
    case "action":
      return {
        background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
        boxShadow: "0 8px 24px rgba(194,65,12,0.3)",
      };
    case "danger":
      return {
        background: "linear-gradient(135deg, var(--accent-danger-from), var(--accent-danger-to))",
        boxShadow: "0 8px 24px rgba(185,28,28,0.28)",
      };
    case "glass":
      return {
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.65)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
        boxShadow: "0 4px 16px rgba(120,120,180,0.1)",
      };
    case "ghost":
      return {};
  }
}
