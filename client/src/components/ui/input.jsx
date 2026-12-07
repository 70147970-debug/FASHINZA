import * as React from "react";
import { cn } from "@fashinza/shared/utils.js";

/**
 * Shared control styling: 40px high, 8px radius, 1px line-control border (≥3:1), blue border and soft ring on
 * focus, red when aria-invalid.
 */
export const fieldClass =
  "w-full min-w-0 rounded-md border border-line-control bg-surface px-3 text-sm text-ink transition-colors duration-150 placeholder:text-ink-placeholder hover:border-ink-muted shadow-xs focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 focus-visible:outline-none disabled:cursor-not-allowed disabled:border-line-strong disabled:bg-surface-muted disabled:text-ink-muted aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15";

export function Input({ className, ...props }) {
  return (
    <input
      className={cn(
        fieldClass,
        "h-10 file:mr-3 file:h-full file:border-0 file:bg-transparent file:text-[13px] file:font-medium file:text-ink",
        className,
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn(fieldClass, "min-h-24 py-2 leading-relaxed", className)} {...props} />;
}

export function Select({ className, ...props }) {
  return <select className={cn(fieldClass, "select-chevron h-10 cursor-pointer pr-9", className)} {...props} />;
}
