/**
 * Manufacturer commission statement and featured listing (mounted at /api/commission, docs/payments.md §3, §7).
 */
import { Router } from "express";
import { ok } from "../lib/form.js";
import { pageParam } from "../lib/query.js";
import { requireOnboardedUser } from "../middleware/auth.js";
import { manufacturerCommissions } from "../services/commission.js";
import { myFeatured, startFeaturedPurchase } from "../services/featured.js";

const router = Router();
const factory = requireOnboardedUser(["MANUFACTURER"]);

router.get("/", factory, async (req, res) => {
  const [statement, featured] = await Promise.all([manufacturerCommissions(req.actor, { page: pageParam(req) }), myFeatured(req.actor)]);
  res.json({ ...statement, featured });
});

router.post("/featured/checkout", factory, async (req, res) => {
  ok(res, { redirectTo: await startFeaturedPurchase(req.actor) });
});

export default router;
