import type { ButtonHTMLAttributes } from "react";
import { clsx } from "clsx";
import { buttonClass, buttonStyle, type ButtonSize, type ButtonVariant } from "@/lib/ui/button";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "primary", size = "md", className, style, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={clsx(buttonClass(variant, size), className)}
      style={{ ...buttonStyle(variant), ...style }}
      {...props}
    />
  );
}
