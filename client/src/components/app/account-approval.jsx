import { Link } from "react-router";
import { BadgeCheck, Building2, Check, Clock, Factory, Mail, MessageSquareText, Plus, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@fashinza/shared/utils.js";

/*
 * Account approval on a brand's or factory's own pages. New brands and factories are PENDING until an
 * administrator checks them (usually within 24–48 hours). Until then brands can edit their company profile but
 * not create projects, and factories can edit their factory profile and upload documents but cannot see
 * opportunities or send quotations. The session user (GET /api/auth/me) carries `approvalStatus`,
 * `approvalNote` and `approvalInfoRequest`.
 */

/** The element disabled actions point at for their reason. */
export const APPROVAL_NOTICE_ID = "account-approval";

const REVIEWED = ["BRAND", "MANUFACTURER"];

/** Whether this signed-in user's account is approved (administrators and signed-out visitors always are). */
export function accountIsApproved(user) {
  return !user || !REVIEWED.includes(user.role) || (user.approvalStatus ?? "APPROVED") === "APPROVED";
}

/** Whether this signed-in user may create projects (non-brands are never limited here). */
export function brandIsApproved(user) {
  return !user || user.role !== "BRAND" || accountIsApproved(user);
}

/**
 * "Create production project": a link for approved brands; for brands awaiting approval (or rejected) a disabled
 * button that points at the approval notice for its reason.
 */
export function CreateProjectButton({ user, className }) {
  if (brandIsApproved(user)) {
    return (
      <Button asChild variant="accent" className={className}>
        <Link to="/projects/new">
          <Plus /> Create production project
        </Link>
      </Button>
    );
  }
  const reason = user.approvalStatus === "REJECTED" ? "Your brand was not approved." : "Available once Fashinza approves your brand.";
  return (
    <Button variant="accent" disabled aria-describedby={APPROVAL_NOTICE_ID} title={reason} className={className}>
      <Plus /> Create production project
    </Button>
  );
}

/** "Verified brand" / "Approved factory" when approved; "Awaiting approval" / "Not approved" otherwise. */
export function ApprovalBadge({ status, role = "BRAND", className }) {
  const value = status ?? "APPROVED";
  if (value === "APPROVED") {
    return (
      <Badge tone="success" className={className}>
        <BadgeCheck className="size-3.5" aria-hidden /> {role === "MANUFACTURER" ? "Approved factory" : "Verified brand"}
      </Badge>
    );
  }
  return (
    <Badge tone={value === "REJECTED" ? "danger" : "warning"} dot className={className}>
      {value === "REJECTED" ? "Not approved" : "Awaiting approval"}
    </Badge>
  );
}

/** Brand-only name kept for existing pages. */
export function BrandApprovalBadge(props) {
  return <ApprovalBadge {...props} role="BRAND" />;
}

function Step({ state, children }) {
  return (
    <li className="flex items-start gap-2 text-[13px] leading-5">
      {state === "done" ? (
        <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-success-line bg-success-soft text-success-strong" aria-hidden>
          <Check className="size-2.5" strokeWidth={3.5} />
        </span>
      ) : state === "current" ? (
        <Clock className="mt-0.5 size-4 shrink-0 text-warning-strong" strokeWidth={2} aria-hidden />
      ) : (
        <span className="mt-0.5 size-4 shrink-0 rounded-full border border-line-strong bg-surface" aria-hidden />
      )}
      <span className={state === "todo" ? "text-ink-muted" : "text-ink"}>
        {children}
        <span className="sr-only">{state === "done" ? " (done)" : state === "current" ? " (in progress)" : " (to do)"}</span>
      </span>
    </li>
  );
}

/** Words that differ between a brand and a factory. */
const COPY = {
  BRAND: {
    noun: "brand",
    profile: { href: "/profile", label: "company profile", icon: Building2 },
    locked: "You can't create production projects at the moment.",
    pending:
      "Fashinza checks every new brand within 24–48 hours. You'll get an email and a notification as soon as your brand is approved, and then you can create production projects. Meanwhile, complete your company profile: a website or social media link and a short description help us confirm your brand.",
  },
  MANUFACTURER: {
    noun: "factory",
    profile: { href: "/factory", label: "factory profile", icon: Factory },
    locked: "You can't see brand projects or send quotations at the moment.",
    pending:
      "Fashinza reviews every new factory within 24–48 hours. You'll get an email and a notification as soon as it's approved; then you're matched to brand projects that fit your factory and can send quotations. Meanwhile, complete your factory profile and upload your business registration document: they help us confirm your factory.",
  },
};

/**
 * The approval notice for a brand or factory that is not approved yet (nothing renders once approved).
 * `profileLink` adds a link to the profile (leave it off on the profile and onboarding pages).
 * @param {{ user: { role: string, approvalStatus?: string, approvalNote?: string | null, approvalInfoRequest?: string | null, profileCompleted?: boolean } | null, profileLink?: boolean, className?: string }} props
 */
export function AccountApprovalNotice({ user, profileLink = true, className }) {
  if (accountIsApproved(user)) return null;
  const copy = COPY[user.role] ?? COPY.BRAND;
  const rejected = user.approvalStatus === "REJECTED";
  const ProfileIcon = copy.profile.icon;
  return (
    <section
      id={APPROVAL_NOTICE_ID}
      aria-labelledby={`${APPROVAL_NOTICE_ID}-title`}
      className={cn(
        "mb-6 min-w-0 rounded-lg border p-4 sm:p-5",
        rejected ? "border-danger-line bg-danger-soft/60" : "border-warning-line bg-warning-soft/60",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-md border bg-surface",
            rejected ? "border-danger-line text-danger-strong" : "border-warning-line text-warning-strong",
          )}
          aria-hidden
        >
          {rejected ? <XCircle className="size-5" strokeWidth={1.75} /> : <Clock className="size-5" strokeWidth={1.75} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn("eyebrow", rejected ? "text-danger-strong" : "text-warning-strong")}>Account approval</p>
          <h2 id={`${APPROVAL_NOTICE_ID}-title`} className="type-heading mt-1 break-words text-ink">
            {rejected ? `Your ${copy.noun} was not approved` : `Your ${copy.noun} account is under review`}
          </h2>
          {rejected ? (
            <div className="mt-1 max-w-2xl space-y-2 text-sm leading-6 text-ink">
              {user.approvalNote && (
                <p>
                  <span className="font-medium">Reason from the Fashinza team:</span> <span className="break-words">{user.approvalNote}</span>
                </p>
              )}
              <p className="text-ink-muted">
                {copy.locked} You can still update your {copy.profile.label}. If you think this is a mistake, contact us.
              </p>
            </div>
          ) : (
            <>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-ink-muted">{copy.pending}</p>
              {user.approvalInfoRequest && (
                <div className="mt-3 flex max-w-2xl gap-2.5 rounded-md border border-warning-line bg-surface p-3 text-sm leading-6 text-ink">
                  <MessageSquareText className="mt-0.5 size-4 shrink-0 text-warning-strong" aria-hidden />
                  <p className="min-w-0">
                    <span className="font-semibold">Fashinza asked for more information:</span> <span className="break-words">{user.approvalInfoRequest}</span>
                  </p>
                </div>
              )}
              <ol aria-label="Approval progress" className="mt-3 grid gap-1.5 sm:grid-cols-3">
                <Step state="done">Account created</Step>
                <Step state={user.profileCompleted ? "done" : "current"}>{copy.noun === "brand" ? "Company profile" : "Factory profile"}</Step>
                <Step state="current">Fashinza review (24–48 hours)</Step>
              </ol>
            </>
          )}
          {(profileLink || rejected) && (
            <div className="mt-4 flex flex-wrap gap-2 max-sm:[&>*]:grow">
              {profileLink && (
                <Button asChild variant="outline">
                  <Link to={copy.profile.href}>
                    <ProfileIcon /> {rejected || user.profileCompleted ? `Update ${copy.profile.label}` : `Complete ${copy.profile.label}`}
                  </Link>
                </Button>
              )}
              {rejected && (
                <Button asChild variant="ghost">
                  <Link to="/contact">
                    <Mail /> Contact us
                  </Link>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Earlier name, kept for the brand pages. */
export const BrandApprovalNotice = AccountApprovalNotice;
