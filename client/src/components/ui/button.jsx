import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@fashinza/shared/utils.js";

/**
 * Buttons: 6px radius, semibold labels, flat fills, and a 1px press when clicked. Sizes: sm 32px, md 40px, lg 48px (marketing);
 * below `sm` every size grows to at least 40px so it is a comfortable touch target. `group/button` lets a
 * trailing arrow nudge on hover (`group-hover/button:translate-x-0.5`). Variants:
 *  - primary  ink (ivory in dark), the default action on a page
 *  - accent   teal (accent-strong, so white labels pass 4.5:1): the single most important action on a screen ("Create production project")
 *  - outline  secondary actions (hairline border on surface)
 *  - ghost    tertiary / toolbar actions
 *  - subtle   quiet filled secondary (muted surface)
 *  - danger   destructive confirmations
 *  - inverse  light button on dark photo panels
 *  - mint     mint fill with navy label: the main action on brand-blue bands
 *  - link     inline text action in accent-strong (no padding, no fixed height)
 */
const buttonVariants = cva(
  "group/button relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-[color,background-color,border-color,box-shadow,translate] duration-200 ease-out active:translate-y-px disabled:pointer-events-none disabled:opacity-45 aria-busy:cursor-progress [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-fg hover:bg-primary-hover",
        accent: "bg-accent-strong text-accent-fg hover:bg-accent-hover",
        outline: "border border-line-strong bg-surface text-ink hover:border-line-control hover:bg-surface-hover",
        mint: "bg-accent-inverse text-on-mint hover:bg-white",
        ghost: "text-ink hover:bg-surface-hover",
        subtle: "bg-surface-muted text-ink hover:bg-line",
        danger: "bg-danger text-danger-fg hover:bg-danger-strong",
        inverse: "bg-ink-inverse text-inverse hover:bg-ink-inverse/85",
        link: "rounded-xs text-accent-strong underline-offset-4 hover:underline active:translate-y-0",
      },
      size: {
        sm: "h-8 px-3 text-[13px] max-sm:h-10",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-[0.9375rem]",
        icon: "size-10",
      },
    },
    compoundVariants: [
      // Inline text links never get a fixed height or horizontal padding, whatever size is passed.
      { variant: "link", size: ["sm", "md", "lg", "icon"], class: "h-auto px-0 max-sm:h-auto" },
      { variant: "link", size: "sm", class: "text-[13px]" },
    ],
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export function Button({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }) {
  if (asChild) {
    return (
      <Slot className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || props["aria-busy"] || undefined}
      {...props}
    >
      {loading && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export { buttonVariants };
