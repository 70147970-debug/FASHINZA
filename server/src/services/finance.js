/**
 * Administrator finance views (docs/payments.md §8): totals per currency (never added across currencies), the
 * append-only ledger and the queues that need someone's attention. Every figure is derived from provider-confirmed
 * transactions or approved settlements, never from a browser redirect.
 */
import Decimal from "decimal.js";
import { LedgerEntryType } from "@fashinza/shared/enums.js";
import { assertRole } from "../lib/access.js";
import { idOf, toObjectId } from "../lib/ids.js";
import { mapById, oneByRef } from "../lib/relations.js";
import { money, serialize } from "../lib/serialize.js";
import {
  BrandProfile,
  Commission,
  CommissionSettlement,
  FeaturedListing,
  LedgerEntry,
  ManufacturerProfile,
  Order,
  PaymentMilestone,
  PaymentTransaction,
  User,
  WebhookEvent,
} from "../models/index.js";
import { backfillCommissions, manufacturerOptions } from "./commission.js";
import { STALE_CHECKOUT_MINUTES } from "./payments.js";

/**
 * Parses the shared filter set. Dates are inclusive calendar days (UTC).
 * @param {{ from?: string, to?: string, currency?: string, provider?: string, manufacturerId?: string, brandId?: string }} f
 */
export function financeFilters(f = {}) {
  const day = (s) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? new Date(`${s}T00:00:00Z`) : null);
  const from = day(f.from);
  const toStart = day(f.to);
  const to = toStart ? new Date(toStart.getTime() + 86400000) : null;
  return {
    from,
    to,
    currency: f.currency && /^[A-Z]{3}$/.test(f.currency) ? f.currency : null,
    provider: f.provider && /^[a-z0-9_-]{2,30}$/.test(f.provider) ? f.provider : null,
    manufacturerId: toObjectId(f.manufacturerId ?? null),
    brandId: toObjectId(f.brandId ?? null),
  };
}

const range = (field, { from, to }) => (from || to ? { [field]: { ...(from ? { $gte: from } : {}), ...(to ? { $lt: to } : {}) } } : {});

/** Order ids matching the party filters (null = no party filter). */
async function orderScope(p) {
  if (!p.manufacturerId && !p.brandId) return null;
  return Order.distinct("_id", { ...(p.manufacturerId ? { manufacturerId: p.manufacturerId } : {}), ...(p.brandId ? { brandId: p.brandId } : {}) });
}

function bucket(map, currency) {
  return (map[currency] ??= {
    currency,
    gmv: new Decimal(0),
    orders: 0,
    paymentsSucceeded: new Decimal(0),
    paymentsSucceededCount: 0,
    paymentsPending: new Decimal(0),
    paymentsPendingCount: 0,
    paymentsFailed: new Decimal(0),
    paymentsFailedCount: 0,
    refunded: new Decimal(0),
    refundsPending: new Decimal(0),
    commissionPotential: new Decimal(0),
    commissionRecognized: new Decimal(0),
    commissionCollected: new Decimal(0),
    commissionReversed: new Decimal(0),
    settlementsPending: new Decimal(0),
    featuredRevenue: new Decimal(0),
    featuredCount: 0,
  });
}

/**
 * Totals per currency for the chosen period and filters, plus the attention queues.
 * Commission figures follow the order's confirmation date; payment figures follow the transaction date.
 */
export async function financeOverview(actor, raw = {}) {
  assertRole(actor, "ADMIN");
  await backfillCommissions();
  const p = financeFilters(raw);
  const orderIds = await orderScope(p);
  const cur = p.currency ? { currency: p.currency } : {};
  const prov = p.provider ? { provider: p.provider } : {};
  const pmIds = orderIds ? await PaymentMilestone.distinct("_id", { orderId: { $in: orderIds } }) : null;

  const [orders, txns, commissions, settlements, featured] = await Promise.all([
    Order.find({ ...cur, ...range("createdAt", p), ...(orderIds ? { _id: { $in: orderIds } } : {}) }, { currency: 1, totalAmount: 1, status: 1 }).lean(),
    PaymentTransaction.find({
      ...cur,
      ...prov,
      ...range("createdAt", p),
      ...(pmIds ? { purpose: "MILESTONE", paymentMilestoneId: { $in: pmIds } } : {}),
    }, { purpose: 1, type: 1, status: 1, amount: 1, currency: 1 }).lean(),
    Commission.find({ ...cur, ...range("createdAt", p), ...(orderIds ? { orderId: { $in: orderIds } } : {}) }).lean(),
    CommissionSettlement.find({ ...cur, status: "PENDING_APPROVAL", ...(p.manufacturerId ? { manufacturerId: p.manufacturerId } : {}) }, { amount: 1, currency: 1 }).lean(),
    p.brandId ? [] : FeaturedListing.find({ ...cur, status: { $in: ["ACTIVE"] }, ...(p.manufacturerId ? { manufacturerId: p.manufacturerId } : {}) }, { _id: 1 }).lean(),
  ]);

  /** @type {Record<string, ReturnType<typeof bucket>>} */
  const by = {};
  for (const o of orders) {
    if (o.status === "CANCELLED") continue;
    const b = bucket(by, o.currency);
    b.gmv = b.gmv.plus(String(o.totalAmount));
    b.orders += 1;
  }
  const featuredIds = new Set(featured.map((f) => idOf(f._id)));
  for (const t of txns) {
    const b = bucket(by, t.currency);
    const amt = String(t.amount);
    if (t.type === "REFUND") {
      if (t.status === "SUCCEEDED") b.refunded = b.refunded.plus(amt);
      else if (t.status === "PENDING") b.refundsPending = b.refundsPending.plus(amt);
      continue;
    }
    if (t.purpose === "FEATURED_LISTING") {
      if (t.status === "SUCCEEDED") {
        b.featuredRevenue = b.featuredRevenue.plus(amt);
        b.featuredCount += 1;
      }
      continue;
    }
    if (t.status === "SUCCEEDED") {
      b.paymentsSucceeded = b.paymentsSucceeded.plus(amt);
      b.paymentsSucceededCount += 1;
    } else if (t.status === "PENDING") {
      b.paymentsPending = b.paymentsPending.plus(amt);
      b.paymentsPendingCount += 1;
    } else {
      b.paymentsFailed = b.paymentsFailed.plus(amt);
      b.paymentsFailedCount += 1;
    }
  }
  for (const c of commissions) {
    if (c.ratePercent == null) continue;
    const b = bucket(by, c.currency);
    if (c.status !== "CANCELLED") b.commissionPotential = b.commissionPotential.plus(String(c.estimatedAmount));
    b.commissionRecognized = b.commissionRecognized.plus(String(c.recognizedAmount));
    b.commissionCollected = b.commissionCollected.plus(String(c.collectedAmount));
    b.commissionReversed = b.commissionReversed.plus(String(c.reversedAmount));
  }
  for (const st of settlements) bucket(by, st.currency).settlementsPending = bucket(by, st.currency).settlementsPending.plus(String(st.amount));

  const currencies = Object.values(by)
    .sort((a, b) => a.currency.localeCompare(b.currency))
    .map((b) => ({
      currency: b.currency,
      orders: b.orders,
      gmv: b.gmv.toFixed(2),
      paymentsSucceeded: b.paymentsSucceeded.toFixed(2),
      paymentsSucceededCount: b.paymentsSucceededCount,
      paymentsPending: b.paymentsPending.toFixed(2),
      paymentsPendingCount: b.paymentsPendingCount,
      paymentsFailed: b.paymentsFailed.toFixed(2),
      paymentsFailedCount: b.paymentsFailedCount,
      refunded: b.refunded.toFixed(2),
      refundsPending: b.refundsPending.toFixed(2),
      netCollected: b.paymentsSucceeded.minus(b.refunded).toFixed(2),
      commissionPotential: b.commissionPotential.toFixed(2),
      commissionRecognized: b.commissionRecognized.toFixed(2),
      commissionCollected: b.commissionCollected.toFixed(2),
      commissionOutstanding: b.commissionRecognized.minus(b.commissionCollected).toFixed(2),
      commissionReversed: b.commissionReversed.toFixed(2),
      settlementsPending: b.settlementsPending.toFixed(2),
      featuredRevenue: b.featuredRevenue.toFixed(2),
      featuredCount: b.featuredCount,
    }));

  const staleCutoff = new Date(Date.now() - STALE_CHECKOUT_MINUTES * 60000);
  const [webhookErrors, pendingSettlements, failedRefunds, staleCheckouts, noRule, needsReview, providers, manufacturers, brands] = await Promise.all([
    WebhookEvent.countDocuments({ error: { $ne: null }, processedAt: null }),
    CommissionSettlement.countDocuments({ status: "PENDING_APPROVAL" }),
    PaymentTransaction.countDocuments({ type: "REFUND", status: "FAILED", needsReview: true }),
    PaymentTransaction.countDocuments({ type: "CHARGE", status: "PENDING", createdAt: { $lt: staleCutoff } }),
    Commission.countDocuments({ status: "NO_RULE" }),
    PaymentTransaction.countDocuments({ needsReview: true }),
    PaymentTransaction.distinct("provider"),
    manufacturerOptions(),
    brandOptions(),
  ]);

  return {
    filters: {
      from: raw.from && p.from ? raw.from : "",
      to: raw.to && p.to ? raw.to : "",
      currency: p.currency ?? "",
      provider: p.provider ?? "",
      manufacturerId: p.manufacturerId ? idOf(p.manufacturerId) : "",
      brandId: p.brandId ? idOf(p.brandId) : "",
    },
    currencies,
    activeFeatured: featuredIds.size,
    queues: { webhookErrors, pendingSettlements, failedRefunds, staleCheckouts, noRule, needsReview },
    options: { providers: providers.sort(), manufacturers, brands, currencies: (await Order.distinct("currency")).sort() },
  };
}

async function brandOptions() {
  const rows = await BrandProfile.find({}, { userId: 1, companyName: 1 }).sort({ companyName: 1 }).lean();
  return rows.map((r) => ({ id: idOf(r.userId), name: r.companyName }));
}

/**
 * The append-only ledger, newest first, with filters.
 * @param {{ from?: string, to?: string, currency?: string, provider?: string, manufacturerId?: string, brandId?: string, type?: string, page?: number }} raw
 */
export async function listLedger(actor, raw = {}) {
  assertRole(actor, "ADMIN");
  const p = financeFilters(raw);
  const pageSize = 30;
  const page = Math.max(1, raw.page ?? 1);
  /** @type {Record<string, unknown>} */
  const where = {
    ...range("createdAt", p),
    ...(p.currency ? { currency: p.currency } : {}),
    ...(p.provider ? { provider: p.provider } : {}),
    ...(p.manufacturerId ? { manufacturerId: p.manufacturerId } : {}),
    ...(p.brandId ? { brandId: p.brandId } : {}),
    ...(raw.type && LedgerEntryType.includes(raw.type) ? { entryType: raw.type } : {}),
  };
  const [rows, total] = await Promise.all([
    LedgerEntry.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    LedgerEntry.countDocuments(where),
  ]);
  const [orders, factories, actors] = await Promise.all([
    mapById(Order, rows.map((r) => r.orderId), { reference: 1 }),
    oneByRef(ManufacturerProfile, "userId", rows.map((r) => r.manufacturerId), { userId: 1, businessName: 1 }),
    mapById(User, rows.map((r) => r.actorId), { name: 1 }),
  ]);
  return {
    items: rows.map((r) => ({
      ...serialize(LedgerEntry, r),
      amount: money(r.amount, 2),
      order: r.orderId ? { id: idOf(r.orderId), reference: orders.get(idOf(r.orderId))?.reference ?? null } : null,
      manufacturer: r.manufacturerId ? { businessName: factories.get(idOf(r.manufacturerId))?.businessName ?? null } : null,
      actor: r.actorId ? { name: actors.get(idOf(r.actorId))?.name ?? null } : null,
    })),
    page,
    pageSize,
    total,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
