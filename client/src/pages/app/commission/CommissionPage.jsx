import { Link, useLoaderData } from "react-router";
import { Percent, Printer, Sparkles } from "lucide-react";
import { EmptyState, PageHeader, Pagination, Panel, SandboxBadge, StatusBadge } from "@/components/app/primitives";
import { MoneyStat, MoneyStats } from "@/components/app/money-stats";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageMeta } from "@/components/meta";
import { loadData, searchOf } from "@/lib/data";
import { COMMISSION_STATUS, FEATURED_STATUS, SETTLEMENT_METHOD, SETTLEMENT_STATUS } from "@fashinza/shared/labels.js";
import { COMMISSION_BASIS, RECOGNITION_POLICY } from "@fashinza/shared/commission.js";
import { formatDate, formatMoney } from "@fashinza/shared/format.js";

/**
 * /commission — a factory's own commission statement (rate applied to each order, estimated, earned, collected,
 * outstanding, settlements) and its featured listing. Only this factory's figures are ever returned by the API.
 */
export async function loader({ request }) {
  const sp = searchOf(request);
  return { d: await loadData("/api/commission", { request, query: { page: Number(sp.page) || 1 } }), returned: sp.payment === "returned" };
}

function FeaturedCard({ f, returned }) {
  const latest = f.items[0];
  const price = formatMoney(f.settings.priceAmount, f.settings.currency);
  const pending = latest?.state === "PENDING_PAYMENT";
  return (
    <Panel
      id="featured"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles className="size-4 text-accent-strong" aria-hidden /> Featured listing
        </span>
      }
      description={`Appear in the “Featured (sponsored)” section brands see on their dashboard, with a sponsored badge on your matches. ${price} for ${f.settings.durationDays} days. It does not change your match score.`}
      actions={f.isSandbox ? <SandboxBadge /> : undefined}
    >
      {returned && pending && (
        <Alert tone="info" className="mb-4">
          We are waiting for the payment provider to confirm your payment. Your listing starts as soon as it does.
        </Alert>
      )}
      {f.activeUntil ? (
        <p className="mb-4 text-sm text-ink">
          <Badge tone="success" dot>
            Featured
          </Badge>{" "}
          until <span className="font-medium">{formatDate(f.activeUntil)}</span>.
        </p>
      ) : (
        <p className="mb-4 text-sm text-ink-muted">Your factory is not featured right now.</p>
      )}
      <ActionForm action="/api/commission/featured/checkout">
        <SubmitButton variant="accent" pendingText="Opening checkout…">
          {pending ? "Continue payment" : f.activeUntil ? `Extend by ${f.settings.durationDays} days · ${price}` : `Get featured · ${price}`}
        </SubmitButton>
      </ActionForm>
      {f.items.length > 0 && (
        <ul className="mt-5 divide-y divide-line-subtle border-t border-line-subtle">
          {f.items.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <span className="tabular text-ink-muted">
                {formatMoney(l.priceAmount, l.currency)} · {l.startsAt ? `${formatDate(l.startsAt)} – ${formatDate(l.endsAt)}` : `started ${formatDate(l.createdAt)}`}
              </span>
              <StatusBadge map={FEATURED_STATUS} value={l.state} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function CommissionPage() {
  const { d, returned } = useLoaderData();
  return (
    <>
      <PageMeta title="Commission" />
      <PageHeader
        eyebrow="Account"
        title="Commission and featured listing"
        description={`Fashinza charges a commission on orders won through the platform, at the rate in effect when each order was confirmed. Charged on: ${(COMMISSION_BASIS[d.settings.basis]?.label ?? "order total").toLowerCase()}. Earned: ${(RECOGNITION_POLICY[d.settings.recognition]?.label ?? "").toLowerCase()}.`}
        actions={
          <Button variant="outline" onClick={() => window.print()} className="print:hidden">
            <Printer /> Print statement
          </Button>
        }
      />
      <Alert tone="info" className="mb-6">
        “Earned” grows as the brand's payments are confirmed by the payment provider and shrinks if a payment is refunded. Pay the outstanding amount to Fashinza
        by bank transfer and quote the order reference; it shows as collected once Fashinza confirms it. This statement is not a tax invoice.
      </Alert>

      {d.totals.map((t) => (
        <MoneyStats key={t.currency} label={`${t.currency} commission`} className="mb-6">
          <MoneyStat label={`Estimated (${t.orders} order${t.orders === 1 ? "" : "s"})`} value={formatMoney(t.estimated, t.currency)} />
          <MoneyStat label="Earned so far" value={formatMoney(t.recognized, t.currency)} tone="accent" />
          <MoneyStat label="Paid to Fashinza" value={formatMoney(t.collected, t.currency)} tone="success" />
          <MoneyStat label="Outstanding" value={formatMoney(t.outstanding, t.currency)} tone="warning" />
        </MoneyStats>
      ))}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          {d.items.length === 0 ? (
            <EmptyState icon={Percent} title="No commission yet" description="A statement line is added when a brand accepts one of your quotations." />
          ) : (
            <>
              <ul className="space-y-3">
                {d.items.map((c) => {
                  const m = (v) => formatMoney(v, c.currency);
                  return (
                    <li key={c.id} className="rounded-lg border border-line bg-surface p-4 shadow-card sm:p-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          {c.order ? (
                            <Link to={`/orders/${c.order.id}?tab=payments`} className="text-sm font-medium text-ink underline-offset-4 hover:underline">
                              {c.order.project?.name ?? c.order.reference}
                            </Link>
                          ) : null}
                          <p className="mt-0.5 text-xs text-ink-muted">
                            <span className="tabular">{c.order?.reference}</span> · order value {m(c.payableAmount)} · confirmed {formatDate(c.createdAt)}
                          </p>
                        </div>
                        <StatusBadge map={COMMISSION_STATUS} value={c.status} />
                      </div>
                      {c.ratePercent == null ? (
                        <p className="mt-3 text-sm text-ink-muted">Fashinza is setting the commission rate for {c.currency} orders. Nothing is due yet.</p>
                      ) : (
                        <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
                          <div>
                            <dt className="text-xs text-ink-muted">Rate</dt>
                            <dd className="tabular font-medium text-ink">
                              {Number(c.ratePercent)}% of {m(c.baseAmount)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs text-ink-muted">Estimated</dt>
                            <dd className="tabular text-ink">{m(c.estimatedAmount)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-ink-muted">Earned</dt>
                            <dd className="tabular text-ink">{m(c.recognizedAmount)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-ink-muted">Paid</dt>
                            <dd className="tabular text-ink">{m(c.collectedAmount)}</dd>
                          </div>
                          <div>
                            <dt className="text-xs text-ink-muted">Outstanding</dt>
                            <dd className="tabular font-medium text-ink">{m(c.outstandingAmount)}</dd>
                          </div>
                        </dl>
                      )}
                      {Number(c.reversedAmount) > 0 && <p className="mt-2 text-xs text-ink-muted">Reduced by {m(c.reversedAmount)} after refunds.</p>}
                      {c.settlements.length > 0 && (
                        <ul className="mt-3 space-y-1 border-t border-line-subtle pt-3 text-xs text-ink-muted">
                          {c.settlements.map((s) => (
                            <li key={s.id} className="flex flex-wrap items-center gap-2">
                              <span className="tabular">
                                {m(s.amount)} · {SETTLEMENT_METHOD[s.method] ?? s.method} · ref {s.reference} · {formatDate(s.settledOn)}
                              </span>
                              <StatusBadge map={SETTLEMENT_STATUS} value={s.status} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
              <Pagination page={d.page} pages={d.pages} total={d.total} basePath="/commission" />
            </>
          )}
        </div>
        <div className="min-w-0 print:hidden">
          <FeaturedCard f={d.featured} returned={returned} />
        </div>
      </div>
    </>
  );
}
