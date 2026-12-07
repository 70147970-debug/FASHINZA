import { Link } from "react-router";
import { Building2, Check, FileText, PackageCheck, Scissors, ShieldCheck, Shirt, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { CtaBand, Section, WRAP_ON_PHONE } from "@/components/site/marketing";
import { FaqList } from "@/components/site/faq-list";
import { FAQ } from "@fashinza/shared/faq.js";
import { PageMeta } from "@/components/meta";
import { SIGN_IN_AS } from "@/components/site/nav-links";

const SIGN_IN_ICONS = { brand: Shirt, factory: Building2, admin: ShieldCheck };

/*
 * Homepage, kept to five sections: a brand-blue hero ending in a pinked edge, the two ways in (mint), the four
 * phases (blue), first questions (mint) and the closing band (blue).
 */

const HERO_FACTS = ["Free to register", "Factories reviewed by a person", "Matching reasons always shown"];

/** The two ways in. Each card is a short, numbered "what happens next" for that audience. */
const PATHS = [
  {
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

/** The nine-step journey, grouped into four phases a first-time visitor can take in at a glance. */
const PHASES = [
  { icon: FileText, title: "Brief", text: "Describe the garment once, with sketches, reference images and a measurement chart." },
  { icon: Users, title: "Match & quote", text: "Verified factories that fit your order are matched by clear rules and send itemised quotes." },
  { icon: Scissors, title: "Sample & produce", text: "Approve the sample, then watch cutting, stitching and finishing milestone by milestone." },
  { icon: PackageCheck, title: "Inspect & deliver", text: "An AQL quality inspection before shipment, then tracking until you confirm delivery." },
];

const FIRST_QUESTIONS = ["What do I need to start a project?", "How are factories matched to my project?", "How do samples work?", "How do payments work?"];

export default function HomePage() {
  const firstQuestions = FIRST_QUESTIONS.map((q) => FAQ.find((f) => f.q === q)).filter((f) => f !== undefined);

  return (
    <>
      <PageMeta />
      <section aria-labelledby="hero-title" className="on-brand pinked-bottom [--pink:22px]">
        <div className="container-page grid items-center gap-12 pb-20 pt-12 sm:pt-16 lg:grid-cols-12 lg:gap-16 lg:pb-28 lg:pt-20">
          <div className="min-w-0 lg:col-span-7">
            <p className="eyebrow">Garment manufacturing for fashion brands</p>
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
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm font-medium">
              {HERO_FACTS.map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check className="size-4 shrink-0" strokeWidth={2.5} aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
            <nav aria-label="Sign in as" className="mt-9 max-w-[36rem] rounded-2xl border border-line bg-surface/60 p-4 sm:p-5">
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
            <a href="#start" className="mt-8 inline-flex rounded-xs text-sm font-semibold underline underline-offset-4">
              New here? See how it works
            </a>
          </div>
          <div className="relative min-w-0 lg:col-span-5">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl lg:aspect-[4/5]">
              <Photo
                photo="heroSewing"
                sizes="(min-width: 1024px) 40vw, 100vw"
                fill
                priority
                rounded="3xl"
                credit
                position="62% 55%"
                alt="A machinist guiding a pinstripe garment under the needle of an industrial sewing machine"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Two ways in, side by side on the mint canvas. */}
      <Section id="start" labelledBy="start-title">
        <div className="max-w-2xl">
          <h2 id="start-title" className="type-section scroll-mt-24 text-balance">
            How will you use Fashinza?
          </h2>
          <p className="mt-4 text-lg leading-8 text-ink-muted">Choose your side to see what happens after you sign up. Both are free.</p>
        </div>
        <div className="mt-12 grid gap-12 lg:grid-cols-2 lg:gap-16">
          {PATHS.map((p) => (
            <article key={p.audience} className="flex min-w-0 flex-col">
              <Photo
                photo={p.photo}
                sizes="(min-width: 1024px) 40vw, 100vw"
                aspect="wide"
                rounded="2xl"
                position={p.position}
                credit="top"
                alt={p.alt}
              />
              <p className="mt-6 text-sm font-semibold text-accent-strong">{p.audience}</p>
              <h3 className="mt-1 text-balance text-2xl font-bold tracking-[-0.025em]">{p.title}</h3>
              <ol className="mt-5 space-y-3">
                {p.steps.map((s, i) => (
                  <li key={s} className="flex gap-3.5">
                    <span aria-hidden className="w-5 shrink-0 pt-px text-[0.9375rem] font-bold text-accent-strong tabular">
                      {i + 1}.
                    </span>
                    <span className="text-[0.9375rem] leading-6">{s}</span>
                  </li>
                ))}
              </ol>
              <div className="mt-auto flex flex-col gap-3 pt-8 sm:flex-row sm:items-center sm:gap-6">
                <Button asChild variant="accent" size="lg" className={`self-start ${WRAP_ON_PHONE}`}>
                  <Link to={p.href}>{p.cta}</Link>
                </Button>
                <Button asChild variant="link">
                  <Link to={p.moreHref}>{p.more}</Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
      </Section>

      {/* The four phases on brand blue, joined by a stitched (dashed) seam. */}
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
        <ol className="relative mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4 lg:gap-8">
          <span aria-hidden className="absolute left-0 right-0 top-6 hidden border-t-2 border-dashed border-line-strong lg:block" />
          {PHASES.map((ph, i) => (
            <li key={ph.title} className="relative">
              <span className="relative grid size-12 place-items-center rounded-full bg-accent-inverse text-lg font-extrabold text-on-mint tabular" aria-hidden>
                {i + 1}
              </span>
              <h3 className="mt-5 flex items-center gap-2 text-xl font-bold">
                <ph.icon className="size-5 shrink-0" strokeWidth={2} aria-hidden />
                {ph.title}
              </h3>
              <p className="mt-2 text-[0.9375rem] leading-6">{ph.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* First questions, answered before sign-up. */}
      <Section labelledBy="questions-title">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-4">
            <h2 id="questions-title" className="type-section scroll-mt-24 text-balance">
              Questions people ask first
            </h2>
            <Button asChild variant="outline" className="mt-6">
              <Link to="/faq">Read all questions</Link>
            </Button>
          </div>
          <div className="min-w-0 rounded-2xl bg-surface p-2 sm:p-4 lg:col-span-8">
            <FaqList items={firstQuestions} />
          </div>
        </div>
      </Section>

      <CtaBand />
    </>
  );
}
