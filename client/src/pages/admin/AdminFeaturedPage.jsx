import { useLoaderData } from "react-router";
import { Sparkles } from "lucide-react";
import { EmptyState, PageHeader, Pagination, Panel, SandboxBadge, StatusBadge } from "@/components/app/primitives";
import { StatusTabs } from "@/components/orders/order-parts";
import { CancelFeaturedButton, FeaturedSettingsForm } from "@/components/admin/finance-forms";
import { PageMeta } from "@/components/meta";
import { loadData, searchOf } from "@/lib/data";
import { FEATURED_STATUS } from "@fashinza/shared/labels.js";
import { formatDate, formatMoney } from "@fashinza/shared/format.js";

/**
 * /admin/featured — the price of a featured (sponsored) listing and every purchase. A listing is activated only by a
 * verified provider payment and is always labelled “Featured (sponsored)”; it never affects match scores.
 */
export async function loader({ request }) {
  const sp = searchOf(request);
  const state = sp.state && sp.state in FEATURED_STATUS ? sp.state : undefined;
  return { d: await loadData("/api/admin/finance/featured", { request, query: { state, page: Number(sp.page) || 1 } }), state };
}

const VIEWS = Object.entries(FEATURED_STATUS).map(([value, s]) => ({ value, label: s.label }));

export default function AdminFeaturedPage() {
  const { d, state } = useLoaderData();
  return (
    <>
      <PageMeta title="Featured listings" />
      <PageHeader
        eyebrow="Finance"
        title="Featured listings"
        meta={<SandboxBadge />}
        breadcrumbs={[{ href: "/admin/finance", label: "Finance" }]}
        description="Factories can pay to appear in a clearly labelled “Featured (sponsored)” section. It says nothing about verification or quality and does not change matching."
      />
      <Panel title="Price" description={`Currently ${formatMoney(d.settings.priceAmount, d.settings.currency)} for ${d.settings.durationDays} days. A new price applies to new purchases only.`} className="mb-6">
        <FeaturedSettingsForm settings={d.settings} />
      </Panel>
      <StatusTabs basePath="/admin/featured" label="Listing status" param="state" value={state} options={VIEWS} />
      {d.items.length === 0 ? (
        <EmptyState icon={Sparkles} title="No featured listings" description="Purchases appear here once a factory starts a featured listing checkout." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-card">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Factory</th>
                  <th scope="col">Price</th>
                  <th scope="col">Runs</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <p className="text-sm font-medium text-ink">{l.manufacturer.businessName ?? "Factory"}</p>
                      <p className="text-xs text-ink-muted">Bought {formatDate(l.createdAt)}</p>
                    </td>
                    <td className="tabular text-sm">
                      {formatMoney(l.priceAmount, l.currency)} · {l.durationDays} days
                    </td>
                    <td className="tabular text-[13px] text-ink-muted">{l.startsAt ? `${formatDate(l.startsAt)} – ${formatDate(l.endsAt)}` : "—"}</td>
                    <td>
                      <StatusBadge map={FEATURED_STATUS} value={l.state} />
                    </td>
                    <td>{(l.state === "ACTIVE" || l.state === "PENDING_PAYMENT") && <CancelFeaturedButton listingId={l.id} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={d.page} pages={d.pages} total={d.total} basePath="/admin/featured" params={{ state }} />
        </>
      )}
    </>
  );
}
