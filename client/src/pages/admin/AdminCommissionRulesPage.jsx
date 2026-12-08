import { useLoaderData } from "react-router";
import { History } from "lucide-react";
import { EmptyState, PageHeader, Panel } from "@/components/app/primitives";
import { CommissionSettingsForm, TierEditor } from "@/components/admin/finance-forms";
import { Alert } from "@/components/ui/alert";
import { PageMeta } from "@/components/meta";
import { loadData } from "@/lib/data";
import { formatDateTime, formatMoney } from "@fashinza/shared/format.js";
import { CURRENCIES } from "@fashinza/shared/constants.js";

/**
 * /admin/commission-rules — the commission tiers per currency and how commission is charged. Saving replaces the
 * tiers from now on; orders already confirmed keep the rate they were confirmed with.
 */
export async function loader({ request }) {
  return { d: await loadData("/api/admin/finance/rules", { request }) };
}

const range = (r) => (r.maxAmount == null ? `${formatMoney(r.minAmount, r.currency)} and above` : `${formatMoney(r.minAmount, r.currency)} – under ${formatMoney(r.maxAmount, r.currency)}`);

export default function AdminCommissionRulesPage() {
  const { d } = useLoaderData();
  const configured = Object.keys(d.currencies);
  const unconfigured = CURRENCIES.filter((c) => !configured.includes(c));
  return (
    <>
      <PageMeta title="Commission tiers" />
      <PageHeader
        eyebrow="Finance"
        title="Commission tiers"
        breadcrumbs={[{ href: "/admin/finance", label: "Finance" }]}
        description="The percentage Fashinza charges factories, by order value. Each order keeps the rate in effect when it was confirmed."
      />
      <Alert tone="info" className="mb-6">
        Tiers apply per currency, with no conversion. An order in a currency without tiers is marked “No rule” and listed for review until tiers are added.
      </Alert>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {configured.map((cur) => (
            <Panel key={cur} id={`tiers-${cur}`} title={`${cur} tiers`} description={d.currencies[cur].map((r) => `${range(r)}: ${Number(r.ratePercent)}%`).join(" · ")}>
              <TierEditor
                key={d.currencies[cur].map((r) => r.id).join()}
                currency={cur}
                tiers={d.currencies[cur].map((r) => ({ name: r.name, minAmount: r.minAmount, maxAmount: r.maxAmount, ratePercent: r.ratePercent }))}
              />
            </Panel>
          ))}
          {unconfigured.length > 0 && (
            <Panel id="add-tiers" title="Add tiers for another currency" description={`No tiers yet for ${unconfigured.join(", ")}.`}>
              <TierEditor key={unconfigured.join()} currency={unconfigured[0]} tiers={[]} currencies={unconfigured} allowCurrency />
            </Panel>
          )}
        </div>
        <div className="min-w-0 space-y-6">
          <Panel title="How commission is charged" description="Applies to orders confirmed after saving.">
            <CommissionSettingsForm settings={d.settings} />
          </Panel>
          <Panel title="Earlier tiers" description="Ended tiers are kept so past orders can be explained." bodyClassName="p-0 sm:p-0">
            {d.history.length === 0 ? (
              <EmptyState variant="plain" icon={History} title="No earlier tiers" description="When tiers are replaced, the old ones are listed here." />
            ) : (
              <ul className="divide-y divide-line-subtle">
                {d.history.map((r) => (
                  <li key={r.id} className="px-4 py-3 text-sm sm:px-5">
                    <p className="text-ink">
                      {range(r)}: <span className="font-medium">{Number(r.ratePercent)}%</span>
                    </p>
                    <p className="mt-0.5 text-xs text-ink-muted">Ended {formatDateTime(r.effectiveTo)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
