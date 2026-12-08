import { PaymentPurpose, TransactionStatus, TransactionType } from "@fashinza/shared/enums.js";
import { bool, BOTH, decimal, enumOf, makeSchema, model, optDate, optRef, optStr, str } from "./_schema.js";

/**
 * One provider charge or refund. A charge pays an order milestone (purpose MILESTONE) or a featured listing
 * (FEATURED_LISTING). Only a verified provider webhook moves it out of PENDING.
 */
const schema = makeSchema(
  {
    purpose: enumOf(PaymentPurpose, "MILESTONE"),
    paymentMilestoneId: optRef("PaymentMilestone"),
    featuredListingId: optRef("FeaturedListing"),
    provider: str(),
    providerRef: str(),
    type: enumOf(TransactionType),
    amount: decimal(2, { required: true }),
    currency: str(),
    status: enumOf(TransactionStatus, "PENDING"),
    failureReason: optStr(),
    initiatedById: optRef("User"),
    // A refund points at the charge it reverses.
    refundOfId: optRef("PaymentTransaction"),
    // Reconciliation: when an administrator closed a stale pending charge, and charges that need a human look
    // (for example a verified success that arrived after the milestone was already paid another way).
    reconciledAt: optDate(),
    reconciledById: optRef("User"),
    needsReview: bool(false),
    reviewNote: optStr(),
  },
  { collection: "payment_transaction", timestamps: BOTH },
);
schema.index({ providerRef: 1 }, { unique: true });
schema.index({ paymentMilestoneId: 1, createdAt: 1 });
schema.index({ type: 1, status: 1, createdAt: 1 });
schema.index({ featuredListingId: 1 });

export const PaymentTransaction = model("PaymentTransaction", schema);
export default PaymentTransaction;
