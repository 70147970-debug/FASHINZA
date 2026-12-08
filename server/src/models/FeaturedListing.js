import { FeaturedListingStatus } from "@fashinza/shared/enums.js";
import { BOTH, decimal, enumOf, int, makeSchema, model, optDate, optRef, ref, str } from "./_schema.js";

/**
 * Paid, clearly labelled "Featured (sponsored)" placement for a manufacturer. It says nothing about verification or
 * quality. Activated only by a verified provider payment; an ACTIVE listing past endsAt counts as expired.
 */
const schema = makeSchema(
  {
    manufacturerId: ref("User"),
    status: enumOf(FeaturedListingStatus, "PENDING_PAYMENT"),
    priceAmount: decimal(2, { required: true }),
    currency: str(),
    durationDays: int(),
    startsAt: optDate(),
    endsAt: optDate(),
    paymentTransactionId: optRef("PaymentTransaction"),
    purchasedById: ref("User"),
    expiryNotifiedAt: optDate(),
  },
  { collection: "featured_listing", timestamps: BOTH },
);
schema.index({ manufacturerId: 1, createdAt: -1 });
schema.index({ status: 1, endsAt: 1 });

export const FeaturedListing = model("FeaturedListing", schema);
export default FeaturedListing;
