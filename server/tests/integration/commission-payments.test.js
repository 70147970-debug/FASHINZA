/**
 * Payments, commission and monetization (docs/payments.md, spec §12) against MongoDB: commission snapshots and
 * tiers, recognition from verified payments, partial and failed refunds, idempotent webhooks, the ledger, manual
 * settlements, featured listings, reconciliation and the HTTP authorization rules.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../../src/app.js";
import { buildSandboxEvent, getPaymentProvider, setSandboxWebhookBase } from "../../src/payments/provider.js";
import { expireStaleCheckout, getCheckout, processPaymentWebhook, requestRefund, startPayment } from "../../src/services/payments.js";
import {
  adminCommissions,
  backfillCommissions,
  decideSettlement,
  listCommissionRules,
  manufacturerCommissions,
  recordSettlement,
  replaceCommissionTiers,
  updateCommissionSettings,
  updateFeaturedSettings,
} from "../../src/services/commission.js";
import { activeFeaturedIds, startFeaturedPurchase } from "../../src/services/featured.js";
import { financeOverview, listLedger } from "../../src/services/finance.js";
import { AuditLog, Commission, CommissionRule, CommissionSettlement, FeaturedListing, LedgerEntry, Notification, PaymentMilestone, PaymentTransaction } from "../../src/models/index.js";
import { idOf } from "../../src/lib/ids.js";
import { makeAdmin, makeFactory, makeOrder, resetDb } from "../support/fixtures.js";
import { sameOrigin, sessionCookie } from "../support/http.js";

const app = createApp();
let server;
beforeAll(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  setSandboxWebhookBase(`http://127.0.0.1:${server.address().port}`);
});
afterAll(async () => {
  setSandboxWebhookBase(null);
  await new Promise((r) => server.close(r));
});
beforeEach(resetDb);

const get = (path, cookie) => request(app).get(path).set("Cookie", cookie);
const post = (path, cookie) => sameOrigin(request(app).post(path)).set("Cookie", cookie);

/** PKR 496,770.50 order → 4% tier → PKR 19,870.82 commission; milestones 149,031.15 / 198,708.20 / 149,031.15. */
const PKR_MID = { currency: "PKR", quote: { unitPrice: "990.00" } };

async function pkrOrder(o = PKR_MID) {
  const ctx = await makeOrder(o);
  const orderId = idOf(ctx.order);
  // Tests pay milestones directly instead of walking every production stage.
  await PaymentMilestone.updateMany({ orderId }, { $set: { status: "DUE" } });
  const pms = await PaymentMilestone.find({ orderId }).sort({ sequence: 1 }).lean();
  return { ...ctx, orderId, pms: pms.map((p) => ({ id: idOf(p._id), amount: p.amount.toString() })) };
}

/** Backdates a charge so it counts as a stale checkout (createdAt is immutable through the model). */
const backdate = (txnId) => PaymentTransaction.collection.updateOne({ _id: new mongoose.Types.ObjectId(txnId) }, { $set: { createdAt: new Date(Date.now() - 60 * 60000) } });

const commissionOf = async (orderId) => (await Commission.findOne({ orderId }).orFail()).toJSON();

async function chargeFor(brand, pmId) {
  await startPayment(brand, pmId);
  return (await PaymentTransaction.findOne({ paymentMilestoneId: pmId, type: "CHARGE", status: "PENDING" }).orFail()).toJSON();
}

function event(type, txn, extra = {}) {
  return buildSandboxEvent(type, { providerRef: txn.providerRef, amount: txn.amount, currency: txn.currency, ...extra });
}

async function pay(brand, pmId) {
  const txn = await chargeFor(brand, pmId);
  const ev = event("payment.succeeded", txn);
  await processPaymentWebhook("sandbox", ev.body, ev.signature);
  return txn;
}

async function refund(admin, pmId, amount = null) {
  const r = await requestRefund(admin, pmId, "Agreed partial cancellation", amount);
  const txn = (await PaymentTransaction.findOne({ providerRef: r.providerRef }).orFail()).toJSON();
  return { r, txn };
}

describe("commission snapshot", () => {
  it("creates a commission with the PKR tier in effect when the order is confirmed", async () => {
    const { orderId, factory } = await pkrOrder();
    const c = await commissionOf(orderId);
    expect(c).toMatchObject({ currency: "PKR", basis: "ORDER_TOTAL", recognitionPolicy: "PROPORTIONAL", baseAmount: "496770.50", ratePercent: "4.00", estimatedAmount: "19870.82", recognizedAmount: "0.00", collectedAmount: "0.00", status: "ESTIMATED" });
    expect(c.ruleSnapshot).toMatchObject({ minAmount: "200000.00", maxAmount: "1000000.00", ratePercent: "4.00" });
    expect(await LedgerEntry.countDocuments({ orderId, entryType: "COMMISSION_ESTIMATED", amount: "19870.82" })).toBe(1);
    expect(await Notification.countDocuments({ userId: factory.id, title: "Commission statement created" })).toBe(1);
  });

  it("applies 5% below PKR 200,000 and 3% from PKR 1,000,000", async () => {
    const small = await pkrOrder({ currency: "PKR", quote: { unitPrice: "197.40" } });
    expect(await commissionOf(small.orderId)).toMatchObject({ baseAmount: "100470.50", ratePercent: "5.00", estimatedAmount: "5023.53" });
    const large = await pkrOrder({ currency: "PKR", quote: { unitPrice: "2000.00" } });
    expect(await commissionOf(large.orderId)).toMatchObject({ baseAmount: "1001770.50", ratePercent: "3.00", estimatedAmount: "30053.12" });
  });

  it("marks orders in a currency without rules as NO_RULE and tells administrators", async () => {
    const { orderId, admin } = await pkrOrder({});
    expect(await commissionOf(orderId)).toMatchObject({ currency: "USD", status: "NO_RULE", ratePercent: null, estimatedAmount: "0.00" });
    expect(await Notification.countDocuments({ userId: admin.id, title: "Commission needs a rule" })).toBe(1);
    expect(await LedgerEntry.countDocuments({ orderId })).toBe(0);
  });

  it("keeps historical snapshots when an administrator changes the tiers", async () => {
    const first = await pkrOrder();
    await replaceCommissionTiers(first.admin, "PKR", [
      { name: "Flat", minAmount: "0", maxAmount: null, ratePercent: "2.5" },
    ]);
    expect(await commissionOf(first.orderId)).toMatchObject({ ratePercent: "4.00", estimatedAmount: "19870.82" });
    const second = await pkrOrder({ ...PKR_MID, admin: first.admin });
    expect(await commissionOf(second.orderId)).toMatchObject({ ratePercent: "2.50", estimatedAmount: "12419.26" });
    // The old rules are kept as history, ended, not deleted.
    expect(await CommissionRule.countDocuments({ currency: "PKR", active: false, effectiveTo: { $ne: null } })).toBe(3);
    expect(await AuditLog.countDocuments({ action: "COMMISSION_RULES_REPLACED" })).toBe(1);
  });

  it("rejects overlapping, gapped or invalid tier sets and non-admins", async () => {
    const { admin, brand, factory } = await pkrOrder({});
    await expect(replaceCommissionTiers(admin, "PKR", [
      { minAmount: "0", maxAmount: "300000", ratePercent: "5" },
      { minAmount: "200000", maxAmount: null, ratePercent: "4" },
    ])).rejects.toMatchObject({ code: "INVALID" });
    await expect(replaceCommissionTiers(admin, "PKR", [
      { minAmount: "0", maxAmount: "100000", ratePercent: "5" },
      { minAmount: "200000", maxAmount: null, ratePercent: "4" },
    ])).rejects.toThrow(/gap/);
    await expect(replaceCommissionTiers(admin, "PKR", [{ minAmount: "0", maxAmount: null, ratePercent: "101" }])).rejects.toMatchObject({ code: "INVALID" });
    await expect(replaceCommissionTiers(brand, "PKR", [{ minAmount: "0", maxAmount: null, ratePercent: "5" }])).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(replaceCommissionTiers(factory, "PKR", [{ minAmount: "0", maxAmount: null, ratePercent: "5" }])).rejects.toMatchObject({ code: "FORBIDDEN" });
    const rules = await listCommissionRules(admin);
    expect(rules.currencies.PKR).toHaveLength(3);
  });

  it("backfills orders confirmed before commission existed, idempotently", async () => {
    const { orderId } = await pkrOrder();
    await Commission.deleteMany({});
    expect(await backfillCommissions()).toBe(1);
    expect(await backfillCommissions()).toBe(0);
    expect(await commissionOf(orderId)).toMatchObject({ estimatedAmount: "19870.82", status: "ESTIMATED" });
  });
});

describe("recognition from verified payments", () => {
  it("recognizes commission proportionally to provider-confirmed payments, once per event", async () => {
    const { brand, orderId, pms } = await pkrOrder();
    const txn = await chargeFor(brand, pms[0].id);
    // The checkout page redirect alone changes nothing: only the verified webhook does.
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).status).toBe("PROCESSING");
    expect((await commissionOf(orderId)).recognizedAmount).toBe("0.00");
    const ev = event("payment.succeeded", txn);
    await processPaymentWebhook("sandbox", ev.body, ev.signature);
    expect(await processPaymentWebhook("sandbox", ev.body, ev.signature)).toEqual({ status: "duplicate" });
    // The same outcome under a new event id is also applied only once.
    const again = event("payment.succeeded", txn);
    expect(await processPaymentWebhook("sandbox", again.body, again.signature)).toMatchObject({ status: "ignored" });
    expect(await commissionOf(orderId)).toMatchObject({ recognizedAmount: "5961.25", status: "PARTIALLY_RECOGNIZED" });
    expect(await LedgerEntry.countDocuments({ orderId, entryType: "PAYMENT_RECEIVED" })).toBe(1);
    expect(await LedgerEntry.countDocuments({ orderId, entryType: "COMMISSION_RECOGNIZED", amount: "5961.25" })).toBe(1);

    await pay(brand, pms[1].id);
    await pay(brand, pms[2].id);
    expect(await commissionOf(orderId)).toMatchObject({ recognizedAmount: "19870.82", status: "RECOGNIZED" });
  });

  it("recognizes nothing until fully paid under the ON_FULL_PAYMENT policy", async () => {
    const admin = await makeAdmin();
    await updateCommissionSettings(admin, { basis: "ORDER_TOTAL", recognition: "ON_FULL_PAYMENT" });
    const { brand, orderId, pms } = await pkrOrder({ ...PKR_MID, admin });
    await pay(brand, pms[0].id);
    await pay(brand, pms[1].id);
    expect((await commissionOf(orderId)).recognizedAmount).toBe("0.00");
    await pay(brand, pms[2].id);
    expect((await commissionOf(orderId)).recognizedAmount).toBe("19870.82");
  });

  it("charges commission on the amount excluding tax and logistics when configured", async () => {
    const admin = await makeAdmin();
    await updateCommissionSettings(admin, { basis: "EXCLUDING_TAX_AND_LOGISTICS", recognition: "PROPORTIONAL" });
    const { orderId } = await pkrOrder({ ...PKR_MID, admin });
    // 496,770.50 − 350.50 logistics − 0 tax = 496,420.00 → 4% = 19,856.80
    expect(await commissionOf(orderId)).toMatchObject({ baseAmount: "496420.00", estimatedAmount: "19856.80" });
  });

  it("rejects amount and currency mismatches, bad signatures and unknown references", async () => {
    const { brand, orderId, pms } = await pkrOrder();
    const txn = await chargeFor(brand, pms[0].id);
    const wrongAmount = buildSandboxEvent("payment.succeeded", { providerRef: txn.providerRef, amount: "1.00", currency: "PKR" });
    await expect(processPaymentWebhook("sandbox", wrongAmount.body, wrongAmount.signature)).rejects.toThrow(/mismatch/);
    const wrongCurrency = buildSandboxEvent("payment.succeeded", { providerRef: txn.providerRef, amount: txn.amount, currency: "USD" });
    await expect(processPaymentWebhook("sandbox", wrongCurrency.body, wrongCurrency.signature)).rejects.toThrow(/mismatch/);
    const ok = event("payment.succeeded", txn);
    await expect(processPaymentWebhook("sandbox", ok.body, "t=1,v1=00")).rejects.toThrow(/rejected/);
    const unknown = buildSandboxEvent("payment.succeeded", { providerRef: "sbx_pay_unknown", amount: "10.00", currency: "PKR" });
    expect(await processPaymentWebhook("sandbox", unknown.body, unknown.signature)).toMatchObject({ status: "ignored" });
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).status).toBe("PROCESSING");
    expect((await commissionOf(orderId)).recognizedAmount).toBe("0.00");
    expect(await LedgerEntry.countDocuments({ entryType: "PAYMENT_RECEIVED" })).toBe(0);
  });

  it("records failed payments in the ledger without recognizing commission", async () => {
    const { brand, orderId, pms } = await pkrOrder();
    const txn = await chargeFor(brand, pms[0].id);
    const failed = event("payment.failed", txn, { reason: "Card declined" });
    await processPaymentWebhook("sandbox", failed.body, failed.signature);
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).status).toBe("FAILED");
    expect(await LedgerEntry.countDocuments({ orderId, entryType: "PAYMENT_FAILED" })).toBe(1);
    expect((await commissionOf(orderId)).recognizedAmount).toBe("0.00");
  });

  it("refuses to start a payment for another brand's milestone or an unknown one", async () => {
    const { pms, factory } = await pkrOrder();
    const other = await pkrOrder();
    await expect(startPayment(other.brand, pms[0].id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(startPayment(factory, pms[0].id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(startPayment(other.brand, "000000000000000000000000")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(startPayment(other.brand, "not-an-id")).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("refunds", () => {
  it("refunds part of a milestone and reverses the matching commission", async () => {
    const { brand, admin, orderId, pms } = await pkrOrder();
    await pay(brand, pms[0].id);
    const { txn } = await refund(admin, pms[0].id, "50000");
    expect(await LedgerEntry.countDocuments({ entryType: "REFUND_INITIATED", amount: "50000.00" })).toBe(1);
    // Nothing changes until the provider confirms the refund.
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).status).toBe("PAID");
    const ev = event("refund.succeeded", txn);
    await processPaymentWebhook("sandbox", ev.body, ev.signature);
    const again = event("refund.succeeded", txn);
    expect(await processPaymentWebhook("sandbox", again.body, again.signature)).toMatchObject({ status: "ignored" });
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).toJSON()).toMatchObject({ status: "PARTIALLY_REFUNDED", refundedAmount: "50000.00" });
    expect(await commissionOf(orderId)).toMatchObject({ recognizedAmount: "3961.25", reversedAmount: "2000.00" });
    expect(await LedgerEntry.countDocuments({ entryType: "REFUND_COMPLETED" })).toBe(1);
    expect(await LedgerEntry.countDocuments({ entryType: "COMMISSION_REVERSED", amount: "2000.00" })).toBe(1);

    // The rest can still be refunded, but not more than was captured.
    await expect(requestRefund(admin, pms[0].id, "Too much", "99031.16")).rejects.toMatchObject({ code: "INVALID" });
    await expect(requestRefund(admin, pms[0].id, "Zero", "0")).rejects.toMatchObject({ code: "INVALID" });
    const rest = await refund(admin, pms[0].id);
    expect(rest.r.amount).toBe("99031.15");
    const ev2 = event("refund.succeeded", rest.txn);
    await processPaymentWebhook("sandbox", ev2.body, ev2.signature);
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).toJSON()).toMatchObject({ status: "REFUNDED", refundedAmount: "149031.15" });
    expect(await commissionOf(orderId)).toMatchObject({ recognizedAmount: "0.00", reversedAmount: "5961.25", status: "REVERSED" });
    await expect(requestRefund(admin, pms[0].id, "Again please")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("keeps the payment paid when the provider reports a failed refund", async () => {
    const { brand, admin, orderId, pms } = await pkrOrder();
    await pay(brand, pms[0].id);
    const { txn } = await refund(admin, pms[0].id);
    await expect(requestRefund(admin, pms[0].id, "Second refund")).rejects.toThrow(/already in progress/);
    const failed = event("refund.failed", txn, { reason: "Card account closed" });
    await processPaymentWebhook("sandbox", failed.body, failed.signature);
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).toJSON()).toMatchObject({ status: "PAID", refundedAmount: "0.00" });
    expect((await PaymentTransaction.findById(txn.id).orFail()).toJSON()).toMatchObject({ status: "FAILED", needsReview: true });
    expect(await LedgerEntry.countDocuments({ entryType: "REFUND_FAILED" })).toBe(1);
    expect((await commissionOf(orderId)).recognizedAmount).toBe("5961.25");
    expect(await Notification.countDocuments({ userId: admin.id, title: "Refund failed" })).toBe(1);
    // A late success for a refund the provider already failed is ignored.
    const late = event("refund.succeeded", txn);
    expect(await processPaymentWebhook("sandbox", late.body, late.signature)).toMatchObject({ status: "ignored" });
  });

  it("only lets administrators refund", async () => {
    const { brand, factory, pms } = await pkrOrder();
    await pay(brand, pms[0].id);
    await expect(requestRefund(brand, pms[0].id, "I want my money")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(requestRefund(factory, pms[0].id, "Refund it")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("manual settlements", () => {
  async function recognized() {
    const ctx = await pkrOrder();
    for (const pm of ctx.pms) await pay(ctx.brand, pm.id);
    return { ...ctx, commission: await commissionOf(ctx.orderId) };
  }
  const SETTLEMENT = { amount: "10000.00", method: "BANK_TRANSFER", reference: "HBL-TRX-1001", settledOn: new Date("2026-12-01"), notes: "First instalment" };

  it("counts a settlement as collected only after approval, and never twice", async () => {
    const { admin, factory, commission, orderId } = await recognized();
    const st = await recordSettlement(admin, commission.id, SETTLEMENT);
    expect((await commissionOf(orderId)).collectedAmount).toBe("0.00");
    await expect(recordSettlement(admin, commission.id, { ...SETTLEMENT, amount: "1.00" })).rejects.toMatchObject({ code: "CONFLICT" });
    await decideSettlement(admin, st.id, "APPROVED", null);
    await expect(decideSettlement(admin, st.id, "APPROVED", null)).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await commissionOf(orderId)).toMatchObject({ collectedAmount: "10000.00", status: "PARTIALLY_COLLECTED" });
    expect(await LedgerEntry.countDocuments({ entryType: "SETTLEMENT_RECORDED" })).toBe(1);
    expect(await LedgerEntry.countDocuments({ entryType: "COMMISSION_COLLECTED", amount: "10000.00" })).toBe(1);
    expect(await Notification.countDocuments({ userId: factory.id, title: "Commission payment confirmed" })).toBe(1);
    expect(await AuditLog.countDocuments({ action: { $in: ["COMMISSION_SETTLEMENT_RECORDED", "COMMISSION_SETTLEMENT_APPROVED"] } })).toBe(2);

    // More than the outstanding balance is refused; the exact remainder completes it.
    await expect(recordSettlement(admin, commission.id, { ...SETTLEMENT, reference: "HBL-2", amount: "9870.83" })).rejects.toMatchObject({ code: "INVALID" });
    const rest = await recordSettlement(admin, commission.id, { ...SETTLEMENT, reference: "HBL-2", amount: "9870.82" });
    await decideSettlement(admin, rest.id, "APPROVED", null);
    expect(await commissionOf(orderId)).toMatchObject({ collectedAmount: "19870.82", status: "COLLECTED" });
  });

  it("requires a reason to reject and leaves collected unchanged", async () => {
    const { admin, commission, orderId } = await recognized();
    const st = await recordSettlement(admin, commission.id, SETTLEMENT);
    await expect(decideSettlement(admin, st.id, "REJECTED", "")).rejects.toMatchObject({ code: "INVALID" });
    await decideSettlement(admin, st.id, "REJECTED", "No matching bank credit found.");
    expect((await commissionOf(orderId)).collectedAmount).toBe("0.00");
    expect((await CommissionSettlement.findById(st.id).orFail()).status).toBe("REJECTED");
    expect(await LedgerEntry.countDocuments({ entryType: "SETTLEMENT_REJECTED" })).toBe(1);
  });

  it("only lets administrators record or decide settlements", async () => {
    const { admin, brand, factory, commission } = await recognized();
    await expect(recordSettlement(factory, commission.id, SETTLEMENT)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(recordSettlement(brand, commission.id, SETTLEMENT)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const st = await recordSettlement(admin, commission.id, SETTLEMENT);
    await expect(decideSettlement(factory, st.id, "APPROVED", null)).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("refuses settlements for unearned commission", async () => {
    const { admin, orderId } = await pkrOrder();
    const c = await commissionOf(orderId);
    await expect(recordSettlement(admin, c.id, SETTLEMENT)).rejects.toMatchObject({ code: "INVALID" });
  });
});

describe("ledger", () => {
  it("is append-only: entries cannot be edited or removed one by one", async () => {
    const { brand, pms } = await pkrOrder();
    await pay(brand, pms[0].id);
    const entry = await LedgerEntry.findOne({ entryType: "PAYMENT_RECEIVED" }).orFail();
    await expect(LedgerEntry.updateOne({ _id: entry._id }, { $set: { amount: "1.00" } })).rejects.toThrow(/append-only/);
    await expect(LedgerEntry.deleteOne({ _id: entry._id })).rejects.toThrow(/append-only/);
    entry.amount = "1.00";
    await expect(entry.save()).rejects.toThrow(/append-only/);
    expect((await LedgerEntry.findById(entry._id).orFail()).amount.toString()).toBe("149031.15");
  });

  it("lists entries with filters for administrators only", async () => {
    const { brand, admin, factory, pms } = await pkrOrder();
    await pay(brand, pms[0].id);
    const all = await listLedger(admin, {});
    expect(all.total).toBe(3);
    expect(all.items.map((i) => i.entryType).sort()).toEqual(["COMMISSION_ESTIMATED", "COMMISSION_RECOGNIZED", "PAYMENT_RECEIVED"]);
    expect((await listLedger(admin, { type: "PAYMENT_RECEIVED" })).total).toBe(1);
    expect((await listLedger(admin, { currency: "USD" })).total).toBe(0);
    await expect(listLedger(factory, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("finance overview", () => {
  it("totals per currency without mixing currencies", async () => {
    const pkr = await pkrOrder();
    await pay(pkr.brand, pkr.pms[0].id);
    const usd = await pkrOrder({ admin: pkr.admin });
    await chargeFor(usd.brand, usd.pms[0].id);
    const o = await financeOverview(pkr.admin, {});
    const byCur = Object.fromEntries(o.currencies.map((c) => [c.currency, c]));
    expect(byCur.PKR).toMatchObject({ gmv: "496770.50", paymentsSucceeded: "149031.15", commissionPotential: "19870.82", commissionRecognized: "5961.25", commissionOutstanding: "5961.25" });
    expect(byCur.USD).toMatchObject({ gmv: "3320.50", paymentsPending: "996.15", paymentsPendingCount: 1, commissionPotential: "0.00" });
    expect(o.queues.noRule).toBe(1);
    expect((await financeOverview(pkr.admin, { currency: "USD" })).currencies.map((c) => c.currency)).toEqual(["USD"]);
    expect((await financeOverview(pkr.admin, { manufacturerId: pkr.factory.id })).currencies.map((c) => c.currency)).toEqual(["PKR"]);
    await expect(financeOverview(pkr.brand, {})).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("reconciliation", () => {
  it("expires a stale checkout but still applies a late verified success", async () => {
    const { brand, admin, orderId, pms } = await pkrOrder();
    const txn = await chargeFor(brand, pms[0].id);
    await expect(expireStaleCheckout(admin, txn.id)).rejects.toThrow(/minutes old/);
    await backdate(txn.id);
    await expect(expireStaleCheckout(brand, txn.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expireStaleCheckout(admin, txn.id);
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).status).toBe("FAILED");
    expect((await PaymentTransaction.findById(txn.id).orFail()).reconciledAt).toBeInstanceOf(Date);
    const late = event("payment.succeeded", txn);
    await processPaymentWebhook("sandbox", late.body, late.signature);
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).status).toBe("PAID");
    expect((await commissionOf(orderId)).recognizedAmount).toBe("5961.25");
  });

  it("flags a second confirmed charge for an already-paid milestone instead of counting it twice", async () => {
    const { brand, admin, orderId, pms } = await pkrOrder();
    const first = await chargeFor(brand, pms[0].id);
    await backdate(first.id);
    await expireStaleCheckout(admin, first.id);
    await pay(brand, pms[0].id);
    const late = event("payment.succeeded", first);
    expect(await processPaymentWebhook("sandbox", late.body, late.signature)).toMatchObject({ status: "processed", detail: /Duplicate/ });
    expect((await PaymentTransaction.findById(first.id).orFail()).needsReview).toBe(true);
    expect((await commissionOf(orderId)).recognizedAmount).toBe("5961.25");
    expect(await Notification.countDocuments({ userId: admin.id, title: "Duplicate payment needs review" })).toBe(1);
  });
});

describe("featured listings", () => {
  it("activates only after a verified payment and extends a running listing", async () => {
    const admin = await makeAdmin();
    const factory = await makeFactory(admin);
    const url = await startFeaturedPurchase(factory);
    expect(url).toMatch(/^\/sandbox-checkout\/sbx_pay_/);
    const listing = await FeaturedListing.findOne({ manufacturerId: factory.id }).orFail();
    expect(listing.status).toBe("PENDING_PAYMENT");
    const txn = (await PaymentTransaction.findOne({ featuredListingId: listing._id }).orFail()).toJSON();
    expect(txn).toMatchObject({ purpose: "FEATURED_LISTING", amount: "2000.00", currency: "PKR" });
    expect((await activeFeaturedIds()).has(factory.id)).toBe(false);
    const checkout = await getCheckout(factory, txn.providerRef);
    expect(checkout.returnTo).toBe("/commission?payment=returned");
    const ev = event("payment.succeeded", txn);
    await processPaymentWebhook("sandbox", ev.body, ev.signature);
    await processPaymentWebhook("sandbox", ev.body, ev.signature);
    const active = await FeaturedListing.findById(listing._id).orFail();
    expect(active.status).toBe("ACTIVE");
    expect((await activeFeaturedIds()).has(factory.id)).toBe(true);
    expect(await LedgerEntry.countDocuments({ entryType: "FEATURED_PAYMENT_RECEIVED", amount: "2000.00" })).toBe(1);

    // A renewal bought early starts when the current one ends.
    await updateFeaturedSettings(admin, { priceAmount: "2500", currency: "PKR", durationDays: 30 });
    await startFeaturedPurchase(factory);
    const renewal = await FeaturedListing.findOne({ manufacturerId: factory.id, status: "PENDING_PAYMENT" }).orFail();
    const rtxn = (await PaymentTransaction.findOne({ featuredListingId: renewal._id }).orFail()).toJSON();
    expect(rtxn.amount).toBe("2500.00");
    const ev2 = event("payment.succeeded", rtxn);
    await processPaymentWebhook("sandbox", ev2.body, ev2.signature);
    const renewed = await FeaturedListing.findById(renewal._id).orFail();
    expect(renewed.startsAt.getTime()).toBe(active.endsAt.getTime());
  });

  it("does not activate on a failed payment and is only for manufacturers", async () => {
    const admin = await makeAdmin();
    const factory = await makeFactory(admin);
    await startFeaturedPurchase(factory);
    const txn = (await PaymentTransaction.findOne({ purpose: "FEATURED_LISTING" }).orFail()).toJSON();
    const failed = event("payment.failed", txn, { reason: "Declined" });
    await processPaymentWebhook("sandbox", failed.body, failed.signature);
    expect((await FeaturedListing.findOne({ manufacturerId: factory.id }).orFail()).status).toBe("FAILED");
    await expect(startFeaturedPurchase(admin)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const other = await makeFactory(admin);
    await expect(getCheckout(other, txn.providerRef)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("provider abstraction", () => {
  it("refuses unverified real gateways instead of guessing their API", async () => {
    const safepay = getPaymentProvider("safepay");
    await expect(safepay.createCheckout({ amount: "1.00", currency: "PKR", description: "x" })).rejects.toThrow(/official documentation/);
    expect(() => safepay.verifyWebhook("{}", "sig")).toThrow(/not been implemented/);
    expect(() => getPaymentProvider("stripe")).toThrow(/not implemented/);
  });
});

describe("HTTP authorization", () => {
  it("keeps finance endpoints for administrators and statements private to each manufacturer", async () => {
    const a = await pkrOrder();
    const b = await pkrOrder({ ...PKR_MID, admin: a.admin });
    await pay(a.brand, a.pms[0].id);
    const adminCookie = await sessionCookie(a.admin.id);
    const factoryA = await sessionCookie(a.factory.id);
    const factoryB = await sessionCookie(b.factory.id);
    const brandA = await sessionCookie(a.brand.id);

    for (const path of ["/api/admin/finance", "/api/admin/finance/ledger", "/api/admin/finance/commissions", "/api/admin/finance/rules", "/api/admin/finance/featured"]) {
      expect((await get(path, factoryA)).status).toBe(403);
      expect((await get(path, brandA)).status).toBe(403);
      expect((await get(path, adminCookie)).status).toBe(200);
    }
    expect((await post("/api/admin/finance/rules", factoryA).send({ currency: "PKR", tiers: [{ minAmount: "0", ratePercent: "1" }] })).status).toBe(403);
    const commissionA = await commissionOf(a.orderId);
    const settle = { amount: "100.00", method: "BANK_TRANSFER", reference: "R-1", settledOn: "2026-12-01" };
    expect((await post(`/api/admin/finance/commissions/${commissionA.id}/settlements`, factoryA).send(settle)).status).toBe(403);
    expect((await post(`/api/admin/finance/commissions/${commissionA.id}/settlements`, adminCookie).send({ ...settle, settledOn: "2999-01-01" })).status).toBe(400);
    expect((await post(`/api/admin/finance/commissions/${commissionA.id}/settlements`, adminCookie).send(settle)).status).toBe(200);

    // Each manufacturer sees only their own statement.
    const mineA = await get("/api/commission", factoryA);
    expect(mineA.status).toBe(200);
    expect(mineA.body.items.map((i) => i.orderId)).toEqual([a.orderId]);
    expect(mineA.body.items[0]).toMatchObject({ ratePercent: "4.00", estimatedAmount: "19870.82", recognizedAmount: "5961.25", outstandingAmount: "5961.25" });
    expect(mineA.body.totals).toEqual([expect.objectContaining({ currency: "PKR", recognized: "5961.25" })]);
    expect(mineA.body.featured.settings).toMatchObject({ priceAmount: "2000.00", currency: "PKR" });
    const mineB = await get("/api/commission", factoryB);
    expect(mineB.body.items.map((i) => i.orderId)).toEqual([b.orderId]);
    expect((await get("/api/commission", brandA)).status).toBe(403);
    expect((await get("/api/commission", adminCookie)).status).toBe(403);

    // No secrets or raw provider payloads in finance responses.
    const overview = await get("/api/admin/finance", adminCookie);
    const text = JSON.stringify(overview.body) + JSON.stringify((await get("/api/admin/finance/ledger", adminCookie)).body) + JSON.stringify(mineA.body);
    expect(text).not.toContain(process.env.PAYMENT_SANDBOX_SECRET);
    expect(text).not.toMatch(/signature|secret/i);
  });

  it("issues a partial refund over HTTP and validates the amount", async () => {
    const { brand, admin, pms } = await pkrOrder();
    await pay(brand, pms[0].id);
    const adminCookie = await sessionCookie(admin.id);
    const tooMuch = await post(`/api/admin/payments/milestones/${pms[0].id}/refund`, adminCookie).send({ reason: "Agreed partial cancellation", amount: "999999" });
    expect(tooMuch.status).toBe(400);
    const bad = await post(`/api/admin/payments/milestones/${pms[0].id}/refund`, adminCookie).send({ reason: "Agreed partial cancellation", amount: "12.345" });
    expect(bad.status).toBe(400);
    const res = await post(`/api/admin/payments/milestones/${pms[0].id}/refund`, adminCookie).send({ reason: "Agreed partial cancellation", amount: "1000.00" });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/PKR 1000\.00/);
    // The sandbox delivers the refund webhook straight away.
    expect((await PaymentMilestone.findById(pms[0].id).orFail()).toJSON()).toMatchObject({ status: "PARTIALLY_REFUNDED", refundedAmount: "1000.00" });
  });

  it("lets a manufacturer buy a featured listing through the sandbox checkout", async () => {
    const admin = await makeAdmin();
    const factory = await makeFactory(admin);
    const cookie = await sessionCookie(factory.id);
    const start = await post("/api/commission/featured/checkout", cookie);
    expect(start.status).toBe(200);
    const ref = start.body.redirectTo.split("/").pop();
    expect((await get(`/api/sandbox-checkout/${ref}`, cookie)).body.txn).toMatchObject({ title: "Featured listing · 30 days", amount: "2000.00" });
    const done = await post(`/api/sandbox-checkout/${ref}`, cookie).send({ outcome: "success" });
    expect(done.body.redirectTo).toBe("/commission?payment=returned");
    expect((await FeaturedListing.findOne({ manufacturerId: factory.id }).orFail()).status).toBe("ACTIVE");
    const commissions = await adminCommissions(admin, {});
    expect(commissions.items).toEqual([]);
    expect((await manufacturerCommissions(factory, {})).items).toEqual([]);
  });
});
