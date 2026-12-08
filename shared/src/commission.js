import { Decimal } from "decimal.js";

/**
 * Commission maths for Fashinza's manufacturer-side order commission. Pure functions with decimal.js only
 * (never JS floats), rounded half-up to 2 decimal places like every money column.
 *
 * Rules (docs/payments.md §2):
 *  - Tiers are picked by the commissionable base of the whole order (not by units): min inclusive, max exclusive,
 *    an empty max is open-ended. Tiers are per currency; there is no currency conversion, so an order in a
 *    currency without rules gets no commission until an administrator adds rules for it.
 *  - The rate, tier and basis are copied onto the order when it is confirmed, so later rule changes never alter
 *    existing orders.
 *  - Commission is "earned" (recognized) only against payments the provider has confirmed: by default in
 *    proportion to the net amount received (PROPORTIONAL), or only once the order is paid in full
 *    (ON_FULL_PAYMENT). Refunds lower the net amount and reverse the matching part.
 */

/** What part of the accepted order total commission is charged on. */
export const COMMISSION_BASES = /** @type {const} */ (["ORDER_TOTAL", "EXCLUDING_TAX", "EXCLUDING_TAX_AND_LOGISTICS"]);

export const COMMISSION_BASIS = {
  ORDER_TOTAL: {
    label: "Whole order total",
    description: "The accepted quotation total, including sampling, logistics and tax.",
  },
  EXCLUDING_TAX: {
    label: "Order total without tax",
    description: "The accepted quotation total minus tax. Sampling and logistics are included.",
  },
  EXCLUDING_TAX_AND_LOGISTICS: {
    label: "Goods and sampling only",
    description: "The accepted quotation total minus tax and the logistics estimate.",
  },
};

/** When commission counts as earned. */
export const RECOGNITION_POLICIES = /** @type {const} */ (["PROPORTIONAL", "ON_FULL_PAYMENT"]);

export const RECOGNITION_POLICY = {
  PROPORTIONAL: {
    label: "In proportion to payments received",
    description: "Each confirmed payment earns the same share of the commission as its share of the order total.",
  },
  ON_FULL_PAYMENT: {
    label: "When the order is paid in full",
    description: "Nothing is earned until every payment on the order has been confirmed.",
  },
};

/** Launch defaults (PKR). Administrators change them for future orders. */
export const DEFAULT_COMMISSION_CURRENCY = "PKR";
export const DEFAULT_COMMISSION_TIERS = Object.freeze([
  { name: "Below PKR 200,000", minAmount: "0", maxAmount: "200000", ratePercent: "5" },
  { name: "PKR 200,000 to below PKR 1,000,000", minAmount: "200000", maxAmount: "1000000", ratePercent: "4" },
  { name: "PKR 1,000,000 and above", minAmount: "1000000", maxAmount: null, ratePercent: "3" },
]);
export const DEFAULT_COMMISSION_SETTINGS = Object.freeze({ basis: "ORDER_TOTAL", recognition: "PROPORTIONAL" });

/** Featured listing defaults: PKR 2,000 for 30 days. */
export const DEFAULT_FEATURED_SETTINGS = Object.freeze({ priceAmount: "2000.00", currency: "PKR", durationDays: 30 });

/** @param {Decimal.Value | null | undefined} v */
const d = (v) => new Decimal(v ?? 0);
/** @param {Decimal} v */
const round2 = (v) => v.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

/**
 * The commissionable base from an order's agreed terms.
 * @param {{ totalAmount: Decimal.Value, taxAmount?: Decimal.Value | null, logisticsCost?: Decimal.Value | null }} terms
 * @param {typeof COMMISSION_BASES[number]} basis
 * @returns {string}
 */
export function commissionableBase(terms, basis) {
  if (!COMMISSION_BASES.includes(basis)) throw new Error(`Unknown commission basis "${basis}".`);
  let base = d(terms.totalAmount);
  if (basis !== "ORDER_TOTAL") base = base.minus(d(terms.taxAmount));
  if (basis === "EXCLUDING_TAX_AND_LOGISTICS") base = base.minus(d(terms.logisticsCost));
  return round2(Decimal.max(base, 0)).toFixed(2);
}

/**
 * @typedef {{ id?: string, name?: string, currency: string, minAmount: Decimal.Value, maxAmount: Decimal.Value | null,
 *   ratePercent: Decimal.Value, active?: boolean, effectiveFrom?: Date | string | null, effectiveTo?: Date | string | null }} CommissionRuleLike
 */

/** @param {CommissionRuleLike} rule @param {Date} at */
export function ruleInEffect(rule, at = new Date()) {
  if (rule.active === false) return false;
  const from = rule.effectiveFrom ? new Date(rule.effectiveFrom) : null;
  const to = rule.effectiveTo ? new Date(rule.effectiveTo) : null;
  return (!from || from <= at) && (!to || at < to);
}

/**
 * The tier for an order: the rule in effect for its currency whose range holds the base.
 * @param {CommissionRuleLike[]} rules
 * @param {Decimal.Value} base
 * @param {string} currency
 * @param {Date} [at]
 * @returns {CommissionRuleLike | null} null when no rule applies (e.g. no rules for this currency)
 */
export function selectTier(rules, base, currency, at = new Date()) {
  const amount = d(base);
  if (!amount.isFinite() || amount.lte(0)) throw new Error("The commissionable amount must be greater than zero.");
  const matches = rules.filter(
    (r) => r.currency === currency && ruleInEffect(r, at) && amount.gte(d(r.minAmount)) && (r.maxAmount == null || amount.lt(d(r.maxAmount))),
  );
  if (matches.length > 1) throw new Error("More than one commission rule matches this amount. Fix the overlapping rules.");
  return matches[0] ?? null;
}

/**
 * Commission on a base at a percentage rate.
 * @param {Decimal.Value} base @param {Decimal.Value} ratePercent
 */
export function calculateCommission(base, ratePercent) {
  const amount = d(base);
  const rate = d(ratePercent);
  if (amount.lte(0)) throw new Error("The commissionable amount must be greater than zero.");
  if (rate.lt(0) || rate.gt(100)) throw new Error("The commission rate must be between 0 and 100 percent.");
  return round2(amount.times(rate).dividedBy(100)).toFixed(2);
}

/**
 * Commission earned so far.
 * @param {{ commission: Decimal.Value, payable: Decimal.Value, netPaid: Decimal.Value, policy?: typeof RECOGNITION_POLICIES[number] }} input
 *   commission: the order's total commission; payable: the order total the payments add up to;
 *   netPaid: confirmed payments minus completed refunds.
 */
export function recognizedCommission({ commission, payable, netPaid, policy = "PROPORTIONAL" }) {
  const total = d(commission);
  const due = d(payable);
  const paid = Decimal.max(d(netPaid), 0);
  if (total.lte(0) || due.lte(0) || paid.lte(0)) return "0.00";
  if (paid.gte(due)) return round2(total).toFixed(2);
  if (policy === "ON_FULL_PAYMENT") return "0.00";
  return Decimal.min(round2(total.times(paid).dividedBy(due)), total).toFixed(2);
}

/**
 * Status of a commission from its amounts.
 * @param {{ estimated: Decimal.Value, recognized: Decimal.Value, collected: Decimal.Value, reversed: Decimal.Value, hasRule: boolean, cancelled?: boolean }} c
 */
export function commissionStatus({ estimated, recognized, collected, reversed, hasRule, cancelled = false }) {
  if (!hasRule) return "NO_RULE";
  const est = d(estimated);
  const rec = d(recognized);
  const col = d(collected);
  if (col.gt(0)) return col.gte(rec) && rec.gte(est) ? "COLLECTED" : "PARTIALLY_COLLECTED";
  if (rec.lte(0)) {
    if (d(reversed).gt(0)) return "REVERSED";
    return cancelled ? "CANCELLED" : "ESTIMATED";
  }
  return rec.gte(est) ? "RECOGNIZED" : "PARTIALLY_RECOGNIZED";
}

/**
 * Checks a tier set for one currency: positive ranges, rates 0–100 and no overlaps.
 * @param {{ name?: string, minAmount: Decimal.Value, maxAmount: Decimal.Value | null | "", ratePercent: Decimal.Value }[]} tiers
 * @returns {string[]} problems (empty when the set is valid)
 */
export function tierSetProblems(tiers) {
  const problems = [];
  if (!tiers.length) problems.push("Add at least one tier.");
  const rows = tiers.map((t, i) => ({ i, min: d(t.minAmount), max: t.maxAmount == null || t.maxAmount === "" ? null : d(t.maxAmount), rate: d(t.ratePercent) }));
  for (const r of rows) {
    const n = r.i + 1;
    if (r.min.lt(0)) problems.push(`Tier ${n}: the minimum cannot be negative.`);
    if (r.max && r.max.lte(r.min)) problems.push(`Tier ${n}: the maximum must be above the minimum.`);
    if (r.rate.lt(0) || r.rate.gt(100)) problems.push(`Tier ${n}: the rate must be between 0 and 100 percent.`);
  }
  const sorted = [...rows].sort((a, b) => a.min.comparedTo(b.min));
  for (let k = 1; k < sorted.length; k++) {
    const prev = sorted[k - 1];
    if (prev.max === null || prev.max.gt(sorted[k].min)) problems.push(`Tiers ${prev.i + 1} and ${sorted[k].i + 1} overlap.`);
    else if (prev.max.lt(sorted[k].min)) problems.push(`Tiers ${prev.i + 1} and ${sorted[k].i + 1} leave a gap: orders in between would get no rate.`);
  }
  // Every order amount must fall in exactly one tier: start at zero and leave the top tier open-ended.
  if (sorted.length && !sorted[0].min.isZero()) problems.push("The first tier must start at 0.");
  if (sorted.length && sorted[sorted.length - 1].max !== null) problems.push("Leave the top tier's maximum empty so large orders also get a rate.");
  return problems;
}
