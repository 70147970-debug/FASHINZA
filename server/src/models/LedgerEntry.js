import { LedgerEntryType } from "@fashinza/shared/enums.js";
import { CREATED_ONLY, decimal, enumOf, makeSchema, model, optMixed, optRef, optStr, str } from "./_schema.js";

/**
 * Append-only financial ledger: payments, refunds, commission and settlements. Entries are never changed or deleted;
 * a correction is a new reversal or adjustment entry with a reason. `idempotencyKey` is unique, so a retried webhook
 * or a repeated request can never write the same entry twice.
 */
const schema = makeSchema(
  {
    entryType: enumOf(LedgerEntryType),
    amount: decimal(2, { required: true }),
    currency: str(),
    idempotencyKey: str(),
    orderId: optRef("Order"),
    commissionId: optRef("Commission"),
    paymentTransactionId: optRef("PaymentTransaction"),
    featuredListingId: optRef("FeaturedListing"),
    settlementId: optRef("CommissionSettlement"),
    manufacturerId: optRef("User"),
    brandId: optRef("User"),
    actorId: optRef("User"),
    provider: optStr(),
    reason: optStr(),
    metadata: optMixed(),
  },
  { collection: "ledger_entry", timestamps: CREATED_ONLY },
);
schema.index({ idempotencyKey: 1 }, { unique: true });
schema.index({ createdAt: -1, _id: -1 });
schema.index({ orderId: 1, createdAt: 1 });
schema.index({ manufacturerId: 1, createdAt: -1 });

// Append-only: refuse updates and single deletes through the model. (Bulk deleteMany stays available for the
// test suite's database reset; application code never calls it on the ledger.)
const refuse = function () {
  throw new Error("The financial ledger is append-only. Record a reversal or adjustment entry instead.");
};
schema.pre(["updateOne", "updateMany", "findOneAndUpdate", "replaceOne", "findOneAndReplace", "deleteOne", "findOneAndDelete"], refuse);
// Document-level changes too: re-saving a loaded entry or calling entry.deleteOne().
schema.pre("save", function () {
  if (!this.isNew) refuse();
});
schema.pre("deleteOne", { document: true, query: false }, refuse);

export const LedgerEntry = model("LedgerEntry", schema);
export default LedgerEntry;
