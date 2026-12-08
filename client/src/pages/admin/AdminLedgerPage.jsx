import { Link, useLoaderData } from "react-router";
import { BookOpen } from "lucide-react";
import { EmptyState, PageHeader, Pagination } from "@/components/app/primitives";
import { FinanceFilters, financeQuery } from "@/components/admin/finance-filters";
import { Select } from "@/components/ui/input";
import { PageMeta } from "@/components/meta";
import { loadData, searchOf } from "@/lib/data";
import { LEDGER_ENTRY } from "@fashinza/shared/labels.js";
import { formatDateTime, formatMoney } from "@fashinza/shared/format.js";

/**
 * /admin/ledger — the append-only financial ledger. Entries are never edited or deleted; corrections are new
 * entries (a reversal, a rejected settlement, an adjustment), so the history stays auditable.
 */
export async function loader({ request }) {
  const sp = searchOf(request);
  const [d, overview] = await Promise.all([
    loadData("/api/admin/finance/ledger", { request, query: { ...financeQuery(sp, ["type"]), page: Number(sp.page) || 1 } }),
    loadData("/api/admin/finance", { request }),
  ]);
  return { d, sp, options: overview.options };
}

const NEGATIVE = new Set(["REFUND_COMPLETED", "COMMISSION_REVERSED", "PAYMENT_FAILED", "REFUND_FAILED", "SETTLEMENT_REJECTED"]);

export default function AdminLedgerPage() {
  const { d, sp, options } = useLoaderData();
  const params = financeQuery(sp, ["type"]);
  return (
    <>
      <PageMeta title="Financial ledger" />
      <PageHeader
        eyebrow="Finance"
        title="Financial ledger"
        breadcrumbs={[{ href: "/admin/finance", label: "Finance" }]}
        description="Every payment, refund, commission and settlement event, newest first. The ledger is append-only: corrections are recorded as new entries."
      />
      <FinanceFilters
        basePath="/admin/ledger"
        values={sp}
        options={options}
        extra={
          <label className="text-xs font-medium text-ink-muted">
            Entry type
            <Select name="type" defaultValue={sp.type ?? ""} className="mt-1">
              <option value="">All</option>
              {Object.entries(LEDGER_ENTRY).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </label>
        }
      />
      {d.items.length === 0 ? (
        <EmptyState icon={BookOpen} title="No ledger entries match" description="Entries are added when payments, refunds and settlements happen." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">When (UTC)</th>
                  <th scope="col">Entry</th>
                  <th scope="col">Order / factory</th>
                  <th scope="col" className="text-right">
                    Amount
                  </th>
                  <th scope="col">By</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((e) => (
                  <tr key={e.id}>
                    <td className="tabular whitespace-nowrap text-[13px] text-ink-muted">{formatDateTime(e.createdAt)}</td>
                    <td>
                      <p className="text-sm font-medium text-ink">{LEDGER_ENTRY[e.entryType] ?? e.entryType}</p>
                      {e.reason && <p className="mt-0.5 max-w-72 break-words text-xs text-ink-muted">{e.reason}</p>}
                      {e.provider && <p className="mt-0.5 font-mono text-2xs text-ink-subtle">{e.provider}</p>}
                    </td>
                    <td className="text-[13px]">
                      {e.order ? (
                        <Link to={`/orders/${e.order.id}?tab=payments`} className="tabular text-accent-strong underline-offset-4 hover:underline">
                          {e.order.reference}
                        </Link>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                      {e.manufacturer?.businessName && <p className="text-xs text-ink-muted">{e.manufacturer.businessName}</p>}
                    </td>
                    <td className={`tabular whitespace-nowrap text-right text-sm font-medium ${NEGATIVE.has(e.entryType) ? "text-danger-strong" : "text-ink"}`}>
                      {NEGATIVE.has(e.entryType) ? "−" : ""}
                      {formatMoney(e.amount, e.currency)}
                    </td>
                    <td className="text-[13px] text-ink-muted">{e.actor?.name ?? (e.provider ? "Provider webhook" : "System")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={d.page} pages={d.pages} total={d.total} basePath="/admin/ledger" params={params} />
        </>
      )}
    </>
  );
}
