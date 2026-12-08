/**
 * Writes to the append-only financial ledger (models/LedgerEntry.js). Every entry has an idempotency key derived
 * from what caused it (e.g. `payment:<transaction id>`), so a retried webhook, a repeated request or a re-run of a
 * recalculation never records the same money twice. Call inside the transaction that makes the change.
 */
import { LedgerEntry } from "../models/LedgerEntry.js";
import { toObjectId } from "./ids.js";
import { money } from "./serialize.js";

const optId = (v) => (v == null ? null : toObjectId(v));

/**
 * @param {import("mongoose").ClientSession | null | undefined} session
 * @param {{ entryType: string, amount: unknown, currency: string, key: string, orderId?: unknown, commissionId?: unknown,
 *   paymentTransactionId?: unknown, featuredListingId?: unknown, settlementId?: unknown, manufacturerId?: unknown,
 *   brandId?: unknown, actorId?: unknown, provider?: string | null, reason?: string | null, metadata?: unknown }} e
 * @returns {Promise<boolean>} false when an entry with this key already exists
 */
export async function recordLedger(session, e) {
  // Checked first rather than relying on the unique index: inside a MongoDB transaction a duplicate-key error
  // aborts the whole transaction. The unique index still guards against two concurrent writers.
  if (await LedgerEntry.exists({ idempotencyKey: e.key }).session(session ?? null)) return false;
  await LedgerEntry.create(
    [
      {
        entryType: e.entryType,
        amount: money(e.amount, 2),
        currency: e.currency,
        idempotencyKey: e.key,
        orderId: optId(e.orderId),
        commissionId: optId(e.commissionId),
        paymentTransactionId: optId(e.paymentTransactionId),
        featuredListingId: optId(e.featuredListingId),
        settlementId: optId(e.settlementId),
        manufacturerId: optId(e.manufacturerId),
        brandId: optId(e.brandId),
        actorId: optId(e.actorId),
        provider: e.provider ?? null,
        reason: e.reason ?? null,
        metadata: e.metadata ?? null,
      },
    ],
    { session: session ?? undefined },
  );
  return true;
}
