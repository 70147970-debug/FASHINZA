import { Link, useSearchParams } from "react-router";
import { Building2, ShieldCheck, Shirt } from "lucide-react";
import { LoginForm } from "./login-form";
import { Alert } from "@/components/ui/alert";
import { PageMeta } from "@/components/meta";
import { SIGN_IN_AS } from "@/components/site/nav-links";
import { cn } from "@fashinza/shared/utils.js";

/** Copy for each "sign in as" choice (?as=brand|factory|admin). All three post the same form; the server sends each account to its own workspace. */
const AS = {
  brand: {
    icon: Shirt,
    eyebrow: "Brand owner",
    title: "Sign in as a brand owner",
    lead: "Pick up your projects, quotations and production orders where you left them.",
    register: "/register?role=brand",
  },
  factory: {
    icon: Building2,
    eyebrow: "Factory owner",
    title: "Sign in as a factory owner",
    lead: "See matching projects, send quotations and update production progress.",
    register: "/register?role=manufacturer",
  },
  admin: {
    icon: ShieldCheck,
    eyebrow: "Administrator",
    title: "Admin sign in",
    lead: "Review brand and factory accounts, verify factory documents and oversee projects.",
    register: null,
  },
};

/** Signed-in visitors are sent to their workspace by the router before this page renders (src/router.jsx). */
export default function LoginPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const next = searchParams.get("next") ?? undefined;
  const reset = searchParams.get("reset");
  const signedOut = searchParams.get("signedOut");
  const as = AS[searchParams.get("as")] ? searchParams.get("as") : "brand";
  const copy = AS[as];
  const choose = (key) => {
    const params = new URLSearchParams(searchParams);
    params.set("as", key);
    setSearchParams(params, { replace: true });
  };

  return (
    <>
      <PageMeta title={as === "admin" ? "Admin sign in" : "Login"} description="Sign in to manage your garment projects, quotations and production orders on Fashinza." />
      <div role="group" aria-label="Sign in as" className="mb-8 grid grid-cols-3 gap-1 rounded-xl border border-line bg-surface-muted p-1">
        {SIGN_IN_AS.map((r) => {
          const Icon = AS[r.key].icon;
          const selected = r.key === as;
          return (
            <button
              key={r.key}
              type="button"
              aria-pressed={selected}
              onClick={() => choose(r.key)}
              className={cn(
                "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-[13px] font-semibold transition-colors duration-150 sm:text-sm",
                selected
                  ? r.key === "admin"
                    ? "bg-primary text-primary-fg shadow-sm"
                    : "bg-surface text-ink shadow-sm ring-1 ring-line-strong"
                  : "text-ink-muted hover:bg-surface hover:text-ink",
              )}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {r.label}
            </button>
          );
        })}
      </div>
      <p className="eyebrow mb-4 text-accent-strong">{copy.eyebrow}</p>
      <h1 className="font-display text-[2rem] font-[450] leading-[1.1] tracking-[-0.025em] text-ink sm:text-[2.375rem]">{copy.title}</h1>
      <p className="mb-8 mt-3 text-[0.9375rem] leading-6 text-ink-muted">{copy.lead}</p>
      {reset && (
        <Alert tone="success" className="mb-5">
          Your password was changed. Sign in with your new password.
        </Alert>
      )}
      {signedOut && (
        <Alert tone="info" className="mb-5">
          You have been signed out.
        </Alert>
      )}
      <LoginForm next={next} />
      <p className="mt-8 border-t border-line pt-5 text-sm text-ink-muted">
        {copy.register ? (
          <>
            New to Fashinza?{" "}
            <Link
              to={copy.register}
              className="py-2.5 font-medium text-accent-strong underline decoration-accent-line underline-offset-4 transition-colors duration-150 hover:decoration-accent-strong"
            >
              Create an account
            </Link>
          </>
        ) : (
          "Admin accounts are created by Fashinza. Brand and factory owners can choose their option above."
        )}
      </p>
    </>
  );
}
