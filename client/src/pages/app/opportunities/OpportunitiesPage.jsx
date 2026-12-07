import { Link, useLoaderData } from "react-router";
import { FileSearch } from "lucide-react";
import { DataTable, EmptyState, MobileCard, MobileCardList, PageHeader, Pagination, StatusBadge } from "@/components/app/primitives";
import { FilterBar } from "@/components/app/filter-bar";
import { ScoreRing } from "@/components/projects/match-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageMeta } from "@/components/meta";
import { AccountApprovalNotice, accountIsApproved } from "@/components/app/account-approval";
import { loadData, searchOf } from "@/lib/data";
import { PROJECT_STATUS, QUOTATION_STATUS, categoryLabel } from "@fashinza/shared/labels.js";
import { formatDate, formatNumber, relativeDays } from "@fashinza/shared/format.js";
import { cn } from "@fashinza/shared/utils.js";

/** /opportunities — port of src/app/(app)/opportunities/page.tsx (gate: onboarded MANUFACTURER). */

const FILTERS = [
  { value: "new", label: "New — not quoted" },
  { value: "open", label: "Open for quotes" },
  { value: "all", label: "All, including closed" },
];

export async function loader({ request, user }) {
  // A factory waiting for account approval (or rejected) sees the approval notice; the API would refuse anyway.
  if (!accountIsApproved(user)) return { locked: true, actor: user };
  const sp = searchOf(request);
  const filter = ["new", "open", "all"].includes(sp.filter ?? "") ? sp.filter : "open";
  const data = await loadData("/api/opportunities", { request, query: { filter, q: sp.q, page: Number(sp.page) || 1 } });
  return { data, sp, filter };
}

export default function OpportunitiesPage() {
  const loaded = useLoaderData();
  if (loaded.locked) {
    return (
      <>
        <PageMeta title="Opportunities" />
        <PageHeader title="Opportunities" description="Brand projects that your factory meets every requirement of." />
        <AccountApprovalNotice user={loaded.actor} />
      </>
    );
  }
  return <OpportunityList {...loaded} />;
}

function OpportunityList({ data, sp, filter }) {
  const verified = data.verified;
  const viewHref = (f) => {
    const q = new URLSearchParams(Object.entries({ filter: f === "open" ? undefined : f, q: sp.q }).filter(([, x]) => x));
    return q.size ? `/opportunities?${q}` : "/opportunities";
  };
  const isNew = (m) => !m.project.quotations[0] && ["SUBMITTED", "QUOTING"].includes(m.project.status);
  const status = (m) => {
    const q = m.project.quotations[0];
    return q ? <StatusBadge map={QUOTATION_STATUS} value={q.status} /> : <StatusBadge map={PROJECT_STATUS} value={m.project.status} />;
  };

  return (
    <>
      <PageMeta title="Opportunities" />
      <PageHeader title="Opportunities" description="Projects whose requirements your verified factory meets. Only matched factories can see these projects." />

      <nav aria-label="Opportunity views" className="-mx-4 mb-4 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-5">
          {FILTERS.map((f) => (
            <li key={f.value} className="shrink-0">
              <Link
                to={viewHref(f.value)}
                aria-current={filter === f.value ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-10 items-center border-b-2 text-sm transition-colors duration-150",
                  filter === f.value ? "border-accent font-medium text-ink" : "border-transparent text-ink-muted hover:border-line-strong hover:text-ink",
                )}
              >
                {f.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <FilterBar basePath="/opportunities" q={sp.q} searchLabel="Search by project name" hidden={{ filter: filter === "open" ? undefined : filter }} />

      {data.items.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title={verified ? "No opportunities here yet" : "Get verified to receive opportunities"}
          description={
            verified
              ? "When a brand submits a project that matches your categories, capacity, lead time and certifications, it appears here and you are notified."
              : "Matching only considers verified factories. Upload your documents and request verification from your factory profile."
          }
          action={
            verified ? (
              filter !== "all" && (
                <Button asChild variant="outline">
                  <Link to="/opportunities?filter=all">Show closed opportunities</Link>
                </Button>
              )
            ) : (
              <Button asChild variant="accent">
                <Link to="/factory#verification">Go to verification</Link>
              </Button>
            )
          }
        />
      ) : (
        <>
          <DataTable
            label="Opportunities"
            cards={
              <MobileCardList>
                {data.items.map((m) => (
                  <MobileCard
                    key={m.id}
                    href={`/opportunities/${m.project.id}`}
                    title={m.project.name}
                    badge={status(m)}
                    meta={`${m.project.brand.brandProfile?.companyName ?? "Brand"} · ${categoryLabel(m.project.category)} · ${formatNumber(m.project.quantity)} units · deliver by ${formatDate(m.project.deadline)}`}
                  >
                    <span className="flex items-center justify-between gap-3 text-xs text-ink-muted">
                      <span className="tabular">
                        Match score <span className="font-semibold text-ink">{Number(m.score).toFixed(0)}</span>/100
                      </span>
                      {isNew(m) && <Badge tone="ink">New</Badge>}
                    </span>
                  </MobileCard>
                ))}
              </MobileCardList>
            }
          >
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Project</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="num">
                    Quantity
                  </th>
                  <th scope="col">Deliver by</th>
                  <th scope="col">Match</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((m) => (
                  <tr key={m.id}>
                    <td className="max-w-80">
                      <span className="flex items-center gap-2">
                        <Link to={`/opportunities/${m.project.id}`} className="cell-primary truncate">
                          {m.project.name}
                        </Link>
                        {isNew(m) && <Badge tone="ink">New</Badge>}
                      </span>
                      <p className="truncate text-xs leading-5 text-ink-muted">
                        {m.project.brand.brandProfile?.companyName ?? "Brand"}
                        {m.project.brand.brandProfile?.country ? ` · ${m.project.brand.brandProfile.country}` : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap">{categoryLabel(m.project.category)}</td>
                    <td className="num">{formatNumber(m.project.quantity)}</td>
                    <td className="tabular whitespace-nowrap">
                      {formatDate(m.project.deadline)}
                      {m.project.deadline && ["SUBMITTED", "QUOTING"].includes(m.project.status) && (
                        <p className="text-xs text-ink-muted">{relativeDays(m.project.deadline)}</p>
                      )}
                    </td>
                    <td>
                      <ScoreRing score={Number(m.score)} size="sm" />
                    </td>
                    <td>{status(m)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
          <Pagination page={data.page} pages={data.pages} total={data.total} basePath="/opportunities" params={{ filter, q: sp.q }} />
        </>
      )}
    </>
  );
}
