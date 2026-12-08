import { Link, useLocation } from "react-router";
import { ArrowRight, Menu, ShieldCheck } from "lucide-react";
import { Logo } from "./logo";
import { PUBLIC_NAV, SECONDARY_NAV } from "./nav-links";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@fashinza/shared/utils.js";
import { useScrolledPast } from "./use-scroll";

/**
 * Public header: a sticky brand-blue bar (navy text) with the logo, plain navigation (the active page underlined in
 * navy) and the sign-up action. The sign-up action follows the audience of the page (manufacturer pages invite
 * factories, everything else invites brands). Admin sign-in is a separate navy button (with a shield) so brand owners,
 * factory owners and administrators can each see where to sign in. On phones Login and Admin stay visible next to the
 * menu drawer.
 */
export function SiteHeader({ home }) {
  const { pathname } = useLocation();
  const scrolled = useScrolledPast(8);
  const factory = pathname.startsWith("/for-manufacturers");
  const cta = factory
    ? { href: "/register?role=manufacturer", label: "Join as a Manufacturer", short: "Join as a factory" }
    : { href: "/register?role=brand", label: "Start a Project", short: "Start a Project" };
  const other = factory
    ? { href: "/register?role=brand", label: "Sourcing for a brand? Start a project" }
    : { href: "/register?role=manufacturer", label: "Run a garment factory? Join as a manufacturer" };

  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "on-brand sticky top-0 z-40 transition-[box-shadow,background-color] duration-300",
        scrolled && "shadow-[0_8px_24px_-16px_var(--color-shadow)] backdrop-blur-xl backdrop-saturate-150",
      )}
      // Frosted (liquid glass) once the page scrolls: the blue turns translucent over the content below.
      style={scrolled ? { backgroundColor: "color-mix(in srgb, var(--color-brand) 82%, transparent)" } : undefined}
    >
      <div className="container-page flex h-16 items-center justify-between gap-3 lg:gap-4">
        <Logo />
        <nav aria-label="Main" className="hidden h-full items-stretch gap-1 lg:flex">
          {PUBLIC_NAV.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                to={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative inline-flex shrink-0 items-center whitespace-nowrap px-3 text-sm font-medium transition-colors duration-150",
                  active ? "text-ink" : "text-ink-muted hover:text-ink",
                )}
              >
                {item.label}
                <span
                  aria-hidden
                  className={cn(
                    "absolute inset-x-3 -bottom-px h-0.5 rounded-full transition-[background-color,transform] duration-200",
                    active ? "bg-ink" : "scale-x-0 bg-line-strong group-hover:scale-x-100",
                  )}
                />
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-0.5 sm:gap-1 lg:gap-2">
          <ThemeToggle />
          <span aria-hidden className="mx-1 hidden h-5 w-px bg-line lg:block" />
          <div className="hidden items-center gap-2 lg:flex">
            <Button asChild variant="ghost" className="hidden xl:inline-flex">
              <Link to="/contact" aria-current={pathname === "/contact" ? "page" : undefined}>
                Contact
              </Link>
            </Button>
            {home ? (
              <Button asChild>
                <Link to={home}>Go to dashboard</Link>
              </Button>
            ) : (
              <>
                <Button asChild variant="ghost">
                  <Link to="/login">Login</Link>
                </Button>
                <AdminButton />
                <Button asChild variant="mint">
                  <Link to={cta.href}>
                    <span className="xl:hidden">{cta.short}</span>
                    <span className="hidden xl:inline">{cta.label}</span>
                  </Link>
                </Button>
              </>
            )}
          </div>
          {/* Returning users reach their account in one tap on phones. */}
          <Button asChild variant="ghost" size="sm" className="shrink-0 px-2.5 lg:hidden">
            {home ? (
              <Link to={home}>
                <span className="max-[359px]:hidden">Dashboard</span>
                <span className="min-[360px]:hidden">Account</span>
              </Link>
            ) : (
              <Link to="/login">Login</Link>
            )}
          </Button>
          {!home && <AdminButton compact />}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="-mr-2 lg:hidden" aria-label="Open menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent title="Menu">
              <nav aria-label="Mobile" className="flex flex-col">
                <p className="label-caps border-b border-line pb-2 text-ink-muted">Explore</p>
                {PUBLIC_NAV.map((item) => (
                  <MobileLink key={item.href} href={item.href} active={pathname === item.href}>
                    {item.label}
                  </MobileLink>
                ))}
                <p className="label-caps mt-7 border-b border-line pb-2 text-ink-muted">Company</p>
                {SECONDARY_NAV.map((item) => (
                  <MobileLink key={item.href} href={item.href} active={pathname === item.href}>
                    {item.label}
                  </MobileLink>
                ))}
              </nav>
              <div className="mt-auto flex flex-col gap-2 pt-8">
                {home ? (
                  <SheetClose asChild>
                    <Button asChild variant="accent" size="lg">
                      <Link to={home}>Go to dashboard</Link>
                    </Button>
                  </SheetClose>
                ) : (
                  <>
                    <SheetClose asChild>
                      <Button asChild variant="accent" size="lg" className="h-auto min-h-11 whitespace-normal py-2.5 text-center">
                        <Link to={cta.href}>
                          {cta.label} <ArrowRight />
                        </Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button asChild variant="outline" size="lg">
                        <Link to="/login">Login</Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Button asChild variant="primary" size="lg">
                        <Link to="/login?as=admin">
                          <ShieldCheck aria-hidden /> Admin login
                        </Link>
                      </Button>
                    </SheetClose>
                    <SheetClose asChild>
                      <Link
                        to={other.href}
                        className="inline-flex min-h-11 items-center justify-center rounded-md px-2 text-center text-sm leading-5 text-ink-muted underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline"
                      >
                        {other.label}
                      </Link>
                    </SheetClose>
                  </>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

/** The separate admin sign-in: navy on the blue bar so it reads as its own door, not another nav link. */
function AdminButton({ compact = false }) {
  return (
    <Button asChild variant="primary" size={compact ? "sm" : "md"} className={cn(compact ? "shrink-0 px-2.5 lg:hidden" : "")}>
      <Link to="/login?as=admin" aria-label="Admin sign in">
        <ShieldCheck aria-hidden />
        <span className={cn(compact && "max-[359px]:sr-only")}>Admin</span>
      </Link>
    </Button>
  );
}

function MobileLink({ href, active, children }) {
  return (
    <SheetClose asChild>
      <Link
        to={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex min-h-12 items-center justify-between gap-3 border-b border-line text-base font-semibold transition-colors duration-150",
          active ? "text-ink" : "text-ink-muted hover:text-ink",
        )}
      >
        <span className="flex items-center gap-2.5">
          {active && <span aria-hidden className="size-1.5 rounded-full bg-accent" />}
          {children}
        </span>
        <ArrowRight className="size-4 text-ink-subtle transition-colors duration-150 group-hover:text-accent" aria-hidden />
      </Link>
    </SheetClose>
  );
}
