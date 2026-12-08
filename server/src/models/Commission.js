import { CommissionStatus } from "@fashinza/shared/enums.js";
import { BOTH, decimal, enumOf, makeSchema, model, optMixed, optStr, ref, str } from "./_schema.js";

/**
 * Commission on one order, created when the order is confirmed. The basis, rate and tier are snapshots: later rule
 * changes never alter them. Amounts are kept apart:
 *   estimatedAmount   commission on the whole order (what it will be once fully paid);
 *   recognizedAmount  earned so far against provider-confirmed payments (net of refunds);
 *   collectedAmount   actually received by Fashinza (approved settlements);
 *   reversedAmount    cumulative recognized commission reversed by refunds.
 * Outstanding (settlement due) = recognized − collected.
 */
const schema = makeSchema(
  {
    orderId: ref("Order"),
    manufacturerId: ref("User"),
    brandId: ref("User"),
    currency: str(),
    basis: str(),
    recognitionPolicy: str(),
    baseAmount: decimal(2, { required: true }),
    payableAmount: decimal(2, { required: true }),
    ratePercent: decimal(2),
    ruleSnapshot: optMixed(),
    estimatedAmount: decimal(2, { default: 0 }),
    recognizedAmount: decimal(2, { default: 0 }),
    collectedAmount: decimal(2, { default: 0 }),
    reversedAmount: decimal(2, { default: 0 }),
    status: enumOf(CommissionStatus, "ESTIMATED"),
    note: optStr(),
  },
  { collection: "commission", timestamps: BOTH },
);
schema.index({ orderId: 1 }, { unique: true });
schema.index({ manufacturerId: 1, createdAt: -1 });
schema.index({ status: 1 });

export const Commission = model("Commission", schema);
export default Commission;
