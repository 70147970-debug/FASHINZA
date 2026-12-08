import { Link, useLoaderData } from "react-router";
import { AlertTriangle, BookOpen, Clock, Landmark, Percent, ReceiptText, Sparkles, Webhook } from "lucide-react";
import { EmptyState, PageHeader, Panel, SandboxBadge } from "@/components/app/primitives";
import { FinanceFilters, financeQuery } from "@/components/admin/finance-filters";
import { MoneyStat, MoneyStats } from "@/components/app/money-stats";
import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/meta";
import { loadData, searchOf } from "@/lib/data";
import { formatMoney } from "@fashinza/shared/format.js";

/**
 * /admin/finance — money across the platform, per currency (amounts in different currencies are never added
 * together). Every figure comes from provider-confirmed transactions or approved settlements.
 */
export async function loader({ request }) {
  const sp = searchOf(request);
  return { d: await loadData("/api/admin/finance", { request, query: financeQuery(sp) }), sp };
}

function Queue({ icon: Icon, label, count, href, tone = "warning" }) {
  const quiet = !count;
  return (
    <li>
      <Link
        to={href}
        className="flex min-h-12 items-center justify-between gap-3 rounded-md px-3 py-2 text-sm text-ink hover:bg-surface-hover"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <Icon className={quiet ? "size-4 text-ink-subtle" : tone === "danger" ? "size-4 text-danger-strong" : "size-4 text-warning-strong"} aria-hidden />
          {label}
        </span>
        <span className={quiet ? "tabular text-ink-muted" : "tabular font-semibold text-ink"}>{count}</span>
      </Link>
    </li>
  );
}

function CurrencyBlock({ c }) {
  const m = (v) => formatMoney(v, c.currency);
  return (
    <section aria-labelledby={`cur-${c.currency}`} className="space-y-3">
      <h2 id={`cur-${c.currency}`} className="font-display text-lg font-semibold text-ink">
        {c.currency}
      </h2>
      <MoneyStats label={`${c.currency} payments`}>
        <MoneyStat label="Order value (GMV)" value={m(c.gmv)} hint={`${c.orders} order${c.orders === 1 ? "" : "s"}`} />
        <MoneyStat label="Payments received" value={m(c.paymentsSucceeded)} tone="success" hint={`${c.paymentsSucceededCount} confirmed`} />
        <MoneyStat label="Payments pending" value={m(c.paymentsPending)} tone="warning" hint={`${c.paymentsPendingCount} open`} />
        <MoneyStat label="Payments failed" value={m(c.paymentsFailed)} tone="danger" hint={`${c.paymentsFailedCount} failed`} />
        <MoneyStat label="Refunded" value={m(c.refunded)} hint={Number(c.refundsPending) ? `${m(c.refundsPending)} waiting for the provider` : "Confirmed by the provider"} />
        <MoneyStat label="Net received" value={m(c.netCollected)} hint="Received minus refunds" />
        <MoneyStat label="Featured listing revenue" value={m(c.featuredRevenue)} tone="success" hint={`${c.featuredCount} purchase${c.featuredCount === 1 ? "" : "s"}`} />
        <MoneyStat label="Commission reversed" value={m(c.commissionReversed)} hint="After refunds" />
      </MoneyStats>
      <MoneyStats label={`${c.currency} commission`}>
        <MoneyStat label="Potential commission" value={m(c.commissionPotential)} hint="On confirmed orders" />
        <MoneyStat label="Earned (recognized)" value={m(c.commissionRecognized)} tone="accent" hint="From confirmed payments" />
        <MoneyStat label="Collected" value={m(c.commissionCollected)} tone="success" hint="Approved settlements" />
        <MoneyStat
          label="Outstanding"
          value={m(c.commissionOutstanding)}
          tone="warning"
          hint={Number(c.settlementsPending) ? `${m(c.settlementsPending)} awaiting approval` : "Earned, not yet collected"}
        />
      </MoneyStats>
    </section>
  );
}

export default function AdminFinancePage() {
  const { d } = useLoaderData();
  const q = d.queues;
  return (
    <>
      <PageMeta title="Finance" />
      <PageHeader
        eyebrow="Administration"
        title="Finance"
        meta={<SandboxBadge />}
        description="Payments, refunds, commission and featured listing revenue, shown separately for each currency. Fashinza does not hold funds: this is a milestone payment schedule, not escrow."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/admin/ledger">
                <BookOpen /> Ledger
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/admin/commissions">
                <Percent /> Commissions
              </Link>
            </Button>
          </div>
        }
      />
      <FinanceFilters basePath="/admin/finance" values={d.filters} options={d.options} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-8">
          {d.currencies.length === 0 ? (
            <EmptyState icon={Landmark} title="No money movements match" description="Totals appear once brands confirm orders and pay milestones." />
          ) : (
            d.currencies.map((c) => <CurrencyBlock key={c.currency} c={c} />)
          )}
        </div>
        <div className="min-w-0 space-y-4">
          <Panel title="Needs attention" description="Counts across all dates.">
            <ul className="-mx-3 -my-1 space-y-0.5">
              <Queue icon={Webhook} label="Webhook errors" count={q.webhookErrors} href="/admin/payments?events=errors" tone="danger" />
              <Queue icon={Clock} label="Stale checkouts" count={q.staleCheckouts} href="/admin/payments#reconcile" />
              <Queue icon={AlertTriangle} label="Payments to review" count={q.needsReview} href="/admin/payments#review" tone="danger" />
              <Queue icon={ReceiptText} label="Failed refunds" count={q.failedRefunds} href="/admin/payments#review" tone="danger" />
              <Queue icon={Landmark} label="Settlements to approve" count={q.pendingSettlements} href="/admin/commissions#settlements" />
              <Queue icon={Percent} label="Orders without a commission rule" count={q.noRule} href="/admin/commissions?status=NO_RULE" />
            </ul>
          </Panel>
          <Panel title="Tools">
            <ul className="space-y-2 text-sm">
              <li>
                <Link className="text-accent-strong underline-offset-4 hover:underline" to="/admin/commission-rules">
                  Commission tiers and settings
                </Link>
              </li>
              <li>
                <Link className="text-accent-strong underline-offset-4 hover:underline" to="/admin/featured">
                  <Sparkles className="mr-1 inline size-3.5" aria-hidden />
                  Featured listings ({d.activeFeatured} active)
                </Link>
              </li>
              <li>
                <Link className="text-accent-strong underline-offset-4 hover:underline" to="/admin/payments">
                  Refunds and reconciliation
                </Link>
              </li>
              <li>
                <Link className="text-accent-strong underline-offset-4 hover:underline" to="/admin/audit">
                  Audit history
                </Link>
              </li>
            </ul>
          </Panel>
        </div>
      </div>
    </>
  );
}
