import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * Compact pill used for source names, severity labels, and lightweight metadata.
 * Callers can pass extra classes to color-code the badge while preserving the
 * shared sizing, casing, and border treatment.
 */
export function Badge({ className, ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-slate-700/70 bg-slate-800/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-300",
        className,
      )}
      {...props}
    />
  );
}
