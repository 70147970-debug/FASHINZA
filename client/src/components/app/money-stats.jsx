/**
 * Compact grid of money figures. Unlike MetricStrip's large numerals, long amounts (PKR 12,345,678.90) stay on one
 * line in narrow columns; cells wrap onto new rows as the space shrinks.
 */
const TONE = { success: "text-success-strong", warning: "text-warning-strong", danger: "text-danger-strong", accent: "text-accent-strong" };

const isZero = (value) => /^\D*0(\.00)?$/.test(String(value).replace(/[,\s]/g, ""));

export function MoneyStat({ label, value, hint, tone }) {
  const quiet = isZero(value);
  return (
    <div className="min-w-0 border-l border-t border-line px-4 py-3.5">
      <dt className="text-xs font-medium text-ink-muted">{label}</dt>
      <dd className={`tabular mt-1 whitespace-nowrap text-lg font-semibold leading-7 ${quiet ? "text-ink-muted" : (TONE[tone] ?? "text-ink")}`}>{value}</dd>
      {hint && <dd className="mt-0.5 text-xs leading-4 text-ink-muted">{hint}</dd>}
    </div>
  );
}

export function MoneyStats({ label, children, className = "" }) {
  return (
    <section aria-label={label} className={`overflow-hidden rounded-lg border border-line bg-surface shadow-card ${className}`}>
      <dl className="-ml-px -mt-px grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))]">{children}</dl>
    </section>
  );
}
