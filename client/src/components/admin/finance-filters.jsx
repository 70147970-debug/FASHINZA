import { Form, Link } from "react-router";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";

/**
 * GET filter form for the finance pages: date range plus currency, provider, factory and brand. Filters live in the
 * URL, so a view can be shared or bookmarked and works without JavaScript.
 */
export function FinanceFilters({ basePath, values = {}, options = {}, extra = null, hidden = {} }) {
  const active = ["from", "to", "currency", "provider", "manufacturerId", "brandId", "type"].some((k) => values[k]);
  const selects = [
    options.currencies && { name: "currency", label: "Currency", items: options.currencies.map((c) => ({ value: c, label: c })) },
    options.providers && { name: "provider", label: "Provider", items: options.providers.map((p) => ({ value: p, label: p })) },
    options.manufacturers && { name: "manufacturerId", label: "Factory", items: options.manufacturers.map((m) => ({ value: m.id, label: m.name })) },
    options.brands && { name: "brandId", label: "Brand", items: options.brands.map((b) => ({ value: b.id, label: b.name })) },
  ].filter(Boolean);
  return (
    <Form action={basePath} className="mb-6 rounded-lg border border-line bg-surface p-4 shadow-card">
      {Object.entries(hidden).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
        <label className="text-xs font-medium text-ink-muted">
          From
          <Input type="date" name="from" defaultValue={values.from ?? ""} className="mt-1" />
        </label>
        <label className="text-xs font-medium text-ink-muted">
          To
          <Input type="date" name="to" defaultValue={values.to ?? ""} className="mt-1" />
        </label>
        {selects.map((s) => (
          <label key={s.name} className="text-xs font-medium text-ink-muted">
            {s.label}
            <Select name={s.name} defaultValue={values[s.name] ?? ""} className="mt-1">
              <option value="">All</option>
              {s.items.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
        ))}
        {extra}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="submit" variant="outline" size="sm">
          Apply filters
        </Button>
        {active && (
          <Button asChild variant="ghost" size="sm" className="text-ink-muted hover:text-ink">
            <Link to={basePath}>
              <X aria-hidden /> Clear
            </Link>
          </Button>
        )}
      </div>
    </Form>
  );
}

/** Builds the query object from URL search params, keeping only the finance filters. */
export function financeQuery(sp, more = []) {
  const keys = ["from", "to", "currency", "provider", "manufacturerId", "brandId", ...more];
  return Object.fromEntries(keys.filter((k) => sp[k]).map((k) => [k, sp[k]]));
}
