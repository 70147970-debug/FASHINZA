import { BOTH, bool, date, decimal, makeSchema, model, optDate, optRef, str } from "./_schema.js";

/**
 * One commission tier for one currency (shared/src/commission.js). Rules are never edited in place: saving a new
 * tier set ends the current rules (effectiveTo = now, active = false) and adds new ones from now on, so the history
 * of rates stays visible. Orders keep a snapshot of the rule they were confirmed under.
 */
const schema = makeSchema(
  {
    name: str(),
    currency: str(),
    minAmount: decimal(2, { required: true }),
    maxAmount: decimal(2), // null = open-ended
    ratePercent: decimal(2, { required: true }),
    effectiveFrom: date(),
    effectiveTo: optDate(),
    active: bool(true),
    createdById: optRef("User"),
  },
  { collection: "commission_rule", timestamps: BOTH },
);
schema.index({ currency: 1, active: 1, minAmount: 1 });

export const CommissionRule = model("CommissionRule", schema);
export default CommissionRule;
