/**
 * Manufacturer-side order commission (docs/payments.md §2–§4): administrator-managed rules and settings, the
 * snapshot taken when an order is confirmed, recognition against provider-confirmed payments, manual settlements,
 * and the statements manufacturers and administrators see. All money uses decimal.js via shared/commission.js.
 */
import Decimal from "decimal.js";
import {
  calculateCommission,
  commissionableBase,
  commissionStatus,
  COMMISSION_BASES,
  DEFAULT_COMMISSION_CURRENCY,
  DEFAULT_COMMISSION_SETTINGS,
  DEFAULT_COMMISSION_TIERS,
  DEFAULT_FEATURED_SETTINGS,
  RECOGNITION_POLICIES,
  recognizedCommission,
  selectTier,
  tierSetProblems,
} from "@fashinza/shared/commission.js";
import { CommissionStatus } from "@fashinza/shared/enums.js";
import { withTransaction } from "../db.js";
import { assertRole } from "../lib/access.js";
import { conflict, invalid, notFound } from "../lib/errors.js";
import { audit, notify, notifyAdmins } from "../lib/events.js";
import { idOf, toObjectId } from "../lib/ids.js";
import { recordLedger } from "../lib/ledger.js";
import { mapById, oneByRef } from "../lib/relations.js";
import { containsInsensitive, money, serialize } from "../lib/serialize.js";
import {
  Commission,
  CommissionRule,
  CommissionSettlement,
  ManufacturerProfile,
  Order,
  PaymentMilestone,
  PlatformSetting,
  Project,
  User,
} from "../models/index.js";

const PAID_STATES = ["PAID", "PARTIALLY_REFUNDED", "REFUNDED"];
const f2 = (v) => money(v ?? 0, 2);
const s = (session) => session ?? null;

// ───────────────────────────── settings ─────────────────────────────

async function readSetting(key, defaults, session) {
  const row = await PlatformSetting.findOne({ key }).session(s(session)).lean();
  return { ...defaults, ...(row?.value ?? {}) };
}

/** Commission basis and recognition policy (defaults until an administrator saves them). */
export function getCommissionSettings(session) {
  return readSetting("commission", DEFAULT_COMMISSION_SETTINGS, session);
}

/** Featured listing price, currency and duration. */
export function getFeaturedSettings(session) {
  return readSetting("featured", DEFAULT_FEATURED_SETTINGS, session);
}

async function saveSetting(actor, key, value, auditAction, previous) {
  await withTransaction(async (session) => {
    await PlatformSetting.updateOne({ key }, { $set: { value, updatedById: toObjectId(actor.id) } }, { upsert: true, session });
    await audit(session, { actorId: actor.id, action: auditAction, targetType: "PlatformSetting", targetId: key, metadata: { previous, value } });
  });
}

/** @param {{ basis: string, recognition: string }} data */
export async function updateCommissionSettings(actor, data) {
  assertRole(actor, "ADMIN");
  if (!COMMISSION_BASES.includes(data.basis)) throw invalid("Choose what commission is charged on.", { basis: "Choose a basis." });
  if (!RECOGNITION_POLICIES.includes(data.recognition)) throw invalid("Choose when commission counts as earned.", { recognition: "Choose a policy." });
  const previous = await getCommissionSettings();
  await saveSetting(actor, "commission", { basis: data.basis, recognition: data.recognition }, "COMMISSION_SETTINGS_UPDATED", previous);
}

/** @param {{ priceAmount: string, currency: string, durationDays: number }} data */
export async function updateFeaturedSettings(actor, data) {
  assertRole(actor, "ADMIN");
  const price = new Decimal(data.priceAmount);
  if (!price.isFinite() || price.lte(0)) throw invalid("Enter a price above zero.", { priceAmount: "Enter a price above zero." });
  const previous = await getFeaturedSettings();
  await saveSetting(actor, "featured", { priceAmount: price.toFixed(2), currency: data.currency, durationDays: data.durationDays }, "FEATURED_SETTINGS_UPDATED", previous);
}

// ───────────────────────────── rules ─────────────────────────────

/** Adds the launch tiers (PKR 5% / 4% / 3%) the first time commission is needed and no rule exists at all. */
export async function ensureDefaultRules(session) {
  if (await CommissionRule.exists({}).session(s(session))) return;
  await CommissionRule.insertMany(
    DEFAULT_COMMISSION_TIERS.map((t) => ({ ...t, currency: DEFAULT_COMMISSION_CURRENCY, effectiveFrom: new Date(0), active: true })),
    { session: session ?? undefined },
  );
}

const ruleOut = (r) => serialize(CommissionRule, r);

/** Current tiers per currency, the settings and the rule history (newest first). */
export async function listCommissionRules(actor) {
  assertRole(actor, "ADMIN");
  await ensureDefaultRules();
  const [current, history, settings] = await Promise.all([
    CommissionRule.find({ active: true }).sort({ currency: 1, minAmount: 1 }).lean(),
    CommissionRule.find({ active: false }).sort({ effectiveTo: -1, minAmount: 1 }).limit(60).lean(),
    getCommissionSettings(),
  ]);
  /** @type {Record<string, unknown[]>} */
  const byCurrency = {};
  for (const r of current) (byCurrency[r.currency] ??= []).push(ruleOut(r));
  return { currencies: byCurrency, history: history.map(ruleOut), settings };
}

/**
 * Replaces a currency's tiers from now on: the current rules end now (kept as history) and the new ones start.
 * Orders already confirmed keep their snapshot.
 * @param {string} currency
 * @param {{ name: string, minAmount: string, maxAmount: string | null, ratePercent: string }[]} tiers
 */
export async function replaceCommissionTiers(actor, currency, tiers) {
  assertRole(actor, "ADMIN");
  const problems = tierSetProblems(tiers);
  if (problems.length) throw invalid(problems.join(" "));
  const now = new Date();
  await withTransaction(async (session) => {
    const old = await CommissionRule.find({ currency, active: true }).session(session).lean();
    await CommissionRule.updateMany({ currency, active: true }, { $set: { active: false, effectiveTo: now } }, { session });
    await CommissionRule.insertMany(
      tiers.map((t) => ({
        name: t.name?.trim() || `${currency} ${t.minAmount}+`,
        currency,
        minAmount: t.minAmount,
        maxAmount: t.maxAmount === "" || t.maxAmount == null ? null : t.maxAmount,
        ratePercent: t.ratePercent,
        effectiveFrom: now,
        active: true,
        createdById: toObjectId(actor.id),
      })),
      { session },
    );
    await audit(session, {
      actorId: actor.id,
      action: "COMMISSION_RULES_REPLACED",
      targetType: "CommissionRule",
      targetId: currency,
      metadata: { previous: old.map((r) => ({ min: f2(r.minAmount), max: r.maxAmount == null ? null : f2(r.maxAmount), rate: f2(r.ratePercent) })), tiers },
    });
  });
}

// ───────────────────────────── per-order commission ─────────────────────────────

/**
 * Snapshots the commission for a newly confirmed order (inside the accept-quotation transaction).
 * @param {import("mongoose").ClientSession} session
 * @param {{ _id: unknown, reference: string, brandId: unknown, manufacturerId: unknown, currency: string, totalAmount: unknown }} order
 * @param {{ totalAmount: unknown, taxAmount?: unknown, logisticsCost?: unknown }} terms
 * @param {{ backfilled?: boolean }} [o]
 */
export async function createCommissionForOrder(session, order, terms, o = {}) {
  if (await Commission.exists({ orderId: order._id }).session(session)) return null;
  await ensureDefaultRules(session);
  const settings = await getCommissionSettings(session);
  const base = commissionableBase({ totalAmount: String(terms.totalAmount), taxAmount: terms.taxAmount == null ? 0 : String(terms.taxAmount), logisticsCost: terms.logisticsCost == null ? 0 : String(terms.logisticsCost) }, settings.basis);
  const rules = await CommissionRule.find({ currency: order.currency, active: true }).session(session).lean();
  let tier = null;
  let note = null;
  try {
    tier = new Decimal(base).gt(0) ? selectTier(rules.map((r) => ({ ...r, minAmount: String(r.minAmount), maxAmount: r.maxAmount == null ? null : String(r.maxAmount), ratePercent: String(r.ratePercent) })), base, order.currency) : null;
    if (!tier) note = new Decimal(base).gt(0) ? `No commission rule is set for ${order.currency}. Add tiers for ${order.currency} and review this order.` : "The commissionable amount is zero.";
  } catch (e) {
    note = e instanceof Error ? e.message : String(e);
  }
  if (o.backfilled) note = [note, "Created after the order was confirmed, with the rules in effect at that time."].filter(Boolean).join(" ");
  const estimated = tier ? calculateCommission(base, tier.ratePercent) : "0.00";
  const [c] = await Commission.create(
    [
      {
        orderId: order._id,
        manufacturerId: order.manufacturerId,
        brandId: order.brandId,
        currency: order.currency,
        basis: settings.basis,
        recognitionPolicy: settings.recognition,
        baseAmount: base,
        payableAmount: f2(order.totalAmount),
        ratePercent: tier ? tier.ratePercent : null,
        ruleSnapshot: tier
          ? { ruleId: idOf(tier._id), name: tier.name, minAmount: tier.minAmount, maxAmount: tier.maxAmount, ratePercent: tier.ratePercent, effectiveFrom: tier.effectiveFrom }
          : null,
        estimatedAmount: estimated,
        status: tier ? "ESTIMATED" : "NO_RULE",
        note,
      },
    ],
    { session },
  );
  const link = `/commission`;
  if (tier) {
    await recordLedger(session, {
      entryType: "COMMISSION_ESTIMATED",
      amount: estimated,
      currency: order.currency,
      key: `commission-estimated:${idOf(order._id)}`,
      orderId: order._id,
      commissionId: c._id,
      manufacturerId: order.manufacturerId,
      brandId: order.brandId,
      metadata: { basis: settings.basis, baseAmount: base, ratePercent: tier.ratePercent, tier: tier.name },
    });
    if (!o.backfilled) {
      await notify(
        session,
        order.manufacturerId,
        "PAYMENT_UPDATE",
        "Commission statement created",
        `Order ${order.reference}: Fashinza's commission is ${tier.ratePercent}% of ${order.currency} ${base} (estimated ${order.currency} ${estimated}). It is earned as the brand's payments are confirmed.`,
        link,
      );
    }
  } else if (!o.backfilled) {
    await notifyAdmins(session, "SYSTEM", "Commission needs a rule", `Order ${order.reference} (${order.currency}) has no matching commission rule. ${note ?? ""}`.trim(), "/admin/commissions?status=NO_RULE");
  }
  return c;
}

/** Net amount the provider has confirmed for an order: paid milestones minus completed refunds. */
async function netPaidFor(session, orderId) {
  const pms = await PaymentMilestone.find({ orderId, status: { $in: PAID_STATES } }, { amount: 1, refundedAmount: 1 }).session(s(session)).lean();
  return pms.reduce((sum, p) => sum.plus(String(p.amount)).minus(String(p.refundedAmount ?? 0)), new Decimal(0));
}

/**
 * Re-derives the earned commission after a confirmed payment or refund and records the change in the ledger.
 * Idempotent: the ledger key comes from the event that caused it, and the earned amount is derived from the
 * order's confirmed payments, so running it twice changes nothing.
 * @param {import("mongoose").ClientSession} session
 * @param {unknown} orderId
 * @param {{ key: string, actorId?: string | null, provider?: string | null }} cause
 */
export async function recomputeCommission(session, orderId, cause) {
  const c = await Commission.findOne({ orderId }).session(session).lean();
  if (!c || c.ratePercent == null) return null;
  const netPaid = await netPaidFor(session, orderId);
  const next = recognizedCommission({ commission: String(c.estimatedAmount), payable: String(c.payableAmount), netPaid: netPaid.toFixed(2), policy: c.recognitionPolicy });
  const delta = new Decimal(next).minus(String(c.recognizedAmount));
  if (delta.isZero()) return { delta: "0.00", recognized: f2(c.recognizedAmount) };
  const reversed = new Decimal(String(c.reversedAmount)).plus(delta.lt(0) ? delta.negated() : 0);
  const order = await Order.findById(orderId, { status: 1 }).session(session).lean();
  const status = commissionStatus({ estimated: String(c.estimatedAmount), recognized: next, collected: String(c.collectedAmount), reversed: reversed.toFixed(2), hasRule: true, cancelled: order?.status === "CANCELLED" });
  await Commission.updateOne({ _id: c._id }, { $set: { recognizedAmount: next, reversedAmount: reversed.toFixed(2), status } }, { session });
  const fresh = await recordLedger(session, {
    entryType: delta.gt(0) ? "COMMISSION_RECOGNIZED" : "COMMISSION_REVERSED",
    amount: delta.abs().toFixed(2),
    currency: c.currency,
    key: `${cause.key}:commission`,
    orderId,
    commissionId: c._id,
    manufacturerId: c.manufacturerId,
    brandId: c.brandId,
    actorId: cause.actorId ?? null,
    provider: cause.provider ?? null,
    metadata: { netPaid: netPaid.toFixed(2), recognized: next, policy: c.recognitionPolicy },
  });
  if (fresh) {
    const ref = (await Order.findById(orderId, { reference: 1 }).session(session).lean())?.reference ?? "";
    const outstanding = new Decimal(next).minus(String(c.collectedAmount));
    await notify(
      session,
      c.manufacturerId,
      "PAYMENT_UPDATE",
      delta.gt(0) ? "Commission due" : "Commission reduced after a refund",
      delta.gt(0)
        ? `Order ${ref}: ${c.currency} ${delta.toFixed(2)} of Fashinza's commission is now earned. Outstanding: ${c.currency} ${Decimal.max(outstanding, 0).toFixed(2)}.`
        : `Order ${ref}: a refund reduced the earned commission by ${c.currency} ${delta.abs().toFixed(2)}.`,
      "/commission",
    );
  }
  return { delta: delta.toFixed(2), recognized: next };
}

/** Creates missing commission snapshots for orders confirmed before commission existed (idempotent). */
export async function backfillCommissions() {
  const have = await Commission.distinct("orderId");
  const missing = await Order.find({ _id: { $nin: have } }, { reference: 1, brandId: 1, manufacturerId: 1, currency: 1, totalAmount: 1, agreedTerms: 1 }).limit(200).lean();
  for (const order of missing) {
    await withTransaction(async (session) => {
      const terms = order.agreedTerms ?? {};
      await createCommissionForOrder(session, order, { totalAmount: order.totalAmount, taxAmount: terms.taxAmount ?? 0, logisticsCost: terms.logisticsCost ?? 0 }, { backfilled: true });
      await recomputeCommission(session, order._id, { key: `backfill:${idOf(order._id)}` });
    });
  }
  return missing.length;
}

// ───────────────────────────── settlements ─────────────────────────────

const outstandingOf = (c) => new Decimal(String(c.recognizedAmount)).minus(String(c.collectedAmount));

async function pendingSettlementSum(session, commissionId) {
  const rows = await CommissionSettlement.find({ commissionId, status: "PENDING_APPROVAL" }, { amount: 1 }).session(s(session)).lean();
  return rows.reduce((sum, r) => sum.plus(String(r.amount)), new Decimal(0));
}

/**
 * An administrator records a commission payment the manufacturer made outside the gateway. It counts as collected
 * only once approved. The amount cannot exceed the earned-but-uncollected commission (minus settlements already
 * waiting for approval), and a reference can be recorded only once per commission.
 * @param {{ amount: string, method: string, reference: string, settledOn: Date, notes?: string | null, evidence?: string | null }} data
 */
export async function recordSettlement(actor, commissionId, data) {
  assertRole(actor, "ADMIN");
  const id = toObjectId(commissionId);
  return withTransaction(async (session) => {
    const c = id ? await Commission.findById(id).session(session).lean() : null;
    if (!c) throw notFound("Commission");
    if (c.ratePercent == null) throw conflict("This order has no commission rule yet, so nothing can be settled.");
    const amount = new Decimal(data.amount);
    if (!amount.isFinite() || amount.lte(0)) throw invalid("Enter an amount above zero.", { amount: "Enter an amount above zero." });
    const available = outstandingOf(c).minus(await pendingSettlementSum(session, c._id));
    if (amount.gt(available)) {
      throw invalid(`The amount is more than the ${c.currency} ${Decimal.max(available, 0).toFixed(2)} of earned commission still to collect.`, { amount: "Too high." });
    }
    const reference = data.reference.trim();
    if (await CommissionSettlement.exists({ commissionId: c._id, reference }).session(session)) {
      throw conflict(`A settlement with reference “${reference}” is already recorded for this order.`);
    }
    const [row] = await CommissionSettlement.create(
      [
        {
          commissionId: c._id,
          manufacturerId: c.manufacturerId,
          amount: amount.toFixed(2),
          currency: c.currency,
          method: data.method,
          reference,
          settledOn: data.settledOn,
          notes: data.notes || null,
          evidence: data.evidence || null,
          recordedById: toObjectId(actor.id),
        },
      ],
      { session },
    );
    await recordLedger(session, {
      entryType: "SETTLEMENT_RECORDED",
      amount: amount.toFixed(2),
      currency: c.currency,
      key: `settlement-recorded:${idOf(row._id)}`,
      orderId: c.orderId,
      commissionId: c._id,
      settlementId: row._id,
      manufacturerId: c.manufacturerId,
      actorId: actor.id,
      reason: data.notes || null,
      metadata: { method: data.method, reference, settledOn: data.settledOn },
    });
    await audit(session, { actorId: actor.id, action: "COMMISSION_SETTLEMENT_RECORDED", targetType: "CommissionSettlement", targetId: idOf(row._id), metadata: { amount: amount.toFixed(2), currency: c.currency, reference } });
    return serialize(CommissionSettlement, row.toObject());
  });
}

/**
 * Approves (counts as collected) or rejects a recorded settlement. Only a settlement awaiting approval can be
 * decided, so a double click or a second administrator cannot apply it twice.
 * @param {"APPROVED" | "REJECTED"} decision
 */
export async function decideSettlement(actor, settlementId, decision, note) {
  assertRole(actor, "ADMIN");
  if (decision === "REJECTED" && !note?.trim()) throw invalid("Explain why the settlement is rejected.", { note: "Add a reason." });
  const id = toObjectId(settlementId);
  await withTransaction(async (session) => {
    const row = id ? await CommissionSettlement.findById(id).session(session).lean() : null;
    if (!row) throw notFound("Settlement");
    const moved = await CommissionSettlement.updateOne(
      { _id: row._id, status: "PENDING_APPROVAL" },
      { $set: { status: decision, decidedById: toObjectId(actor.id), decidedAt: new Date(), decisionNote: note?.trim() || null } },
      { session },
    );
    if (!moved.modifiedCount) throw conflict("This settlement has already been decided.");
    const c = await Commission.findById(row.commissionId).session(session).lean();
    const order = await Order.findById(c.orderId, { reference: 1, status: 1 }).session(session).lean();
    if (decision === "APPROVED") {
      if (new Decimal(String(row.amount)).gt(outstandingOf(c))) throw conflict("The amount is now more than the commission still to collect (a refund may have reversed part of it).");
      const collected = new Decimal(String(c.collectedAmount)).plus(String(row.amount));
      const status = commissionStatus({ estimated: String(c.estimatedAmount), recognized: String(c.recognizedAmount), collected: collected.toFixed(2), reversed: String(c.reversedAmount), hasRule: true, cancelled: order?.status === "CANCELLED" });
      await Commission.updateOne({ _id: c._id }, { $set: { collectedAmount: collected.toFixed(2), status } }, { session });
      await recordLedger(session, {
        entryType: "COMMISSION_COLLECTED",
        amount: f2(row.amount),
        currency: row.currency,
        key: `settlement-approved:${idOf(row._id)}`,
        orderId: c.orderId,
        commissionId: c._id,
        settlementId: row._id,
        manufacturerId: c.manufacturerId,
        actorId: actor.id,
        reason: note?.trim() || null,
        metadata: { reference: row.reference, method: row.method, recordedById: idOf(row.recordedById) },
      });
      await notify(session, c.manufacturerId, "PAYMENT_UPDATE", "Commission payment confirmed", `Fashinza confirmed your commission payment of ${row.currency} ${f2(row.amount)} for order ${order?.reference ?? ""} (reference ${row.reference}).`, "/commission");
    } else {
      await recordLedger(session, {
        entryType: "SETTLEMENT_REJECTED",
        amount: f2(row.amount),
        currency: row.currency,
        key: `settlement-rejected:${idOf(row._id)}`,
        orderId: c.orderId,
        commissionId: c._id,
        settlementId: row._id,
        manufacturerId: c.manufacturerId,
        actorId: actor.id,
        reason: note.trim(),
      });
    }
    await audit(session, { actorId: actor.id, action: decision === "APPROVED" ? "COMMISSION_SETTLEMENT_APPROVED" : "COMMISSION_SETTLEMENT_REJECTED", targetType: "CommissionSettlement", targetId: idOf(row._id), reason: note?.trim() || null, metadata: { amount: f2(row.amount), currency: row.currency } });
  });
}

// ───────────────────────────── statements ─────────────────────────────

/** Sums of commission amounts per currency. */
function totalsByCurrency(rows) {
  /** @type {Record<string, { estimated: Decimal, recognized: Decimal, collected: Decimal, reversed: Decimal, orders: number }>} */
  const acc = {};
  for (const r of rows) {
    if (r.ratePercent == null) continue;
    const t = (acc[r.currency] ??= { estimated: new Decimal(0), recognized: new Decimal(0), collected: new Decimal(0), reversed: new Decimal(0), orders: 0 });
    t.estimated = t.estimated.plus(String(r.estimatedAmount));
    t.recognized = t.recognized.plus(String(r.recognizedAmount));
    t.collected = t.collected.plus(String(r.collectedAmount));
    t.reversed = t.reversed.plus(String(r.reversedAmount));
    t.orders += 1;
  }
  return Object.entries(acc)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, t]) => ({
      currency,
      orders: t.orders,
      estimated: t.estimated.toFixed(2),
      recognized: t.recognized.toFixed(2),
      collected: t.collected.toFixed(2),
      reversed: t.reversed.toFixed(2),
      outstanding: t.recognized.minus(t.collected).toFixed(2),
      remaining: t.estimated.minus(t.recognized).toFixed(2),
    }));
}

async function hydrateCommissions(rows, { withSettlements = false } = {}) {
  const orders = await mapById(Order, rows.map((r) => r.orderId), { reference: 1, projectId: 1, status: 1, totalAmount: 1 });
  const [projects, factories, settlements] = await Promise.all([
    mapById(Project, [...orders.values()].map((o) => o.projectId), { name: 1 }),
    oneByRef(ManufacturerProfile, "userId", rows.map((r) => r.manufacturerId), { userId: 1, businessName: 1 }),
    withSettlements ? CommissionSettlement.find({ commissionId: { $in: rows.map((r) => r._id) } }).sort({ createdAt: -1, _id: -1 }).lean() : [],
  ]);
  const byCommission = new Map();
  for (const st of settlements) {
    const k = idOf(st.commissionId);
    byCommission.set(k, [...(byCommission.get(k) ?? []), serialize(CommissionSettlement, st)]);
  }
  return rows.map((r) => {
    const o = orders.get(idOf(r.orderId));
    const p = o && projects.get(idOf(o.projectId));
    return {
      ...serialize(Commission, r),
      outstandingAmount: outstandingOf(r).toFixed(2),
      remainingAmount: new Decimal(String(r.estimatedAmount)).minus(String(r.recognizedAmount)).toFixed(2),
      order: o ? { id: idOf(o._id), reference: o.reference, status: o.status, totalAmount: f2(o.totalAmount), project: p ? { name: p.name } : null } : null,
      manufacturer: { businessName: factories.get(idOf(r.manufacturerId))?.businessName ?? null },
      ...(withSettlements ? { settlements: byCommission.get(idOf(r._id)) ?? [] } : {}),
    };
  });
}

/** A manufacturer's own commission statement: per order, totals per currency and settlements. */
export async function manufacturerCommissions(actor, f = {}) {
  assertRole(actor, "MANUFACTURER");
  const pageSize = 20;
  const page = Math.max(1, f.page ?? 1);
  const where = { manufacturerId: toObjectId(actor.id) };
  const [rows, total, all] = await Promise.all([
    Commission.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Commission.countDocuments(where),
    Commission.find(where, { currency: 1, ratePercent: 1, estimatedAmount: 1, recognizedAmount: 1, collectedAmount: 1, reversedAmount: 1 }).lean(),
  ]);
  return { items: await hydrateCommissions(rows, { withSettlements: true }), totals: totalsByCurrency(all), settings: await getCommissionSettings(), page, pageSize, total, pages: Math.max(1, Math.ceil(total / pageSize)) };
}

/**
 * Every order's commission for administrators, with filters.
 * @param {{ status?: string, currency?: string, manufacturerId?: string, q?: string, page?: number }} f
 */
export async function adminCommissions(actor, f = {}) {
  assertRole(actor, "ADMIN");
  await backfillCommissions();
  const pageSize = 25;
  const page = Math.max(1, f.page ?? 1);
  /** @type {Record<string, unknown>} */
  const where = {};
  if (f.status && CommissionStatus.includes(f.status)) where.status = f.status;
  if (f.currency) where.currency = f.currency;
  if (f.manufacturerId && toObjectId(f.manufacturerId)) where.manufacturerId = toObjectId(f.manufacturerId);
  if (f.q) where.orderId = { $in: await Order.distinct("_id", { reference: containsInsensitive(f.q) }) };
  const [rows, total, all, pendingSettlements, manufacturers] = await Promise.all([
    Commission.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    Commission.countDocuments(where),
    Commission.find(where, { currency: 1, ratePercent: 1, estimatedAmount: 1, recognizedAmount: 1, collectedAmount: 1, reversedAmount: 1 }).lean(),
    CommissionSettlement.find({ status: "PENDING_APPROVAL" }).sort({ createdAt: 1, _id: 1 }).limit(50).lean(),
    manufacturerOptions(),
  ]);
  const pendingCommissions = await Commission.find({ _id: { $in: pendingSettlements.map((p) => p.commissionId) } }).lean();
  const hydratedPending = new Map((await hydrateCommissions(pendingCommissions)).map((c) => [c.id, c]));
  const recorders = await mapById(User, pendingSettlements.map((p) => p.recordedById), { name: 1 });
  return {
    items: await hydrateCommissions(rows, { withSettlements: true }),
    totals: totalsByCurrency(all),
    pendingSettlements: pendingSettlements.map((p) => ({
      ...serialize(CommissionSettlement, p),
      commission: hydratedPending.get(idOf(p.commissionId)) ?? null,
      recordedBy: { name: recorders.get(idOf(p.recordedById))?.name ?? null },
    })),
    manufacturers,
    page,
    pageSize,
    total,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** Manufacturers with a business name, for filter dropdowns. */
export async function manufacturerOptions() {
  const rows = await ManufacturerProfile.find({}, { userId: 1, businessName: 1 }).sort({ businessName: 1 }).lean();
  return rows.map((r) => ({ id: idOf(r.userId), name: r.businessName }));
}

