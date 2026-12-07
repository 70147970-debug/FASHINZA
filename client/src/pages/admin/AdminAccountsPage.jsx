import { Link, useLoaderData } from "react-router";
import { Factory, Store, Users } from "lucide-react";
import { DataTable, EmptyState, MobileCard, MobileCardList, PageHeader, Pagination, StatusBadge } from "@/components/app/primitives";
import { FilterBar } from "@/components/app/filter-bar";
import { ApprovalBadge } from "@/components/app/account-approval";
import { StatusTabs } from "@/components/orders/order-parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/meta";
import { loadData, searchOf } from "@/lib/data";
import { APPROVAL_STATUS, USER_STATUS } from "@fashinza/shared/labels.js";
import { formatDate, formatNumber } from "@fashinza/shared/format.js";
import { cn } from "@fashinza/shared/utils.js";

/**
 * /admin/accounts — the approval queue for new brands and factories (gate: user ADMIN). Every new account waits
 * here until an administrator approves it, rejects it with a reason, or asks for more information. The pending
 * view lists the longest wait first and flags accounts past the 48-hour promise. GET /api/admin/accounts.
 */

const TABS = [
  { value: "PENDING", label: "Pending" },
  { value: "APPROVED", label: "Approved" },
  { value: "REJECTED", label: "Rejected" },
];

const ROLES = [
  { value: undefined, label: "All accounts", icon: Users },
  { value: "BRAND", label: "Brands", icon: Store },
  { value: "MANUFACTURER", label: "Factories", icon: Factory },
];

export async function loader({ request }) {
  const sp = searchOf(request);
  const status = sp.status && sp.status in APPROVAL_STATUS ? sp.status : sp.status === undefined ? "PENDING" : undefined;
  const role = ["BRAND", "MANUFACTURER"].includes(sp.role) ? sp.role : undefined;
  const data = await loadData("/api/admin/accounts", { request, query: { status: status ?? "ALL", role, q: sp.q, page: Number(sp.page) || 1 } });
  return { data, sp, status, role };
}

/** "Registered today" / "Waiting 3 days" for accounts still waiting. */
function waiting(a) {
  if (a.approvalStatus !== "PENDING") return null;
  const days = Math.max(0, Math.floor((Date.now() - new Date(a.createdAt).getTime()) / 86400000));
  return days === 0 ? "Registered today" : `Waiting ${days} day${days === 1 ? "" : "s"}`;
}

const location = (b) => [b?.city, b?.country].filter(Boolean).join(", ") || "Not given yet";
const roleLabel = (r) => (r === "MANUFACTURER" ? "Factory" : "Brand");

function Waiting({ a }) {
  const text = waiting(a);
  if (!text) return null;
  return <span className={cn("text-xs font-medium", a.overdue ? "text-danger-strong" : "text-warning-strong")}>{a.overdue ? `${text} · overdue` : text}</span>;
}

export default function AdminAccountsPage() {
  const { data, sp, status, role } = useLoaderData();
  const counts = data.counts;
  const pendingView = status === "PENDING";
  const allCount = (counts.PENDING ?? 0) + (counts.APPROVED ?? 0) + (counts.REJECTED ?? 0);
  const roleHref = (r) => {
    const q = new URLSearchParams(Object.entries({ role: r, status: status === "PENDING" ? undefined : (status ?? "ALL"), q: sp.q }).filter(([, v]) => v));
    return q.size ? `/admin/accounts?${q}` : "/admin/accounts";
  };

  const badges = (a) => (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <ApprovalBadge status={a.approvalStatus} role={a.role} />
      {a.infoRequestedAt && a.approvalStatus === "PENDING" && <Badge tone="info">Information requested</Badge>}
      {a.status !== "ACTIVE" && <StatusBadge map={USER_STATUS} value={a.status} />}
    </span>
  );
  const name = (a) => a.business?.name ?? a.name;
  const noun = role === "BRAND" ? "brands" : role === "MANUFACTURER" ? "factories" : "accounts";

  return (
    <>
      <PageMeta title="Account approvals" />
      <PageHeader
        eyebrow="Administration"
        title="Account approvals"
        description="Every new brand and factory waits here until you check that the business is real. Until then brands can't create projects and factories can't see projects or send quotations. Aim to decide within 24–48 hours."
      />
      {pendingView && counts.overdue > 0 && (
        <p role="status" className="mb-4 rounded-md border border-danger-line bg-danger-soft px-3 py-2 text-sm text-danger-strong">
          {counts.overdue === 1 ? "1 account has" : `${counts.overdue} accounts have`} waited longer than 48 hours.
        </p>
      )}
      <nav aria-label="Account type" className="mb-4 flex flex-wrap gap-2">
        {ROLES.map((r) => (
          <Link
            key={r.label}
            to={roleHref(r.value)}
            aria-current={role === r.value ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition-colors",
              role === r.value ? "border-accent-strong bg-accent-strong text-accent-fg" : "border-line-strong bg-surface text-ink hover:bg-surface-hover",
            )}
          >
            <r.icon className="size-4" aria-hidden /> {r.label}
          </Link>
        ))}
      </nav>
      <StatusTabs
        basePath="/admin/accounts"
        label="Approval status"
        value={status}
        allValue="ALL"
        allLabel="All"
        allCount={allCount}
        allPosition="end"
        params={{ q: sp.q, role }}
        options={TABS.map((t) => ({ ...t, count: counts[t.value] ?? 0, attention: t.value === "PENDING" }))}
      />
      <FilterBar basePath="/admin/accounts" q={sp.q} searchLabel={`Search ${noun}`} hidden={{ status: pendingView ? undefined : (status ?? "ALL"), role }} />
      {data.items.length === 0 ? (
        <EmptyState
          icon={Users}
          title={pendingView ? `No ${noun} waiting for approval` : `No ${noun} found`}
          description={pendingView ? "New brands and factories appear here as soon as they register." : "Try a different search or another tab."}
          action={
            pendingView ? (
              <Button asChild variant="outline">
                <Link to={`/admin/accounts?status=ALL${role ? `&role=${role}` : ""}`}>Show all {noun}</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <DataTable
            label="Accounts"
            cards={
              <MobileCardList>
                {data.items.map((a) => (
                  <MobileCard
                    key={a.id}
                    href={`/admin/accounts/${a.id}`}
                    title={name(a)}
                    badge={badges(a)}
                    meta={
                      <>
                        {roleLabel(a.role)} · {a.name} · <span className="break-all">{a.email}</span>
                      </>
                    }
                  >
                    <span className="tabular flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
                      <span>{location(a.business)}</span>
                      <span>Registered {formatDate(a.createdAt)}</span>
                      <span>{a.profileCompleted ? "Profile complete" : "Profile not completed"}</span>
                      <Waiting a={a} />
                    </span>
                  </MobileCard>
                ))}
              </MobileCardList>
            }
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Business</th>
                  <th scope="col">Type</th>
                  <th scope="col">Location</th>
                  <th scope="col">Registered</th>
                  <th scope="col">Profile</th>
                  <th scope="col" className="num">
                    Activity
                  </th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id}>
                    <td className="max-w-72">
                      <Link to={`/admin/accounts/${a.id}`} className="cell-primary rounded-sm">
                        {name(a)}
                      </Link>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {a.name} · {a.email}
                      </p>
                    </td>
                    <td className="text-[13px]">{roleLabel(a.role)}</td>
                    <td className="text-[13px]">{location(a.business)}</td>
                    <td className="whitespace-nowrap">
                      <p className="tabular text-[13px] text-ink">{formatDate(a.createdAt)}</p>
                      <Waiting a={a} />
                    </td>
                    <td className="text-[13px]">
                      {a.profileCompleted ? "Complete" : <span className="text-ink-muted">Not completed</span>}
                      {(a.business?.website || a.business?.socialLinks > 0) && (
                        <p className="text-xs text-ink-muted">
                          {[a.business.website && "Website", a.business.socialLinks > 0 && `${a.business.socialLinks} social link${a.business.socialLinks === 1 ? "" : "s"}`]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}
                    </td>
                    <td className="num">
                      {formatNumber(a.activity)}
                      <p className="text-xs text-ink-muted">{a.role === "MANUFACTURER" ? "quotations" : "projects"}</p>
                    </td>
                    <td>{badges(a)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
          <Pagination page={data.page} pages={data.pages} total={data.total} basePath="/admin/accounts" params={{ status: status ?? "ALL", role, q: sp.q }} />
        </>
      )}
    </>
  );
}
