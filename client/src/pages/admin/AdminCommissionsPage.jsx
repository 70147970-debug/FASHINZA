import { Link, useLoaderData } from "react-router";
import { Landmark, Percent } from "lucide-react";
import { EmptyState, PageHeader, Pagination, Panel, StatusBadge } from "@/components/app/primitives";
import { MoneyStat, MoneyStats } from "@/components/app/money-stats";
import { FilterBar } from "@/components/app/filter-bar";
import { StatusTabs } from "@/components/orders/order-parts";
import { RecordSettlementButton, SettlementDecisionButtons } from "@/components/admin/finance-forms";
import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/meta";
import { loadData, searchOf } from "@/lib/data";
import { COMMISSION_STATUS, SETTLEMENT_METHOD, SETTLEMENT_STATUS } from "@fashinza/shared/labels.js";
import { formatDate, formatMoney } from "@fashinza/shared/format.js";

/**
 * /admin/commissions — Fashinza's commission on every confirmed order (rate snapshot, estimated, earned, collected,
 * outstanding), the settlements waiting for approval, and manual settlement recording.
 */
export async function loader({ request }) {
  const sp = searchOf(request);
  const status = sp.status && sp.status in COMMISSION_STATUS ? sp.status : undefined;
  const d = await loadData("/api/admin/finance/commissions", {
    request,
    query: { status, q: sp.q, currency: sp.currency, manufacturerId: sp.manufacturerId, page: Number(sp.page) || 1 },
  });
  return { d, sp, status };
}

const VIEWS = Object.entries(COMMISSION_STATUS).map(([value, s]) => ({ value, label: s.label }));

export default function AdminCommissionsPage() {
  const { d, sp, status } = useLoaderData();
  const params = { status, q: sp.q, currency: sp.currency, manufacturerId: sp.manufacturerId };
  return (
    <>
      <PageMeta title="Commissions" />
      <PageHeader
        eyebrow="Finance"
        title="Commissions"
        breadcrumbs={[{ href: "/admin/finance", label: "Finance" }]}
        description="Fashinza's commission on each confirmed order. The rate is fixed when the order is confirmed; commission is earned as the brand's payments are confirmed and collected when a settlement is approved."
        actions={
          <Button asChild variant="outline">
            <Link to="/admin/commission-rules">
              <Percent /> Tiers and settings
            </Link>
          </Button>
        }
      />

      {d.totals.map((t) => (
        <MoneyStats key={t.currency} label={`${t.currency} commission totals`} className="mb-6">
          <MoneyStat label={`${t.currency} orders with a rate`} value={String(t.orders)} />
          <MoneyStat label="Estimated" value={formatMoney(t.estimated, t.currency)} />
          <MoneyStat label="Earned" value={formatMoney(t.recognized, t.currency)} tone="accent" />
          <MoneyStat label="Collected" value={formatMoney(t.collected, t.currency)} tone="success" />
          <MoneyStat label="Outstanding" value={formatMoney(t.outstanding, t.currency)} tone="warning" />
        </MoneyStats>
      ))}

      <Panel
        id="settlements"
        title={`Settlements awaiting approval (${d.pendingSettlements.length})`}
        description="Payments recorded by an administrator. They count as collected only after approval."
        className="mb-6"
        bodyClassName="p-0 sm:p-0"
      >
        {d.pendingSettlements.length === 0 ? (
          <EmptyState variant="plain" icon={Landmark} title="Nothing to approve" description="Recorded settlements appear here until someone approves or rejects them." />
        ) : (
          <ul className="divide-y divide-line-subtle">
            {d.pendingSettlements.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 sm:px-5">
                <div className="min-w-0 text-sm">
                  <p className="font-medium text-ink">
                    {formatMoney(s.amount, s.currency)} · {SETTLEMENT_METHOD[s.method] ?? s.method} · <span className="tabular">{s.reference}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    {s.commission?.manufacturer.businessName ?? "Factory"} · order <span className="tabular">{s.commission?.order?.reference}</span> · paid{" "}
                    {formatDate(s.settledOn)} · recorded by {s.recordedBy.name ?? "an administrator"}
                  </p>
                  {s.notes && <p className="mt-1 text-xs text-ink-muted">{s.notes}</p>}
                  {s.evidence && <p className="mt-0.5 text-xs text-ink-muted">Evidence: {s.evidence}</p>}
                </div>
                <SettlementDecisionButtons settlementId={s.id} amountLabel={formatMoney(s.amount, s.currency)} />
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <StatusTabs basePath="/admin/commissions" label="Commission status" value={status} options={VIEWS} params={params} />
      <FilterBar
        basePath="/admin/commissions"
        q={sp.q}
        searchLabel="Search by order reference"
        hidden={{ status }}
        selects={[
          { name: "manufacturerId", label: "Factory", value: sp.manufacturerId, options: d.manufacturers.map((m) => ({ value: m.id, label: m.name })) },
          { name: "currency", label: "Currency", value: sp.currency, options: ["PKR", "USD", "EUR", "GBP"].map((c) => ({ value: c, label: c })) },
        ]}
      />

      {d.items.length === 0 ? (
        <EmptyState icon={Percent} title="No commissions match" description="A commission statement is created when a brand accepts a quotation." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Order</th>
                  <th scope="col">Rate</th>
                  <th scope="col" className="text-right">
                    Estimated
                  </th>
                  <th scope="col" className="text-right">
                    Earned
                  </th>
                  <th scope="col" className="text-right">
                    Collected
                  </th>
                  <th scope="col" className="text-right">
                    Outstanding
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((c) => {
                  const m = (v) => formatMoney(v, c.currency);
                  const pending = c.settlements.filter((s) => s.status === "PENDING_APPROVAL").reduce((sum, s) => sum + Number(s.amount), 0);
                  const recordable = Math.max(Number(c.outstandingAmount) - pending, 0);
                  return (
                    <tr key={c.id}>
                      <td>
                        {c.order ? (
                          <Link to={`/orders/${c.order.id}?tab=payments`} className="text-sm font-medium text-ink underline-offset-4 hover:underline">
                            {c.order.project?.name ?? c.order.reference}
                          </Link>
                        ) : (
                          "—"
                        )}
                        <p className="mt-0.5 text-xs text-ink-muted">
                          <span className="tabular">{c.order?.reference}</span> · {c.manufacturer.businessName ?? "Factory"} · base {m(c.baseAmount)}
                        </p>
                        {c.note && <p className="mt-0.5 max-w-80 text-xs text-warning-strong">{c.note}</p>}
                      </td>
                      <td className="tabular text-sm">{c.ratePercent == null ? "—" : `${Number(c.ratePercent)}%`}</td>
                      <td className="tabular text-right text-sm">{m(c.estimatedAmount)}</td>
                      <td className="tabular text-right text-sm">{m(c.recognizedAmount)}</td>
                      <td className="tabular text-right text-sm">{m(c.collectedAmount)}</td>
                      <td className="tabular text-right text-sm font-medium">{m(c.outstandingAmount)}</td>
                      <td>
                        <StatusBadge map={COMMISSION_STATUS} value={c.status} />
                        {c.settlements.length > 0 && (
                          <ul className="mt-1 space-y-0.5">
                            {c.settlements.slice(0, 3).map((s) => (
                              <li key={s.id} className="text-2xs text-ink-muted">
                                {m(s.amount)} · {SETTLEMENT_STATUS[s.status]?.label ?? s.status}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td>{recordable > 0 && <RecordSettlementButton commissionId={c.id} currency={c.currency} maxLabel={m(recordable)} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={d.page} pages={d.pages} total={d.total} basePath="/admin/commissions" params={params} />
        </>
      )}
    </>
  );
}
