/**
 * Featured (sponsored) manufacturer listings (docs/payments.md §7). A manufacturer pays a fixed monthly price through
 * the payment provider; only a verified provider webhook activates the listing. The placement is always labelled
 * "Featured (sponsored)" and never implies verification or better quality, and it does not change match scores.
 */
import { withTransaction } from "../db.js";
import { assertRole } from "../lib/access.js";
import { conflict, notFound } from "../lib/errors.js";
import { audit, notify, notifyAdmins } from "../lib/events.js";
import { idOf, toObjectId } from "../lib/ids.js";
import { recordLedger } from "../lib/ledger.js";
import { mapById, oneByRef } from "../lib/relations.js";
import { money, serialize } from "../lib/serialize.js";
import { FeaturedListing, ManufacturerProfile, PaymentTransaction, User } from "../models/index.js";
import { getPaymentProvider } from "../payments/provider.js";
import { getFeaturedSettings } from "./commission.js";

const DAY = 86400000;
const EXPIRY_NOTICE_DAYS = 5;

/** The derived state of a listing: an ACTIVE listing whose end date has passed counts as EXPIRED. */
export function featuredState(l, now = new Date()) {
  if (l.status === "ACTIVE" && l.endsAt && new Date(l.endsAt) <= now) return "EXPIRED";
  return l.status;
}

const out = (l) => ({ ...serialize(FeaturedListing, l), state: featuredState(l) });

/** Manufacturer starts buying (or extending) a featured listing. Returns the provider's checkout URL. */
export async function startFeaturedPurchase(actor, provider = getPaymentProvider()) {
  assertRole(actor, "MANUFACTURER");
  const profile = await ManufacturerProfile.findOne({ userId: toObjectId(actor.id) }, { businessName: 1 }).lean();
  if (!profile) throw conflict("Complete your factory profile before buying a featured listing.");
  const pending = await FeaturedListing.findOne({ manufacturerId: toObjectId(actor.id), status: "PENDING_PAYMENT" }).lean();
  if (pending) {
    const txn = await PaymentTransaction.findOne({ featuredListingId: pending._id, status: "PENDING" }).lean();
    if (txn) return provider.checkoutUrl(txn.providerRef);
  }
  const settings = await getFeaturedSettings();
  const amount = money(settings.priceAmount, 2);
  const checkout = await provider.createCheckout({ amount, currency: settings.currency, description: `Featured listing · ${settings.durationDays} days · ${profile.businessName}` });
  await withTransaction(async (session) => {
    // Any earlier unpaid attempt is closed so only one checkout is open at a time.
    await FeaturedListing.updateMany({ manufacturerId: toObjectId(actor.id), status: "PENDING_PAYMENT" }, { $set: { status: "CANCELLED" } }, { session });
    const [listing] = await FeaturedListing.create(
      [{ manufacturerId: toObjectId(actor.id), priceAmount: amount, currency: settings.currency, durationDays: settings.durationDays, purchasedById: toObjectId(actor.id) }],
      { session },
    );
    const [txn] = await PaymentTransaction.create(
      [{ purpose: "FEATURED_LISTING", featuredListingId: listing._id, provider: provider.name, providerRef: checkout.providerRef, type: "CHARGE", amount, currency: settings.currency, initiatedById: toObjectId(actor.id) }],
      { session },
    );
    await FeaturedListing.updateOne({ _id: listing._id }, { $set: { paymentTransactionId: txn._id } }, { session });
  });
  return checkout.checkoutUrl;
}

/**
 * Applies a verified provider outcome to a featured-listing charge (called from the webhook transaction).
 * Activation extends from the end of a listing that is still running, so buying early never loses days.
 */
export async function applyFeaturedPayment(session, txn, succeeded, reason) {
  const listing = await FeaturedListing.findById(txn.featuredListingId).session(session).lean();
  if (!listing) return { status: "ignored", detail: "Unknown featured listing." };
  if (!succeeded) {
    await FeaturedListing.updateOne({ _id: listing._id, status: "PENDING_PAYMENT" }, { $set: { status: "FAILED" } }, { session });
    await recordLedger(session, { entryType: "PAYMENT_FAILED", amount: money(txn.amount, 2), currency: txn.currency, key: `payment-failed:${idOf(txn._id)}`, paymentTransactionId: txn._id, featuredListingId: listing._id, manufacturerId: listing.manufacturerId, provider: txn.provider, reason: reason ?? "Payment declined" });
    await notify(session, listing.manufacturerId, "PAYMENT_UPDATE", "Featured listing payment failed", `Your featured listing payment did not go through: ${reason ?? "declined"}. You can try again.`, "/commission");
    return { status: "processed" };
  }
  const now = new Date();
  const running = await FeaturedListing.findOne({ manufacturerId: listing.manufacturerId, status: "ACTIVE", endsAt: { $gt: now }, _id: { $ne: listing._id } })
    .sort({ endsAt: -1 })
    .session(session)
    .lean();
  const startsAt = running ? new Date(running.endsAt) : now;
  const endsAt = new Date(startsAt.getTime() + listing.durationDays * DAY);
  await FeaturedListing.updateOne({ _id: listing._id }, { $set: { status: "ACTIVE", startsAt, endsAt } }, { session });
  await recordLedger(session, {
    entryType: "FEATURED_PAYMENT_RECEIVED",
    amount: money(txn.amount, 2),
    currency: txn.currency,
    key: `payment:${idOf(txn._id)}`,
    paymentTransactionId: txn._id,
    featuredListingId: listing._id,
    manufacturerId: listing.manufacturerId,
    provider: txn.provider,
    metadata: { startsAt, endsAt, durationDays: listing.durationDays },
  });
  await notify(session, listing.manufacturerId, "PAYMENT_UPDATE", "Featured listing active", `Payment received. Your factory is featured (sponsored) from ${startsAt.toDateString()} to ${endsAt.toDateString()}.`, "/commission");
  await notifyAdmins(session, "SYSTEM", "Featured listing purchased", `A factory bought a featured listing (${txn.currency} ${money(txn.amount, 2)}).`, "/admin/featured");
  return { status: "processed" };
}

/** Sends the "featured listing ends soon" notice once per listing (called when listings are read). */
async function sendExpiryNotices() {
  const soon = new Date(Date.now() + EXPIRY_NOTICE_DAYS * DAY);
  const ending = await FeaturedListing.find({ status: "ACTIVE", endsAt: { $gt: new Date(), $lte: soon }, expiryNotifiedAt: null }).limit(100).lean();
  for (const l of ending) {
    // A later listing already queued means it does not really end.
    if (await FeaturedListing.exists({ manufacturerId: l.manufacturerId, status: "ACTIVE", endsAt: { $gt: l.endsAt } })) {
      await FeaturedListing.updateOne({ _id: l._id }, { $set: { expiryNotifiedAt: new Date() } });
      continue;
    }
    await withTransaction(async (session) => {
      const moved = await FeaturedListing.updateOne({ _id: l._id, expiryNotifiedAt: null }, { $set: { expiryNotifiedAt: new Date() } }, { session });
      if (moved.modifiedCount) await notify(session, l.manufacturerId, "PAYMENT_UPDATE", "Featured listing ends soon", `Your featured listing ends on ${new Date(l.endsAt).toDateString()}. Renew it to stay featured.`, "/commission");
    });
  }
}

/** The manufacturer's own listings and the current price. */
export async function myFeatured(actor) {
  assertRole(actor, "MANUFACTURER");
  await sendExpiryNotices();
  const [rows, settings] = await Promise.all([
    FeaturedListing.find({ manufacturerId: toObjectId(actor.id), status: { $ne: "CANCELLED" } }).sort({ createdAt: -1, _id: -1 }).limit(12).lean(),
    getFeaturedSettings(),
  ]);
  const items = rows.map(out);
  const now = new Date();
  const activeUntil = rows.filter((r) => r.status === "ACTIVE" && r.endsAt && new Date(r.endsAt) > now).reduce((max, r) => (!max || r.endsAt > max ? r.endsAt : max), null);
  return { items, settings, activeUntil, provider: getPaymentProvider().name, isSandbox: getPaymentProvider().isSandbox };
}

/** Manufacturer user ids with a featured listing running right now. */
export async function activeFeaturedIds() {
  const now = new Date();
  const ids = await FeaturedListing.distinct("manufacturerId", { status: "ACTIVE", startsAt: { $lte: now }, endsAt: { $gt: now } });
  return new Set(ids.map((i) => idOf(i)));
}

/** Featured factories for the brand dashboard's labelled "Featured (sponsored)" section. */
export async function featuredFactories(limit = 6) {
  const ids = [...(await activeFeaturedIds())];
  if (!ids.length) return [];
  const profiles = await ManufacturerProfile.find(
    { userId: { $in: ids.map(toObjectId) }, verificationStatus: "VERIFIED" },
    { userId: 1, businessName: 1, city: 1, country: 1, categories: 1, minOrderQuantity: 1 },
  )
    .limit(limit)
    .lean();
  return profiles.map((p) => ({ id: idOf(p.userId), businessName: p.businessName, city: p.city ?? null, country: p.country ?? null, categories: (p.categories ?? []).slice(0, 3), minOrderQuantity: p.minOrderQuantity ?? null }));
}

/** All listings for administrators. */
export async function adminFeatured(actor, f = {}) {
  assertRole(actor, "ADMIN");
  await sendExpiryNotices();
  const pageSize = 25;
  const page = Math.max(1, f.page ?? 1);
  const now = new Date();
  /** @type {Record<string, unknown>} */
  let where = {};
  if (f.state === "ACTIVE") where = { status: "ACTIVE", endsAt: { $gt: now } };
  else if (f.state === "EXPIRED") where = { status: "ACTIVE", endsAt: { $lte: now } };
  else if (f.state) where = { status: f.state };
  const [rows, total, settings] = await Promise.all([
    FeaturedListing.find(where).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    FeaturedListing.countDocuments(where),
    getFeaturedSettings(),
  ]);
  const [profiles, users] = await Promise.all([
    oneByRef(ManufacturerProfile, "userId", rows.map((r) => r.manufacturerId), { userId: 1, businessName: 1 }),
    mapById(User, rows.map((r) => r.manufacturerId), { email: 1 }),
  ]);
  return {
    items: rows.map((r) => ({ ...out(r), manufacturer: { businessName: profiles.get(idOf(r.manufacturerId))?.businessName ?? null, email: users.get(idOf(r.manufacturerId))?.email ?? null } })),
    settings,
    page,
    pageSize,
    total,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** Administrator cancels a listing (for example after a complaint). It is not refunded automatically. */
export async function cancelFeatured(actor, listingId, reason) {
  assertRole(actor, "ADMIN");
  const id = toObjectId(listingId);
  await withTransaction(async (session) => {
    const l = id ? await FeaturedListing.findById(id).session(session).lean() : null;
    if (!l) throw notFound("Featured listing");
    const moved = await FeaturedListing.updateOne({ _id: l._id, status: { $in: ["ACTIVE", "PENDING_PAYMENT"] } }, { $set: { status: "CANCELLED" } }, { session });
    if (!moved.modifiedCount) throw conflict("Only an active or unpaid listing can be cancelled.");
    await audit(session, { actorId: actor.id, action: "FEATURED_LISTING_CANCELLED", targetType: "FeaturedListing", targetId: idOf(l._id), reason, metadata: { endsAt: l.endsAt } });
    await notify(session, l.manufacturerId, "PAYMENT_UPDATE", "Featured listing cancelled", `Fashinza cancelled your featured listing. Reason: ${reason}`, "/commission");
  });
}
