import { useEffect, useRef, useState } from "react";
import { cn } from "@fashinza/shared/utils.js";

/** True when content should appear at once: no IntersectionObserver, or the visitor prefers reduced motion. */
function showImmediately() {
  if (typeof window === "undefined" || !("IntersectionObserver" in window)) return true;
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

/**
 * Fades its content up once, the first time it scrolls into view (the `fz-reveal` utility in globals.css).
 * `delay` (ms) staggers items in a row. Content is in the DOM from the start, so links and text stay reachable.
 */
export function Reveal({ as: Tag = "div", delay = 0, className, style, children, ...props }) {
  const ref = useRef(null);
  const [shown, setShown] = useState(showImmediately);

  useEffect(() => {
    const el = ref.current;
    if (shown || !el) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shown]);

  return (
    <Tag ref={ref} data-reveal={shown ? "in" : "out"} className={cn("fz-reveal", className)} style={{ "--reveal-delay": `${delay}ms`, ...style }} {...props}>
      {children}
    </Tag>
  );
}
