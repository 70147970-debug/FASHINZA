import { useLoaderData } from "react-router";
import { BadgeCheck, ClipboardList, Eye, FileCheck2, ShieldCheck, Sparkles } from "lucide-react";
import { loadJson } from "@/lib/api";
import { PageHeader, Panel } from "@/components/app/primitives";
import { BrandProfileForm, FactoryProfileForm } from "@/components/profile/profile-forms";
import { BrandApprovalNotice } from "@/components/app/account-approval";
import { cn } from "@fashinza/shared/utils.js";
import { PageMeta } from "@/components/meta";

/**
 * The router has already sent admins to /admin and onboarded users to their workspace (src/router.jsx).
 * BRAND: GET /api/profile/brand; MANUFACTURER: GET /api/profile/factory.
 */
export async function loader({ request, user }) {
  const actor = {
    role: user.role,
    name: user.name,
    email: user.email,
    approvalStatus: user.approvalStatus,
    approvalNote: user.approvalNote,
    approvalInfoRequest: user.approvalInfoRequest,
    profileCompleted: user.profileCompleted,
  };
  const { profile } = await loadJson(user.role === "BRAND" ? "/api/profile/brand" : "/api/profile/factory", { request });
  return { actor, p: profile };
}

export default function OnboardingPage() {
  const { actor, p } = useLoaderData();

  if (actor.role === "BRAND") {
    return (
      <OnboardingLayout
        steps={["Company profile", "Brand approval", "First production project"]}
        title="Tell us about your company"
        description="Factories see your company name and country with the projects you send them. Fashinza checks every new brand within 24–48 hours; then you can create your first production project."
        notice={<BrandApprovalNotice user={actor} profileLink={false} />}
        aside={[
          { icon: Eye, title: "What factories see", text: "Your company name, country and description — shown only with projects you submit." },
          { icon: BadgeCheck, title: "Next: brand approval", text: "Fashinza checks your brand within 24–48 hours and tells you by email and in the app." },
          { icon: ClipboardList, title: "Then brief a project", text: "Describe the product, quantity and deadline. Drafts stay private until you submit." },
          { icon: Sparkles, title: "Get matched", text: "Verified factories that meet every requirement are invited to quote." },
        ]}
      >
        <BrandProfileForm values={{ ...p, country: p?.country || "" }} submitLabel="Save and continue" />
      </OnboardingLayout>
    );
  }

  return (
    <OnboardingLayout
      steps={["Factory profile", "Account review", "Receive projects"]}
      title="Set up your factory profile"
      description="Your profile decides which projects you are matched to. Fashinza reviews every new factory within 24–48 hours; once it's approved you receive matching projects and can send quotations."
      notice={<BrandApprovalNotice user={actor} profileLink={false} />}
      aside={[
        {
          icon: Sparkles,
          title: "Matching uses this profile",
          text: "Categories, processes, minimum order, capacity and lead time decide which projects you see.",
        },
        { icon: FileCheck2, title: "Next: documents", text: "Upload your business registration and any certifications such as GOTS or OEKO-TEX." },
        { icon: ShieldCheck, title: "Then the review", text: "An administrator checks your factory within 24–48 hours and tells you by email and in the app." },
      ]}
    >
      <FactoryProfileForm
        values={{
          businessName: p?.businessName,
          contactName: p?.contactName ?? actor.name,
          contactEmail: p?.contactEmail ?? actor.email,
        }}
        submitLabel="Save and continue"
      />
    </OnboardingLayout>
  );
}

function OnboardingLayout({ steps, title, description, aside, notice, children }) {
  return (
    <div className="mx-auto max-w-6xl">
      <PageMeta title="Complete your profile" />
      <ol aria-label="Setup progress" className="mb-8 flex items-center gap-3 text-[13px]">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-3">
            {i > 0 && <span className="h-px w-6 bg-line-strong sm:w-10" aria-hidden />}
            <span className="flex items-center gap-2" aria-current={i === 0 ? "step" : undefined}>
              <span
                className={cn(
                  "tabular grid size-6 place-items-center rounded-full text-xs font-semibold",
                  i === 0
                    ? "border-2 border-accent bg-surface text-accent-strong ring-4 ring-accent-soft"
                    : "border border-line-strong bg-canvas text-ink-muted",
                )}
                aria-hidden
              >
                {i + 1}
              </span>
              <span className={i === 0 ? "font-medium text-ink" : "text-ink-muted max-sm:sr-only"}>
                <span className="sr-only">
                  Step {i + 1} of {steps.length}
                  {i === 0 ? " (current)" : ""}:{" "}
                </span>
                {s}
              </span>
            </span>
          </li>
        ))}
      </ol>

      <PageHeader title={title} description={description} />
      {notice}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel>{children}</Panel>
        <aside aria-label="What happens next" className="lg:sticky lg:top-20 lg:self-start lg:pt-1">
          <p className="eyebrow border-b border-line-strong pb-3 text-ink-muted">What happens next</p>
          <ul className="divide-y divide-line">
            {aside.map((a, i) => (
              <li key={a.title} className="flex gap-3.5 py-4">
                <span className="tabular w-6 shrink-0 font-display text-lg leading-6 text-accent-strong" aria-hidden>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <a.icon className="size-3.5 shrink-0 text-ink-subtle" aria-hidden />
                    {a.title}
                  </span>
                  <span className="mt-1 block text-[13px] leading-5 text-ink-muted">{a.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}
