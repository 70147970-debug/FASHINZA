import { Link } from "react-router";
import { Check, ClipboardList, Factory, FileText, Info, Ruler, ScanSearch, Scissors, Shirt, Tag, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Photo, photoCredit } from "@/components/ui/photo";
import { cn } from "@fashinza/shared/utils.js";

/*
 * Public-website building blocks ("Pinked").
 * Sections alternate between brand blue (`tone="brand"`, navy text, white large headings) and mint (`canvas`,
 * default); white (`surface`) is for dense content. Teal marks actions and links. Page heroes end in a pinked
 * (zigzag) edge. Layouts are left aligned and sparse.
 */

/** Phones: let long call-to-action labels wrap instead of pushing the page sideways at 320px. */
export const WRAP_ON_PHONE = "max-sm:h-auto max-sm:min-h-11 max-sm:whitespace-normal max-sm:py-2.5 max-sm:text-center";

/**
 * Photographer credit for a full-bleed photo whose scrim is a separate layer on top of `<Photo>` (hero, closing
 * band, sign-in panel): rendered after the scrim so it is not dimmed. Same look as `<Photo credit>`.
 */
export function PhotoCredit({ photo, decorative = false, className }) {
  return (
    <small
      aria-hidden={decorative || undefined}
      className={cn(
        "absolute right-2 top-2 z-10 max-w-[calc(100%-1rem)] truncate rounded-xs bg-scrim/75 px-1.5 py-0.5 text-[0.6875rem] leading-4 text-ink-inverse",
        className,
      )}
    >
      {photoCredit(photo)}
    </small>
  );
}

/** Ivory-outline button for dark photographic bands (a dark scrim fill keeps the label legible). */
export const ON_PHOTO_OUTLINE =
  "glass-ink border border-ink-inverse/30 text-ink-inverse hover:bg-ink-inverse/15 hover:text-ink-inverse focus-visible:outline-ink-inverse";

export function Section({ className, tone = "default", children, id, labelledBy, containerClassName }) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn(
        "scroll-mt-20 py-16 lg:py-24",
        tone === "default" && "bg-canvas",
        tone === "surface" && "border-y border-line bg-surface",
        (tone === "brand" || tone === "inverse") && "on-brand",
        className,
      )}
    >
      <div className={cn("container-page", containerClassName)}>{children}</div>
    </section>
  );
}

/** Small blue eyebrow above a section title. `index` is accepted for compatibility and not shown. */
// eslint-disable-next-line no-unused-vars
export function Kicker({ index, children, className }) {
  return <p className={cn("eyebrow text-accent-strong", className)}>{children}</p>;
}

export function SectionHeading({ id, index, eyebrow, title, description, split = false, className, children }) {
  return (
    <div className={cn("mb-10 lg:mb-12", className)}>
      {eyebrow && (
        <Kicker index={index} className="mb-3">
          {eyebrow}
        </Kicker>
      )}
      <div className={cn(split ? "grid gap-5 lg:grid-cols-12 lg:items-end lg:gap-10" : "max-w-2xl")}>
        <h2 id={id} className={cn("type-section scroll-mt-24 text-balance text-ink", split && "lg:col-span-7")}>
          {title}
        </h2>
        {(description || children) && (
          <div className={cn(split ? "lg:col-span-5 lg:pb-1.5" : "mt-5")}>
            {description && <p className="max-w-xl text-base leading-7 text-ink-muted sm:text-lg sm:leading-8">{description}</p>}
            {children && <div className="mt-6 flex flex-wrap gap-3">{children}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Inner-page hero: eyebrow, large Bodoni h1, lead and actions. On the right (lg+) either a composed `aside`
 * (on-this-page navigation, a fact sheet) or a `photo` — an approved photograph in a tall editorial frame.
 */
export function PageHero({ eyebrow, title, description, children, aside, photo }) {
  const media = !aside && photo;
  return (
    <section className="on-brand pinked-bottom">
      <div
        className={cn(
          "container-page grid gap-10 pb-16 pt-12 sm:gap-12 sm:pb-20 sm:pt-16 lg:pb-24 lg:pt-20",
          (aside || media) && "lg:grid-cols-12 lg:items-center lg:gap-12",
        )}
      >
        <div className={cn(aside ? "lg:col-span-6" : media ? "lg:col-span-7 xl:col-span-6" : "max-w-4xl")}>
          <p className="eyebrow mb-5">{eyebrow}</p>
          <h1 className="type-display text-balance text-on-brand">
            {title}
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 sm:text-lg sm:leading-8">{description}</p>
          {children && <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">{children}</div>}
        </div>
        {aside && <div className="min-w-0 lg:col-span-6">{aside}</div>}
        {media && (
          <div className="relative aspect-[4/3] min-w-0 overflow-hidden rounded-3xl lg:col-span-5 lg:col-start-8 lg:aspect-[4/5]">
            <Photo
              photo={media.name}
              alt={media.alt}
              position={media.position}
              sizes="(min-width: 1280px) 460px, (min-width: 1024px) 38vw, (min-width: 640px) 90vw, 100vw"
              priority
              fill
              rounded="3xl"
              credit
            />
          </div>
        )}
      </div>
    </section>
  );
}

/** Feature grid: white cards with an icon tile. */
export function FeatureGrid({ children, columns = 3, className }) {
  return (
    <div className={cn("grid gap-5 sm:grid-cols-2", columns === 3 && "lg:grid-cols-3 lg:gap-6", columns === 4 && "lg:grid-cols-4", className)}>{children}</div>
  );
}

/** An entry of FeatureGrid: icon tile, title, body. */
export function FeatureCard({ icon: Icon, title, children }) {
  return (
    <div className="rounded-lg border border-line bg-surface p-6">
      <span className="grid size-11 place-items-center rounded-lg bg-accent-soft text-accent-strong">
        <Icon className="size-5" strokeWidth={1.75} aria-hidden />
      </span>
      <h3 className="mt-5 text-lg font-semibold leading-7 text-ink">{title}</h3>
      <div className="mt-2 text-[0.9375rem] leading-7 text-ink-muted">{children}</div>
    </div>
  );
}

/** List with small blue check marks. */
export function CheckList({ items, inverted = false, className }) {
  return (
    <ul className={cn("border-t", inverted ? "border-ink-inverse/15" : "border-line", className)}>
      {items.map((item, i) => (
        <li key={i} className={cn("flex gap-3.5 border-b py-3.5 text-[0.9375rem] leading-6", inverted ? "border-ink-inverse/15" : "border-line")}>
          <Check className={cn("mt-1 size-4 shrink-0", inverted ? "text-accent-inverse" : "text-accent")} strokeWidth={2} aria-hidden />
          <span className={inverted ? "text-ink-inverse" : "text-ink"}>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** Numbered steps with circled numbers: stacked, or three columns from lg with `horizontal`. */
export function StepList({ items, horizontal = false, className }) {
  if (horizontal) {
    return (
      <ol className={cn("grid gap-5 lg:grid-cols-3 lg:gap-6", className)}>
        {items.map((s, i) => (
          <li key={s.title} className="rounded-lg border border-line bg-surface p-6">
            <div className="flex items-center justify-between gap-3">
              <span className="grid size-9 place-items-center rounded-full bg-accent-strong text-sm font-bold text-accent-fg tabular" aria-hidden>
                {i + 1}
              </span>
              {s.icon && <s.icon className="size-5 text-ink-subtle" strokeWidth={1.75} aria-hidden />}
            </div>
            <h3 className="mt-5 text-lg font-semibold text-ink">{s.title}</h3>
            <div className="mt-2 text-[0.9375rem] leading-7 text-ink-muted">{s.text}</div>
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol className={cn("space-y-3", className)}>
      {items.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 rounded-lg border border-line bg-surface p-5">
          <span className="grid size-9 place-items-center rounded-full bg-accent-soft text-sm font-bold text-accent-strong tabular" aria-hidden>
            {i + 1}
          </span>
          <div className="min-w-0 pt-1">
            <h3 className="text-base font-semibold leading-6 text-ink">{s.title}</h3>
            <div className="mt-1 text-[0.9375rem] leading-7 text-ink-muted">{s.text}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** "Example data" marker for every product preview on the public website. */
export function ExampleBadge({ children = "Example data" }) {
  return (
    <Badge tone="warning" dot>
      {children}
    </Badge>
  );
}

/** Frame for a composed product preview. `label` names it for assistive technology. */
export function MockFrame({ label, caption, children, className }) {
  return (
    <figure className={cn("relative min-w-0", className)} aria-label={label}>
      {children}
      {caption && (
        <figcaption className="mt-3 flex items-start gap-1.5 text-xs leading-5 text-ink-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {caption}
        </figcaption>
      )}
    </figure>
  );
}

/**
 * The manufacturing journey, in nine steps. Steps 1–3 (sourcing) happen on the project page; steps 4–9 run on
 * the order page as eight production milestones (fabric sourcing, sampling, cutting, stitching, finishing,
 * quality check, shipping and delivery confirmation). The User Guide numbers its detail sections by these steps.
 */
export const JOURNEY = [
  { icon: ClipboardList, title: "Design brief", detail: "Garment, fabric, sizes, quantity and tech pack" },
  { icon: Factory, title: "Factory sourcing", detail: "Manufacturers matched on category, MOQ and capacity" },
  { icon: FileText, title: "Quotations", detail: "Itemised offers compared side by side" },
  { icon: Ruler, title: "Sample development", detail: "Fabric sourced, samples made and approved" },
  { icon: Scissors, title: "Cutting", detail: "Panels cut to pattern, with photo evidence" },
  { icon: Shirt, title: "Stitching", detail: "Garments assembled on the sewing line" },
  { icon: Tag, title: "Finishing", detail: "Pressing, labelling and packing" },
  { icon: ScanSearch, title: "Quality inspection", detail: "AQL inspection before anything ships" },
  { icon: Truck, title: "Delivery", detail: "Shipped with tracking, confirmed on arrival" },
];

/** Steps 1–3 are sourcing; 4–9 are production. */
export const SOURCING_STEPS = 3;

/**
 * The nine-step journey as a numbered sequence: a ruled list on phones, a 3 × 3 grid on tablets and small
 * laptops, and a single rail with a node per step from xl, with phase brackets underneath.
 */
export function JourneyDiagram({ className }) {
  return (
    <div className={className}>
      <ol className="grid border-line-strong sm:grid-cols-3 sm:gap-x-8 xl:grid-cols-9 xl:gap-x-0 xl:border-t">
        {JOURNEY.map((step, i) => {
          const production = i >= SOURCING_STEPS;
          return (
            <li
              key={step.title}
              className={cn(
                "relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 border-t border-line py-4",
                "sm:flex sm:flex-col sm:py-6",
                "xl:border-t-0 xl:py-0 xl:pr-4 xl:pt-8",
              )}
            >
              <span
                className={cn(
                  "grid size-8 place-items-center rounded-full text-sm font-bold tabular",
                  production ? "bg-accent text-accent-fg" : "bg-primary text-primary-fg",
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              <div className="min-w-0 sm:mt-4 xl:mt-5">
                {/* In the nine-column row (xl) the icon sits above the title so long words such as "development" fit the column. */}
                <h3 className="flex items-center gap-2 text-base font-semibold leading-6 text-ink xl:flex-col xl:items-start xl:gap-2 xl:text-[0.9375rem] xl:leading-[1.3]">
                  <step.icon className={cn("size-4 shrink-0", production ? "text-accent-strong" : "text-ink-muted")} strokeWidth={1.5} aria-hidden />
                  <span className="sr-only">Step {i + 1}: </span>
                  {step.title}
                </h3>
                <p className="mt-1 text-[13px] leading-5 text-ink-muted">{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-10 hidden grid-cols-9 text-xs text-ink-muted xl:grid" aria-hidden>
        <div className="col-span-3 mr-5 border-t-2 border-primary pt-2.5">
          <span className="font-medium text-ink">Sourcing</span> · steps 1–3 on the project page
        </div>
        <div className="col-span-6 border-t-2 border-accent pt-2.5">
          <span className="font-medium text-accent-strong">Production</span> · steps 4–9, tracked as eight milestones on the order page
        </div>
      </div>
    </div>
  );
}

/**
 * Closing call to action: a brand-blue band with a large white heading. Pages that serve both audiences show both
 * sign-up buttons; audience pages pass `focused`, which keeps a single main button and turns the other audience's
 * sign-up into a quiet text link. (`photo` is accepted for compatibility and not shown.)
 */
export function CtaBand({
  eyebrow = "Start production",
  title = "Bring your next collection to production",
  description = "Registration is free. Brief your first garment and see which verified manufacturers fit it, or list your factory to receive projects that match your capabilities.",
  primary = "brand",
  focused = false,
}) {
  const brand = { href: "/register?role=brand", label: "Start Your Manufacturing Project", link: "Sourcing for a brand? Start a project" };
  const factory = { href: "/register?role=manufacturer", label: "Join as a Manufacturer", link: "Run a garment factory? Join as a manufacturer" };
  const [main, other] = primary === "brand" ? [brand, factory] : [factory, brand];
  return (
    <section aria-labelledby="cta-title" className="on-brand">
      <div className="container-page grid gap-8 py-20 lg:grid-cols-12 lg:items-end lg:py-28">
        <div className="lg:col-span-7">
          <p className="eyebrow">{eyebrow}</p>
          <h2 id="cta-title" className="mt-3 text-balance text-[2.5rem] font-extrabold leading-[1.02] tracking-[-0.04em] text-on-brand sm:text-[3.25rem] lg:text-[4rem]">
            {title}
          </h2>
        </div>
        <div className="lg:col-span-5">
          <p className="max-w-md text-base leading-7 sm:text-lg sm:leading-8">{description}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <Button asChild variant="mint" size="lg" className={WRAP_ON_PHONE}>
              <Link to={main.href}>{main.label}</Link>
            </Button>
            {focused ? (
              <Link to={other.href} className="inline-flex min-h-11 items-center self-start text-sm font-semibold underline underline-offset-4 sm:self-auto">
                {other.link}
              </Link>
            ) : (
              <Button asChild variant="primary" size="lg" className={WRAP_ON_PHONE}>
                <Link to={other.href}>{other.label}</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
