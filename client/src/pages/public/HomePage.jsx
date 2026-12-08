import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { BadgeCheck, Building2, Check, FileText, MapPin, PlayCircle, PackageCheck, Ruler, Scissors, ShieldCheck, Shirt, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Photo, photoCredit } from "@/components/ui/photo";
import { CtaBand, PhotoCredit, Section, WRAP_ON_PHONE } from "@/components/site/marketing";
import { MatchMock } from "@/components/site/product-mocks";
import { FaqList } from "@/components/site/faq-list";
import { Reveal } from "@/components/site/reveal";
import { SIGN_IN_AS } from "@/components/site/nav-links";
import { FAQ } from "@fashinza/shared/faq.js";
import { GARMENT_CATEGORIES } from "@fashinza/shared/constants.js";
import { PageMeta } from "@/components/meta";
import { cn } from "@fashinza/shared/utils.js";

/*
 * Homepage on the 60/30/10 palette:
 *  1. brand-blue hero; beside the headline a sewing photo with an example garment brief stitched to the factory it
 *     matched (the product's core idea, shown before it is explained). Ends in a pinked edge.
 *  2. mint: the garment categories factories make, as fabric-swatch chips.
 *  3. mint: the two ways in (a white brand card, a blue factory card).
 *  4. white: why each factory matches, with the real matching screen as a preview.
 *  5. blue: the four phases, each with a photo of that stage of work.
 *  6. mint: first questions.  7. blue: closing band.
 */

const HERO_FACTS = ["Free to register", "Factories reviewed by a person", "Matching reasons always shown"];
const SIGN_IN_ICONS = { brand: Shirt, factory: Building2, admin: ShieldCheck };

/** The example brief and match in the hero (illustrative, marked as an example). */
const EXAMPLE_BRIEF = [
  ["Quantity", "500 pcs"],
  ["Fabric", "180 gsm jersey"],
  ["Sizes", "S – XL"],
  ["Certificate", "GOTS"],
];
const EXAMPLE_REASONS = ["Makes T-shirts in jersey", "Minimum order 300, fits 500", "GOTS certificate verified"];

/**
 * Category chips with a fabric-like swatch each. `value` must exist in GARMENT_CATEGORIES (the label is read from there,
 * so the wording matches the project form).
 */
const CATEGORY_SWATCHES = [
  { value: "T_SHIRTS", swatch: "radial-gradient(circle at 30% 30%, #ffffff, #e9eef5)" },
  { value: "DENIM", swatch: "repeating-linear-gradient(45deg, #2f4f7f 0 2px, #4a6fa3 2px 4px)" },
  { value: "KNITWEAR", swatch: "repeating-linear-gradient(90deg, #8a5a44 0 3px, #a8735a 3px 5px)" },
  { value: "ETHNIC_WEAR", swatch: "radial-gradient(circle, #f2c14e 22%, #b8322c 24%)" },
  { value: "ACTIVEWEAR", swatch: "linear-gradient(135deg, #2b8f89 50%, #10233f 50%)" },
  { value: "HOODIES_SWEATSHIRTS", swatch: "radial-gradient(circle at 30% 30%, #9aa6b4, #6c7887)" },
  { value: "DRESSES", swatch: "radial-gradient(circle at 35% 35%, #f4b6c2 25%, #e48aa0 26%)" },
  { value: "OUTERWEAR", swatch: "repeating-linear-gradient(0deg, #4b5a3a 0 2px, #5f7049 2px 4px)" },
  { value: "SHIRTS", swatch: "repeating-linear-gradient(90deg, #ffffff 0 2px, #5e86c2 2px 3px)" },
  { value: "KIDSWEAR", swatch: "radial-gradient(circle, #ffd166 30%, #d7f4f1 32%)" },
  { value: "UNIFORMS_WORKWEAR", swatch: "linear-gradient(#1c3558, #10233f)" },
  { value: "SWIMWEAR", swatch: "repeating-linear-gradient(-45deg, #5e86c2 0 3px, #d7f4f1 3px 6px)" },
];
const CATEGORY_LABEL = Object.fromEntries(GARMENT_CATEGORIES.map((c) => [c.value, c.label.replace(/ \(.*\)$/, "")]));

/** The two ways in. Each card is a short, numbered "what happens next" for that audience. */
const PATHS = [
  {
    icon: Shirt,
    tone: "light",
    photo: "designersSampleFitting",
    position: "55% 35%",
    alt: "Two designers pinning a sample bodice on a dress form in a studio",
    audience: "I'm a fashion brand",
    title: "Turn a design into a finished collection",
    steps: [
      "Brief your garment: category, fabric, sizes, quantity and tech pack",
      "Compare itemised quotations from verified factories that fit",
      "Approve samples, then follow production to delivery",
    ],
    cta: "Start Your Manufacturing Project",
    href: "/register?role=brand",
    more: "More for brands",
    moreHref: "/for-brands",
  },
  {
    icon: Building2,
    tone: "brand",
    photo: "factorySewingLines",
    position: "68% center",
    alt: "Machinists at industrial sewing stations beside stacks of cut fabric in a garment factory",
    audience: "I'm a garment manufacturer",
    title: "Receive projects that fit your floor",
    steps: [
      "List your categories, machinery, MOQ and monthly capacity",
      "Get verified, then receive matching production requests",
      "Quote, submit samples and update progress with photos",
    ],
    cta: "Join as a Manufacturer",
    href: "/register?role=manufacturer",
    more: "More for manufacturers",
    moreHref: "/for-manufacturers",
  },
];

/** What the matching checks (shown next to the matching preview). */
const MATCH_RULES = [
  { title: "Category and fabric", text: "Only factories that make your garment in your fabric are considered." },
  { title: "Order size and capacity", text: "The factory's minimum order and free monthly capacity must fit your quantity and dates." },
  { title: "Certificates and verification", text: "Required certificates are checked, and every factory is verified by a person first." },
];

/** The nine-step journey, grouped into four phases a first-time visitor can take in at a glance. */
const PHASES = [
  {
    icon: FileText,
    title: "Brief",
    text: "Describe the garment once, with sketches, reference images and a measurement chart.",
    photo: "designSketches",
    alt: "Fashion design sketches pinned to a studio board",
  },
  {
    icon: Users,
    title: "Match & quote",
    text: "Verified factories that fit your order are matched by clear rules and send itemised quotes.",
    photo: "fabricRolls",
    alt: "Rolled fabrics in shades of blue and white",
  },
  {
    icon: Scissors,
    title: "Sample & produce",
    text: "Approve the sample, then watch cutting, stitching and finishing milestone by milestone.",
    photo: "fabricCutting",
    alt: "Cutting printed fabric with scissors on a work table",
  },
  {
    icon: PackageCheck,
    title: "Inspect & deliver",
    text: "An AQL quality inspection before shipment, then tracking until you confirm delivery.",
    photo: "qualityInspection",
    alt: "A worker inspecting a garment panel in a factory",
  },
];

const FIRST_QUESTIONS = ["What do I need to start a project?", "How are factories matched to my project?", "How do samples work?", "How do payments work?"];

export default function HomePage() {
  const firstQuestions = FIRST_QUESTIONS.map((q) => FAQ.find((f) => f.q === q)).filter((f) => f !== undefined);

  return (
    <>
      <PageMeta />
      <section aria-labelledby="hero-title" className="on-brand pinked-bottom relative isolate overflow-hidden [--pink:22px]">
        <LiquidBlobs tone="hero" />
        <div className="container-page grid items-center gap-12 pb-20 pt-12 sm:pt-16 lg:grid-cols-12 lg:gap-14 lg:pb-28 lg:pt-20">
          <div className="min-w-0 lg:col-span-7">
            <p className="eyebrow inline-flex rounded-full bg-marigold px-3 py-1 text-on-marigold">Garment manufacturing for fashion brands</p>
            <h1 id="hero-title" className="type-display mt-4 text-balance text-on-brand xl:text-[5.25rem]">
              From Fashion Ideas to Finished Garments.
            </h1>
            <p className="mt-7 max-w-[34rem] text-pretty text-lg leading-8">
              Fashinza matches fashion brands with garment factories that suit their category, fabric and order size, then follows every order from sample to
              delivery.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button asChild variant="mint" size="lg" className={WRAP_ON_PHONE}>
                <Link to="/register?role=brand">Start Your Manufacturing Project</Link>
              </Button>
              <Button asChild variant="primary" size="lg" className={WRAP_ON_PHONE}>
                <Link to="/register?role=manufacturer">Join as a Manufacturer</Link>
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
              {HERO_FACTS.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
            <nav aria-label="Sign in as" className="liquid-glass mt-9 max-w-[36rem] rounded-2xl p-4 sm:p-5">
              <p className="text-sm font-semibold">Already have an account? Sign in as</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {SIGN_IN_AS.map((r) => {
                  const Icon = SIGN_IN_ICONS[r.key];
                  return (
                    <Button key={r.key} asChild variant={r.key === "admin" ? "primary" : "outline"} className="justify-start sm:justify-center">
                      <Link to={r.href}>
                        <Icon aria-hidden /> {r.label}
                      </Link>
                    </Button>
                  );
                })}
              </div>
            </nav>
            <a href="#start" className="mt-7 inline-flex rounded-xs text-sm font-semibold underline underline-offset-4">
              New here? See how it works
            </a>
          </div>
          <HeroComposition />
        </div>
      </section>

      {/* What factories on Fashinza make: an endless row of fabric-swatch chips on the mint canvas (static under
          reduced motion), just under the pinked edge. */}
      <section aria-labelledby="made-title" className="bg-canvas pb-2 pt-12 lg:pt-16">
        <div className="container-page">
          <h2 id="made-title" className="text-balance text-lg font-bold leading-7 tracking-[-0.015em]">
            Factories here make {GARMENT_CATEGORIES.length} kinds of garments, including
          </h2>
        </div>
        <div className="mt-5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_6%,#000_94%,transparent)] motion-reduce:[mask-image:none]">
          <div className="fz-marquee flex w-max gap-2 motion-reduce:w-auto motion-reduce:animate-none">
            {[false, true].map((copy) => (
              <ul
                key={String(copy)}
                aria-hidden={copy || undefined}
                className={cn("flex shrink-0 gap-2 pr-2", copy && "motion-reduce:hidden", !copy && "motion-reduce:mx-auto motion-reduce:max-w-(--container-site) motion-reduce:w-full motion-reduce:shrink motion-reduce:flex-wrap motion-reduce:px-4 sm:motion-reduce:px-6 lg:motion-reduce:px-10")}
              >
                {CATEGORY_SWATCHES.map((c) => (
                  <li
                    key={c.value}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-line-strong bg-surface py-1.5 pl-2 pr-3.5 text-sm font-medium"
                  >
                    <span aria-hidden className="swatch" style={{ background: c.swatch }} />
                    {CATEGORY_LABEL[c.value]}
                  </li>
                ))}
                <li className="inline-flex items-center whitespace-nowrap rounded-full bg-marigold px-3.5 py-1.5 text-sm font-semibold text-on-marigold">
                  and {GARMENT_CATEGORIES.length - CATEGORY_SWATCHES.length} more
                </li>
              </ul>
            ))}
          </div>
        </div>
      </section>

      {/* Two ways in: a white brand card and a blue factory card. */}
      <Section id="start" labelledBy="start-title">
        <div className="max-w-2xl">
          <h2 id="start-title" className="type-section scroll-mt-24 text-balance">
            How will you use Fashinza?
          </h2>
          <p className="mt-4 text-lg leading-8 text-ink-muted">Choose your side to see what happens after you sign up. Both are free.</p>
        </div>
        <div className="mt-12 grid gap-6 lg:grid-cols-2 lg:gap-8">
          {PATHS.map((p, i) => (
            <Reveal key={p.audience} delay={i * 120} className="flex min-w-0">
              <PathCard path={p} />
            </Reveal>
          ))}
        </div>
      </Section>

      {/* Why each factory matches, next to the matching screen. */}
      <Section tone="surface" labelledBy="match-title">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="min-w-0 lg:col-span-5">
            <h2 id="match-title" className="type-section scroll-mt-24 text-balance">
              Every match comes with its reasons
            </h2>
            <p className="mt-4 text-lg leading-8 text-ink-muted">
              No black box. Fashinza checks your brief against each factory's profile and shows exactly what fits and what doesn't.
            </p>
            <ul className="mt-8 space-y-5">
              {MATCH_RULES.map((r) => (
                <li key={r.title} className="flex gap-4">
                  <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-strong">
                    <Check className="size-4" strokeWidth={2.75} />
                  </span>
                  <span>
                    <span className="block font-semibold">{r.title}</span>
                    <span className="mt-0.5 block text-[0.9375rem] leading-6 text-ink-muted">{r.text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Button asChild variant="outline" className="mt-9">
              <Link to="/for-brands">See how sourcing works</Link>
            </Button>
          </div>
          <div className="relative min-w-0 lg:col-span-7">
            <div aria-hidden className="absolute -inset-4 -z-0 rounded-[2rem] bg-canvas sm:-inset-6 lg:-inset-8" />
            <div aria-hidden className="absolute -right-10 -top-10 hidden size-28 rounded-full bg-marigold lg:block" />
            <Reveal className="relative">
              <MatchMock />
            </Reveal>
          </div>
        </div>
      </Section>

      {/* The four phases on brand blue, joined by a stitched (dashed) seam through the numbers. */}
      <Section tone="brand" labelledBy="journey-title">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
          <h2 id="journey-title" className="type-section scroll-mt-24 text-balance text-on-brand lg:col-span-7">
            From brief to delivery in four phases
          </h2>
          <div className="lg:col-span-5">
            <p className="text-lg leading-8">Brand and factory work from one shared order, so both always see the same status.</p>
            <Link to="/user-guide" className="mt-3 inline-flex min-h-10 items-center text-sm font-semibold underline underline-offset-4">
              See all nine steps in the User Guide
            </Link>
          </div>
        </div>
        <ol className="relative mt-14 grid gap-12 sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-4">
          <span aria-hidden className="absolute left-0 right-0 top-6 hidden border-t-2 border-dashed border-line-strong lg:block" />
          {PHASES.map((ph, i) => (
            <Reveal as="li" key={ph.title} delay={i * 110} className="relative min-w-0">
              <span className="relative grid size-12 place-items-center rounded-full bg-marigold text-lg font-extrabold text-on-marigold tabular shadow-[0_0_0_6px_var(--color-brand)]" aria-hidden>
                {i + 1}
              </span>
              <Photo photo={ph.photo} sizes="(min-width: 1024px) 22vw, (min-width: 640px) 45vw, 100vw" aspect="landscape" rounded="2xl" credit="top" alt={ph.alt} className="mt-6" />
              <h3 className="mt-5 flex items-center gap-2 text-xl font-bold">
                <ph.icon className="size-5 shrink-0" strokeWidth={2} aria-hidden />
                {ph.title}
              </h3>
              <p className="mt-2 text-[0.9375rem] leading-6">{ph.text}</p>
            </Reveal>
          ))}
        </ol>
      </Section>

      {/* The real app in a four-minute screen recording, in a glass frame over liquid colour. */}
      <section aria-labelledby="video-title" className="relative isolate overflow-hidden bg-canvas py-16 lg:py-24">
        <LiquidBlobs tone="canvas" />
        <div className="container-page grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="min-w-0 lg:col-span-4">
            <h2 id="video-title" className="type-section scroll-mt-24 text-balance">
              See Fashinza in action
            </h2>
            <p className="mt-4 text-lg leading-8 text-ink-muted">
              A four-minute recording of the real app: a brand briefs a garment, factories quote, and the order runs through sampling, production and delivery.
            </p>
            <Button asChild variant="outline" className="mt-7">
              <Link to="/user-guide#video">
                <PlayCircle aria-hidden /> Watch with chapters
              </Link>
            </Button>
          </div>
          <Reveal className="min-w-0 [perspective:1600px] lg:col-span-8">
            <div className="liquid-glass rounded-[1.75rem] p-2 transition-transform duration-500 ease-out sm:p-3 lg:[transform:rotateY(-7deg)_rotateX(3deg)] lg:hover:[transform:none] lg:focus-within:[transform:none]">
              <video
                controls
                preload="none"
                playsInline
                poster="/videos/user-guide-demo-poster.jpg"
                aria-label="Fashinza demo: the whole process from brief to delivery"
                className="aspect-video w-full rounded-[1.25rem] bg-primary object-cover"
              >
                <source src="/videos/user-guide-demo.webm" type="video/webm" />
                <track kind="captions" src="/videos/user-guide-demo.vtt" srcLang="en" label="English" default />
              </video>
            </div>
          </Reveal>
        </div>
      </section>

      {/* First questions, answered before sign-up. */}
      <Section labelledBy="questions-title">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <h2 id="questions-title" className="type-section scroll-mt-24 text-balance">
              Questions people ask first
            </h2>
            <p className="mt-4 leading-7 text-ink-muted">Short answers before you sign up. Everything else is in the FAQ.</p>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/faq">Read all questions</Link>
            </Button>
          </div>
          <Reveal className="min-w-0 rounded-2xl border border-line bg-surface p-2 sm:p-4 lg:col-span-8">
            <FaqList items={firstQuestions} />
          </Reveal>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}

/**
 * The hero's right side: a sewing photo with an example garment brief (top left) stitched by a dashed thread to the
 * factory it matched (bottom right). The three arrive in one short sequence on load. On phones the factory card sits
 * under the photo, overlapping its bottom edge; from sm both cards sit on the photo, and from lg they overhang it.
 */
function HeroComposition() {
  const ref = useTilt();
  return (
    <figure ref={ref} aria-label="Example: a garment brief and the verified factory it matched" className="tilt-3d relative min-w-0 lg:col-span-5">
      <div
        aria-hidden
        className="absolute -right-2 -top-2 size-2/3 rotate-6 rounded-[2rem] bg-marigold sm:-right-4 sm:-top-4 lg:-right-8 lg:-top-8"
        style={{ translate: "0 0 -40px" }}
      />
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] sm:aspect-[5/4] lg:aspect-[4/5]">
        <Photo
          photo="heroSewing"
          sizes="(min-width: 1024px) 40vw, 100vw"
          fill
          priority
          rounded="none"
          position="62% 55%"
          alt="A machinist guiding a pinstripe garment under the needle of an industrial sewing machine"
        />
        <div aria-hidden className="absolute inset-0 bg-linear-to-t from-scrim/45 via-transparent to-scrim/25" />
        <PhotoCredit photo="heroSewing" className="max-lg:hidden" />
      </div>

      {/* The thread between the two cards (lg only, where the cards overhang). */}
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="fz-rise pointer-events-none absolute inset-0 hidden size-full lg:block" style={{ "--rise-delay": "350ms", translate: "0 0 30px" }}>
        <path className="fz-thread" d="M 22 40 C 22 62, 70 48, 76 66" fill="none" stroke="var(--color-marigold)" strokeWidth="2.5" strokeDasharray="7 6" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>

      <div
        className="fz-rise-float absolute left-3 top-3 w-[min(15.5rem,calc(100%-1.5rem))] rounded-2xl bg-surface p-4 text-ink shadow-float sm:left-5 sm:top-5 lg:-left-10 lg:top-10"
        style={{ "--rise-delay": "150ms", "--z": "60px" }}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-ink-muted">
            <Ruler className="size-3.5" aria-hidden /> Garment brief
          </p>
          <span className="rounded-full bg-marigold-soft px-2 py-0.5 text-[0.6875rem] font-semibold text-marigold-strong">Example</span>
        </div>
        <p className="mt-1.5 text-[1.0625rem] font-bold tracking-[-0.015em]">Organic cotton tee</p>
        <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-line pt-3">
          {EXAMPLE_BRIEF.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[0.6875rem] text-ink-muted">{k}</dt>
              <dd className="tabular truncate text-[0.8125rem] font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div
        className="fz-rise-float relative mx-3 -mt-20 rounded-2xl bg-primary p-4 text-primary-fg shadow-float sm:absolute sm:bottom-5 sm:right-5 sm:mx-0 sm:mt-0 sm:w-[18.75rem] lg:-right-6 lg:bottom-12"
        style={{ "--rise-delay": "550ms", "--z": "90px" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold opacity-80">Matched factory</p>
            <p className="mt-1 flex items-center gap-1.5 font-bold">
              <span className="min-w-0">Example Knit Unit A</span>
              <BadgeCheck className="size-4 shrink-0 text-accent-inverse" aria-label="Verified" />
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-xs opacity-80">
              <MapPin className="size-3" aria-hidden /> Lahore, PK
            </p>
          </div>
          <p className="tabular shrink-0 text-[1.75rem] font-bold leading-none tracking-[-0.03em]">
            91<span className="ml-0.5 text-xs font-medium opacity-70">/100</span>
          </p>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
          <div className="h-full w-[91%] rounded-full bg-marigold" />
        </div>
        <ul className="mt-3 space-y-1 text-xs leading-5">
          {EXAMPLE_REASONS.map((r) => (
            <li key={r} className="flex items-start gap-1.5">
              <Check className="mt-0.5 size-3.5 shrink-0 text-accent-inverse" strokeWidth={3} aria-hidden />
              {r}
            </li>
          ))}
        </ul>
      </div>
      <figcaption className="mt-3 text-xs lg:sr-only">
        <span className="sr-only">Illustrative example; the brief and factory are not real. </span>
        <span aria-hidden>{photoCredit("heroSewing")}</span>
      </figcaption>
    </figure>
  );
}

/** One audience card: the brand card is white, the factory card is brand blue (each with its own button colour). */
function PathCard({ path: p }) {
  const blue = p.tone === "brand";
  return (
    <article className={cn("flex w-full min-w-0 flex-col rounded-[1.75rem] p-2", blue ? "on-brand" : "border border-line bg-surface")}>
      <Photo photo={p.photo} sizes="(min-width: 1024px) 40vw, 100vw" aspect="wide" rounded="2xl" position={p.position} credit="top" alt={p.alt} />
      <div className="flex flex-1 flex-col px-4 pb-5 pt-6 sm:px-6 sm:pb-7">
        <p
          className={cn(
            "inline-flex items-center gap-2 self-start rounded-full px-3 py-1 text-sm font-semibold",
            blue ? "bg-marigold text-on-marigold" : "bg-accent-soft text-accent-strong",
          )}
        >
          <p.icon className="size-4" aria-hidden />
          {p.audience}
        </p>
        <h3 className={cn("mt-4 text-balance text-2xl font-bold tracking-[-0.025em] sm:text-[1.75rem]", blue && "text-on-brand")}>{p.title}</h3>
        <ol className="mt-5 space-y-3">
          {p.steps.map((s, i) => (
            <li key={s} className="flex gap-3.5">
              <span
                aria-hidden
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular",
                  blue ? "bg-primary text-primary-fg" : "bg-accent-strong text-accent-fg",
                )}
              >
                {i + 1}
              </span>
              <span className="text-[0.9375rem] leading-6">{s}</span>
            </li>
          ))}
        </ol>
        <div className="mt-auto flex flex-col gap-3 pt-8 sm:flex-row sm:items-center sm:gap-6">
          <Button asChild variant={blue ? "mint" : "accent"} size="lg" className={`self-start ${WRAP_ON_PHONE}`}>
            <Link to={p.href}>{p.cta}</Link>
          </Button>
          <Button asChild variant="link" className={cn(blue && "text-ink")}>
            <Link to={p.moreHref}>{p.more}</Link>
          </Button>
        </div>
      </div>
    </article>
  );
}

/**
 * 3D tilt for the hero composition: the figure turns a few degrees towards the pointer anywhere in the hero. Only
 * for a fine pointer that can hover, and never under reduced motion; values are written as CSS variables, so React
 * does not re-render on pointer moves.
 */
function useTilt() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return undefined;
    const area = el.closest("section") ?? el;
    let frame = 0;
    const move = (e) => {
      const r = el.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / r.width));
      const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / r.height));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        el.style.setProperty("--ry", `${(x * 9).toFixed(2)}deg`);
        el.style.setProperty("--rx", `${(-y * 7).toFixed(2)}deg`);
      });
    };
    const leave = () => {
      cancelAnimationFrame(frame);
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
    };
  }, []);
  return ref;
}

/** Liquid colour blobs behind a band: brighter blues and marigold on the blue hero, soft blue and mint on the canvas. */
function LiquidBlobs({ tone }) {
  const hero = tone === "hero";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <span className={cn("liquid-blob -left-[12%] -top-[25%] size-[38rem] opacity-70", hero ? "bg-[#86a9df] dark:bg-[#2f5590]" : "bg-[#b9cdec] dark:bg-[#1d3a5f]")} />
      <span className={cn("liquid-blob -right-[14%] top-[8%] size-[32rem] opacity-60 [animation-delay:-8s]", hero ? "bg-[#3f6aa8] dark:bg-[#1b3459]" : "bg-[#a9e6df] dark:bg-[#124a46]")} />
      <span className={cn("liquid-blob -bottom-[30%] left-[28%] size-[28rem] [animation-delay:-16s]", hero ? "bg-marigold opacity-35" : "bg-marigold opacity-25")} />
    </div>
  );
}
