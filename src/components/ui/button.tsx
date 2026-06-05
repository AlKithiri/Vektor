import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils";

type ButtonVariant = "default" | "ghost" | "toggle" | "icon";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  active?: boolean;
};

const variantClass: Record<ButtonVariant, string> = {
  default:
    "border border-cyan-400/30 bg-cyan-400/12 text-cyan-100 hover:border-cyan-300/70 hover:bg-cyan-400/20",
  ghost:
    "border border-transparent bg-transparent text-slate-400 hover:border-slate-700 hover:bg-slate-900/80 hover:text-slate-100",
  toggle:
    "border border-slate-800 bg-slate-950/80 text-slate-400 hover:border-cyan-400/40 hover:text-cyan-100",
  icon:
    "border border-slate-800 bg-slate-950/80 text-slate-300 hover:border-cyan-400/50 hover:text-cyan-100",
};

export function Button({
  className,
  variant = "default",
  active,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-cyan-400/50 disabled:pointer-events-none disabled:opacity-50",
        variantClass[variant],
        active && "border-cyan-400/80 bg-cyan-400/15 text-cyan-100 shadow-[0_0_22px_rgba(6,182,212,0.18)]",
        className,
      )}
      {...props}
    />
  );
}
