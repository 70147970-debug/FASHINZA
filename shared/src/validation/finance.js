/** Form schemas for payments, commission and featured listings (docs/payments.md). */
import { z } from "zod";
import { COMMISSION_BASES, RECOGNITION_POLICIES } from "../commission.js";
import { CURRENCIES } from "../constants.js";
import { SettlementMethod } from "../enums.js";

const moneyString = (label) =>
  z
    .string({ required_error: `Enter ${label}.` })
    .trim()
    .regex(/^\d{1,13}(\.\d{1,2})?$/, `Enter ${label} as a number with at most two decimals.`);

const today = () => new Date(new Date().toISOString().slice(0, 10) + "T23:59:59Z");

export const refundSchema = z.object({
  reason: z.string().trim().min(5, "Give a reason (at least 5 characters).").max(1000),
  // Empty = refund everything not yet refunded.
  amount: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null))
    .refine((v) => v == null || /^\d{1,13}(\.\d{1,2})?$/.test(v), "Enter the amount as a number with at most two decimals."),
});

export const settlementSchema = z.object({
  amount: moneyString("the amount"),
  method: z.enum(SettlementMethod, { errorMap: () => ({ message: "Choose how it was paid." }) }),
  reference: z.string().trim().min(2, "Enter the bank or receipt reference.").max(120),
  settledOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the date it was paid.")
    .transform((v) => new Date(`${v}T00:00:00Z`))
    .refine((d) => !Number.isNaN(d.getTime()) && d <= today(), "The date cannot be in the future."),
  notes: z.string().trim().max(1000).optional().transform((v) => v || null),
  evidence: z.string().trim().max(500).optional().transform((v) => v || null),
});

export const settlementDecisionSchema = z
  .object({ decision: z.enum(["APPROVED", "REJECTED"]), note: z.string().trim().max(1000).optional().transform((v) => v || null) })
  .refine((d) => d.decision === "APPROVED" || (d.note && d.note.length >= 5), { message: "Explain why it is rejected (at least 5 characters).", path: ["note"] });

const tier = z.object({
  name: z.string().trim().max(60).optional().default(""),
  minAmount: moneyString("the lower limit"),
  maxAmount: z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v == null || String(v).trim() === "" ? null : String(v).trim()))
    .refine((v) => v == null || /^\d{1,13}(\.\d{1,2})?$/.test(v), "Enter the upper limit as a number, or leave it empty for no limit."),
  ratePercent: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.\d{1,2})?$/, "Enter the rate as a percentage, e.g. 4 or 3.5."),
});

export const commissionTiersSchema = z.object({
  currency: z.enum(CURRENCIES),
  tiers: z.array(tier).min(1, "Add at least one tier.").max(10, "Use at most 10 tiers."),
});

export const commissionSettingsSchema = z.object({
  basis: z.enum(COMMISSION_BASES),
  recognition: z.enum(RECOGNITION_POLICIES),
});

export const featuredSettingsSchema = z.object({
  priceAmount: moneyString("the price"),
  currency: z.enum(CURRENCIES),
  durationDays: z.coerce.number().int("Use whole days.").min(1, "At least one day.").max(365, "At most 365 days."),
});
