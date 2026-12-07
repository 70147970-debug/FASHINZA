import { Link, useLoaderData } from "react-router";
import { CalendarDays, Check, CircleDashed, ExternalLink, FileText, LogIn, Mail, MapPin, MessageSquareText } from "lucide-react";
import { DescriptionList, MetaItem, PageHeader, Panel, StatusBadge, Timeline } from "@/components/app/primitives";
import { UserStatusButton } from "@/components/admin/admin-forms";
import { AccountDecision } from "@/components/admin/account-forms";
import { auditTimelineItem } from "@/components/admin/audit-parts";
import { ApprovalBadge } from "@/components/app/account-approval";
import { SocialLinksList } from "@/components/profile/social-links";
import { Alert } from "@/components/ui/alert";
import { PageMeta } from "@/components/meta";
import { loadData } from "@/lib/data";
import { DOCUMENT_STATUS, DOCUMENT_TYPE, PROJECT_STATUS, USER_STATUS, VERIFICATION_STATUS, categoryLabel } from "@fashinza/shared/labels.js";
import { formatDate, formatDateTime, formatNumber } from "@fashinza/shared/format.js";

/** Static page title, also shown when the record is not found (AppErrorBoundary). */
export const handle = { title: "Review account" };

/**
 * /admin/accounts/:id — check a brand or factory, then approve it, reject it or ask for more information
 * (gate: user ADMIN). GET /api/admin/accounts/:id.
 */
export async function loader({ request, params }) {
  const data = await loadData(`/api/admin/accounts/${params.id}`, { request });
  // Whole days since registration (for an account still waiting).
  const days = Math.max(0, Math.floor((Date.now() - new Date(data.account.createdAt).getTime()) / 86400000));
  return { ...data, days };
}

function CheckItem({ done, children }) {
  return (
    <li className="flex items-start gap-2 text-[13px] leading-5">
      {done ? (
        <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-primary text-primary-fg" aria-hidden>
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      ) : (
        <CircleDashed className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
      )}
      <span className={done ? "text-ink" : "text-warning-strong"}>{children}</span>
      <span className="sr-only">{done ? "(yes)" : "(no)"}</span>
    </li>
  );
}

function ExternalUrl({ href }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 break-all rounded-sm font-medium text-accent-strong underline-offset-4 hover:underline">
      {href}
      <ExternalLink className="size-3.5 shrink-0" aria-hidden />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export default function AdminAccountReviewPage() {
  const { account: a, profile: p, activity, documents, factoryProfileId, history, days } = useLoaderData();
  const factory = a.role === "MANUFACTURER";
  const noun = factory ? "factory" : "brand";
  const name = (factory ? p?.businessName : p?.companyName) ?? a.name;
  const links = Array.isArray(p?.socialLinks) ? p.socialLinks : [];
  const place = [p?.city, p?.country].filter(Boolean).join(", ");
  const suspension = a.status === "SUSPENDED" ? history.find((h) => h.action === "USER_SUSPENDED") : undefined;
  const registration = (documents ?? []).find((d) => d.type === "BUSINESS_REGISTRATION" && d.status !== "REJECTED");
  const waitTitle = days === 0 ? "Registered today — waiting for approval" : `Waiting for approval for ${days} day${days === 1 ? "" : "s"}${a.overdue ? " (overdue)" : ""}`;

  return (
    <>
      <PageMeta title={`Review ${noun}`} />
      <PageHeader
        eyebrow={factory ? "Factory account" : "Brand account"}
        title={name}
        breadcrumbs={[{ href: `/admin/accounts${factory ? "?role=MANUFACTURER" : "?role=BRAND"}`, label: "Account approvals" }]}
        meta={
          <>
            <ApprovalBadge status={a.approvalStatus} role={a.role} />
            {a.status !== "ACTIVE" && <StatusBadge map={USER_STATUS} value={a.status} />}
          </>
        }
        metaRow={
          <>
            {place && <MetaItem icon={MapPin}>{place}</MetaItem>}
            <MetaItem icon={Mail}>{a.email}</MetaItem>
            <MetaItem icon={CalendarDays}>Registered {formatDate(a.createdAt)}</MetaItem>
            {a.lastLoginAt && <MetaItem icon={LogIn}>Last signed in {formatDateTime(a.lastLoginAt)}</MetaItem>}
          </>
        }
        actions={
          <>
            <AccountDecision accountId={a.id} role={a.role} name={name} status={a.approvalStatus} />
            <UserStatusButton userId={a.id} name={name} suspended={a.status === "SUSPENDED"} size="md" />
          </>
        }
      />

      {a.approvalStatus === "PENDING" && (
        <Alert tone={a.overdue ? "error" : "warning"} title={waitTitle} className="mb-6">
          {factory
            ? "The factory can edit its profile and upload documents, but cannot see projects or send quotations until you approve it. Check that the factory and its documents are genuine, then approve or reject it. Approving also verifies the factory."
            : "The brand can edit its profile but cannot create projects until you approve it. Check that the company and its website or social media are genuine, then approve or reject it."}
        </Alert>
      )}
      {a.approvalStatus === "PENDING" && a.infoRequest && (
        <Alert tone="info" title="Information requested" className="mb-6">
          <span className="inline-flex gap-2">
            <MessageSquareText className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              {a.infoRequest}
              {a.infoRequestedAt && <span className="text-ink-muted"> · asked {formatDateTime(a.infoRequestedAt)}</span>}
            </span>
          </span>
        </Alert>
      )}
      {a.approvalStatus === "REJECTED" && (
        <Alert tone="error" title="Not approved" className="mb-6">
          {a.approvalNote ?? "No reason was recorded."}
          {a.approvalReviewedAt && (
            <span className="text-ink-muted">
              {" · "}
              {a.approvalReviewedBy?.name ?? "An administrator"}, {formatDateTime(a.approvalReviewedAt)}
            </span>
          )}
        </Alert>
      )}
      {a.approvalStatus === "APPROVED" && a.approvalReviewedAt && (
        <Alert tone="success" title={factory ? "Approved factory" : "Verified brand"} className="mb-6">
          Approved by {a.approvalReviewedBy?.name ?? "an administrator"} on {formatDateTime(a.approvalReviewedAt)}.{a.approvalNote ? ` Note: ${a.approvalNote}` : ""}
        </Alert>
      )}
      {a.status === "SUSPENDED" && (
        <Alert tone="warning" title="Account suspended" className="mb-6">
          {a.statusReason ?? suspension?.reason ?? "No reason was recorded."}
        </Alert>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          {factory ? (
            <Panel title="Factory profile" description={a.profileCompleted ? "As entered by the factory." : "The factory has not completed its profile yet."}>
              <DescriptionList
                items={[
                  { label: "Factory name", value: p?.businessName },
                  { label: "Country", value: p?.country || null },
                  { label: "City", value: p?.city || null },
                  { label: "Categories", value: p?.categories?.length ? p.categories.map(categoryLabel).join(", ") : null, full: true },
                  { label: "Minimum order", value: p?.minOrderQuantity ? `${formatNumber(p.minOrderQuantity)} units` : null },
                  { label: "Monthly capacity", value: p?.maxMonthlyCapacity ? `${formatNumber(p.maxMonthlyCapacity)} units` : null },
                  { label: "Typical lead time", value: p?.typicalLeadTimeDays ? `${p.typicalLeadTimeDays} days` : null },
                  { label: "Contact", value: p?.contactName ? `${p.contactName}${p.contactPhone ? `, ${p.contactPhone}` : ""}` : null },
                  { label: "Description", value: p?.description ? <span className="whitespace-pre-line">{p.description}</span> : null, full: true },
                ]}
              />
            </Panel>
          ) : (
            <Panel title="Company profile" description={a.profileCompleted ? "As entered by the brand." : "The brand has not completed its company profile yet."}>
              <DescriptionList
                items={[
                  { label: "Company name", value: p?.companyName },
                  { label: "Country", value: p?.country || null },
                  { label: "City", value: p?.city },
                  { label: "Phone", value: p?.phone ? <span className="tabular">{p.phone}</span> : null },
                  { label: "Description", value: p?.description ? <span className="whitespace-pre-line">{p.description}</span> : null, full: true },
                ]}
              />
            </Panel>
          )}

          {factory && (
            <Panel
              title="Documents"
              description="Business registration and certificates the factory uploaded."
              actions={
                factoryProfileId && (
                  <Link to={`/admin/factories/${factoryProfileId}`} className="text-[13px] font-medium text-accent-strong underline-offset-4 hover:underline">
                    Review documents
                  </Link>
                )
              }
            >
              {documents?.length ? (
                <ul className="divide-y divide-line-subtle">
                  {documents.map((d) => (
                    <li key={d.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="flex min-w-0 gap-2.5">
                        <FileText className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-ink">{d.certificationName ?? DOCUMENT_TYPE[d.type] ?? d.type}</span>
                          <span className="block truncate text-xs text-ink-muted">
                            {d.fileName}, uploaded {formatDate(d.createdAt)}
                          </span>
                        </span>
                      </span>
                      <StatusBadge map={DOCUMENT_STATUS} value={d.status} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-ink-muted">No documents uploaded yet. You can ask the factory for its business registration.</p>
              )}
            </Panel>
          )}

          <Panel title="Website and social media" description={`Open each link to confirm it belongs to this ${noun}.`}>
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium leading-4 text-ink-muted">Website</p>
                <p className="mt-1 text-sm">{p?.website ? <ExternalUrl href={p.website} /> : <span className="text-ink-muted">No website given.</span>}</p>
              </div>
              <div className="border-t border-line-subtle pt-4">
                <p className="mb-2 text-xs font-medium leading-4 text-ink-muted">Social media</p>
                <SocialLinksList links={links} empty="No social links added." />
              </div>
            </div>
          </Panel>

          <Panel title="Review history" description="Decisions and requests on this account, newest first.">
            <Timeline items={history.map((h) => auditTimelineItem(h, formatDateTime(h.createdAt), { selfIds: [a.id], href: `/admin/accounts/${a.id}` }))} empty="No decisions recorded yet." />
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel title="Review checklist">
            <ul className="space-y-2" aria-label="Review checklist">
              <CheckItem done={a.profileCompleted}>{factory ? "Factory profile completed" : "Company profile completed"}</CheckItem>
              {factory && <CheckItem done={Boolean(registration)}>Business registration uploaded</CheckItem>}
              <CheckItem done={Boolean(p?.website) || links.length > 0}>Website or social media link given</CheckItem>
              <CheckItem done={Boolean(p?.description)}>{factory ? "Factory description given" : "Company description given"}</CheckItem>
            </ul>
            <p className="mt-3 text-xs leading-5 text-ink-muted">These are the facts the {noun} gave; confirming they are genuine is up to you.</p>
          </Panel>

          <Panel title="Account">
            <DescriptionList
              layout="rows"
              items={[
                { label: "Contact person", value: a.name },
                { label: "Email", value: <span className="break-all">{a.email}</span> },
                { label: "Registered", value: <span className="tabular">{formatDate(a.createdAt)}</span> },
                { label: "Last signed in", value: a.lastLoginAt ? <span className="tabular">{formatDate(a.lastLoginAt)}</span> : "Not yet" },
                { label: "Account status", value: <StatusBadge map={USER_STATUS} value={a.status} /> },
                ...(factory && p ? [{ label: "Factory verification", value: <StatusBadge map={VERIFICATION_STATUS} value={p.verificationStatus} /> }] : []),
              ]}
            />
          </Panel>

          {factory ? (
            <Panel title="Activity">
              <DescriptionList
                layout="rows"
                items={[
                  { label: "Quotations", value: <span className="tabular">{formatNumber(activity.quotations)}</span> },
                  { label: "Active orders", value: <span className="tabular">{formatNumber(activity.activeOrders)}</span> },
                ]}
              />
            </Panel>
          ) : (
            <Panel title="Projects" description={`${formatNumber(activity.projects)} project${activity.projects === 1 ? "" : "s"}, ${formatNumber(activity.activeOrders)} active order${activity.activeOrders === 1 ? "" : "s"}`}>
              {activity.recent.length === 0 ? (
                <p className="text-sm text-ink-muted">No projects yet.</p>
              ) : (
                <ul className="divide-y divide-line-subtle">
                  {activity.recent.map((pr) => (
                    <li key={pr.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <span className="min-w-0">
                        <Link to={`/projects/${pr.id}`} className="block truncate rounded-sm text-sm font-medium text-ink underline-offset-4 hover:underline">
                          {pr.name}
                        </Link>
                        <span className="block text-xs text-ink-muted">
                          {categoryLabel(pr.category)}, updated {formatDate(pr.updatedAt)}
                        </span>
                      </span>
                      <StatusBadge map={PROJECT_STATUS} value={pr.status} />
                    </li>
                  ))}
                </ul>
              )}
              {activity.projects > activity.recent.length && (
                <p className="mt-3 text-[13px]">
                  <Link to={`/admin/projects?q=${encodeURIComponent(name)}`} className="font-medium text-accent-strong underline-offset-4 hover:underline">
                    All {formatNumber(activity.projects)} projects
                  </Link>
                </p>
              )}
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
