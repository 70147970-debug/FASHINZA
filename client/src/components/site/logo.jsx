import { Link } from "react-router";
import { cn } from "@fashinza/shared/utils.js";

/**
 * The brand mark: a navy tile whose lower edge is pinked (cut in a zigzag, like fabric trimmed with pinking
 * shears), with a mint "F". Readable on brand blue, mint and white alike.
 */
export function LogoMark({ className }) {
  return (
    <span aria-hidden className={cn("relative grid size-8 shrink-0 place-items-center", className)}>
      <svg viewBox="0 0 32 32" className="absolute inset-0 size-full">
        <path d="M0 0h32v27l-4 4-4-4-4 4-4-4-4 4-4-4-4 4-4-4z" fill="#10233f" />
        <path d="M10 6.5h12.5v3.6h-8.3v3.6h7.2v3.5h-7.2v6.3H10z" fill="#d7f4f1" />
      </svg>
    </span>
  );
}

/** Mark plus "Fashinza" wordmark. The word takes the surrounding ink colour (navy on blue bands). */
export function Logo({ className, href = "/" }) {
  return (
    <Link to={href} className={cn("inline-flex min-h-10 shrink-0 items-center gap-2.5 rounded-md", className)} aria-label="Fashinza home">
      <LogoMark />
      <span aria-hidden className="text-[1.25rem] font-extrabold tracking-[-0.035em] text-ink">
        Fashinza
      </span>
    </Link>
  );
}
