import { SettlementMethod, SettlementStatus } from "@fashinza/shared/enums.js";
import { BOTH, date, decimal, enumOf, makeSchema, model, optDate, optRef, optStr, ref, str } from "./_schema.js";

/**
 * A manual (off-platform) commission settlement: an administrator records money the manufacturer paid Fashinza
 * outside the payment gateway, then an administrator approves it. Only approval counts it as collected.
 * One reference per commission (unique), so the same transfer cannot be recorded twice.
 */
const schema = makeSchema(
  {
    commissionId: ref("Commission"),
    manufacturerId: ref("User"),
    amount: decimal(2, { required: true }),
    currency: str(),
    method: enumOf(SettlementMethod),
    reference: str(),
    settledOn: date(),
    notes: optStr(),
    evidence: optStr(),
    status: enumOf(SettlementStatus, "PENDING_APPROVAL"),
    recordedById: ref("User"),
    decidedById: optRef("User"),
    decidedAt: optDate(),
    decisionNote: optStr(),
  },
  { collection: "commission_settlement", timestamps: BOTH },
);
schema.index({ commissionId: 1, reference: 1 }, { unique: true });
schema.index({ status: 1, createdAt: 1 });

export const CommissionSettlement = model("CommissionSettlement", schema);
export default CommissionSettlement;
