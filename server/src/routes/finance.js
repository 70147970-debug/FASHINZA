/**
 * Administrator finance API (mounted at /api/admin/finance): overview, ledger, commission statements, manual
 * settlements, commission rules and settings, featured listings and payment reconciliation (docs/payments.md §8).
 */
import { Router } from "express";
import { CommissionStatus, FeaturedListingStatus } from "@fashinza/shared/enums.js";
import { reasonSchema } from "@fashinza/shared/validation/operations.js";
import {
  commissionSettingsSchema,
  commissionTiersSchema,
  featuredSettingsSchema,
  settlementDecisionSchema,
  settlementSchema,
} from "@fashinza/shared/validation/finance.js";
import { invalid } from "../lib/errors.js";
import { ok, readForm, validateForm } from "../lib/form.js";
import { oneOf, pageParam, queryString } from "../lib/query.js";
import { requireUser } from "../middleware/auth.js";
import {
  adminCommissions,
  decideSettlement,
  listCommissionRules,
  recordSettlement,
  replaceCommissionTiers,
  updateCommissionSettings,
  updateFeaturedSettings,
} from "../services/commission.js";
import { adminFeatured, cancelFeatured } from "../services/featured.js";
import { financeOverview, listLedger } from "../services/finance.js";
import { expireStaleCheckout, resolveTransactionReview } from "../services/payments.js";

const router = Router();
const admin = requireUser(["ADMIN"]);

const filters = (req) => ({
  from: queryString(req, "from") || undefined,
  to: queryString(req, "to") || undefined,
  currency: queryString(req, "currency") || undefined,
  provider: queryString(req, "provider") || undefined,
  manufacturerId: queryString(req, "manufacturerId") || undefined,
  brandId: queryString(req, "brandId") || undefined,
});

router.get("/", admin, async (req, res) => {
  res.json(await financeOverview(req.actor, filters(req)));
});

router.get("/ledger", admin, async (req, res) => {
  res.json(await listLedger(req.actor, { ...filters(req), type: queryString(req, "type") || undefined, page: pageParam(req) }));
});

// ───────────── commissions and settlements ─────────────

router.get("/commissions", admin, async (req, res) => {
  res.json(
    await adminCommissions(req.actor, {
      status: oneOf(CommissionStatus, queryString(req, "status")),
      currency: queryString(req, "currency") || undefined,
      manufacturerId: queryString(req, "manufacturerId") || undefined,
      q: queryString(req, "q") || undefined,
      page: pageParam(req),
    }),
  );
});

router.post("/commissions/:id/settlements", admin, async (req, res) => {
  const data = validateForm(settlementSchema, readForm(req));
  await recordSettlement(req.actor, req.params.id, data);
  ok(res, { message: "Settlement recorded. It counts as collected once an administrator approves it." });
});

router.post("/settlements/:id/decision", admin, async (req, res) => {
  const data = validateForm(settlementDecisionSchema, readForm(req));
  await decideSettlement(req.actor, req.params.id, data.decision, data.note);
  ok(res, { message: data.decision === "APPROVED" ? "Settlement approved and added to collected commission." : "Settlement rejected." });
});

// ───────────── rules and settings ─────────────

router.get("/rules", admin, async (req, res) => {
  res.json(await listCommissionRules(req.actor));
});

router.post("/rules", admin, async (req, res) => {
  const form = readForm(req);
  let tiers = form.tiers;
  if (typeof tiers === "string") {
    try {
      tiers = JSON.parse(tiers);
    } catch {
      throw invalid("The tiers could not be read.");
    }
  }
  const data = validateForm(commissionTiersSchema, { currency: form.currency, tiers });
  await replaceCommissionTiers(req.actor, data.currency, data.tiers);
  ok(res, { message: `${data.currency} commission tiers saved. They apply to orders confirmed from now on.` });
});

router.post("/settings/commission", admin, async (req, res) => {
  const data = validateForm(commissionSettingsSchema, readForm(req));
  await updateCommissionSettings(req.actor, data);
  ok(res, { message: "Commission settings saved. They apply to orders confirmed from now on." });
});

router.post("/settings/featured", admin, async (req, res) => {
  const data = validateForm(featuredSettingsSchema, readForm(req));
  await updateFeaturedSettings(req.actor, data);
  ok(res, { message: "Featured listing price saved. It applies to new purchases." });
});

// ───────────── featured listings ─────────────

router.get("/featured", admin, async (req, res) => {
  res.json(await adminFeatured(req.actor, { state: oneOf([...FeaturedListingStatus, "EXPIRED"], queryString(req, "state")), page: pageParam(req) }));
});

router.post("/featured/:id/cancel", admin, async (req, res) => {
  const { reason } = validateForm(reasonSchema, { reason: readForm(req).reason ?? null });
  await cancelFeatured(req.actor, req.params.id, reason);
  ok(res, { message: "Featured listing cancelled and the factory notified." });
});

// ───────────── reconciliation ─────────────

router.post("/checkouts/:id/expire", admin, async (req, res) => {
  await expireStaleCheckout(req.actor, req.params.id);
  ok(res, { message: "Checkout closed. The payment can be started again; a late provider confirmation is still applied." });
});

router.post("/transactions/:id/resolve", admin, async (req, res) => {
  const { reason } = validateForm(reasonSchema, { reason: readForm(req).reason ?? null });
  await resolveTransactionReview(req.actor, req.params.id, reason);
  ok(res, { message: "Marked as reviewed." });
});

export default router;
