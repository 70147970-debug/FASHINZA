import { useState } from "react";
import { Ban, Check, CircleCheck, Clock, Plus, RotateCcw, Trash2, Wallet, X } from "lucide-react";
import { ActionForm, SubmitButton } from "@/components/forms/action-form";
import { ActionDialog } from "@/components/forms/action-dialog";
import { Field } from "@/components/ui/field";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { SETTLEMENT_METHOD } from "@fashinza/shared/labels.js";
import { COMMISSION_BASIS, RECOGNITION_POLICY } from "@fashinza/shared/commission.js";
import { CURRENCIES } from "@fashinza/shared/constants.js";

/*
 * Administrator finance forms (docs/payments.md §8). Each posts to /api/admin/finance/* or the refund endpoint;
 * the server re-checks the role, the amounts and the state, so these are conveniences, not the authorization.
 */

function Reason({ label = "Reason (recorded in the audit log)", name = "reason" }) {
  return (
    <Field id={name} label={label} required>
      <Textarea name={name} rows={3} />
    </Field>
  );
}

const today = () => new Date().toISOString().slice(0, 10);

/** Full or partial refund of a paid milestone. Leave the amount empty to refund everything not yet refunded. */
export function PartialRefundButton({ paymentMilestoneId, refundable, currency, label }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          <RotateCcw /> Refund
        </Button>
      }
      title="Refund this payment?"
      description={`Up to ${label} can be refunded. The refund is sent to the payment provider (test mode: no real money moves) and counts only once the provider confirms it. Commission earned on the refunded part is reversed.`}
      action={`/api/admin/payments/milestones/${paymentMilestoneId}/refund`}
      hidden={{ paymentMilestoneId }}
      confirmLabel="Issue refund"
      tone="danger"
    >
      <Field id="amount" label={`Amount (${currency})`} hint={`Leave empty to refund the full ${refundable}.`}>
        <Input name="amount" inputMode="decimal" placeholder={refundable} autoComplete="off" />
      </Field>
      <Reason />
    </ActionDialog>
  );
}

/** Closes a checkout that never got a provider confirmation. */
export function ExpireCheckoutButton({ transactionId }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          <Clock /> Close checkout
        </Button>
      }
      title="Close this stale checkout?"
      description="The provider is asked for the payment's status first. If it has no record of success, the charge is marked failed so the payment can be started again. A late, verified confirmation from the provider is still applied."
      action={`/api/admin/finance/checkouts/${transactionId}/expire`}
      confirmLabel="Close checkout"
      tone="danger"
    />
  );
}

/** Marks a flagged transaction (duplicate charge, failed refund) as handled. */
export function ResolveReviewButton({ transactionId }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          <CircleCheck /> Mark reviewed
        </Button>
      }
      title="Mark as reviewed?"
      description="Record what you did (for example, refunded the duplicate charge or retried the refund with the provider)."
      action={`/api/admin/finance/transactions/${transactionId}/resolve`}
      confirmLabel="Mark reviewed"
    >
      <Reason label="What was done" />
    </ActionDialog>
  );
}

/** Records a commission payment the manufacturer made outside the gateway (approved separately). */
export function RecordSettlementButton({ commissionId, currency, maxLabel }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          <Wallet /> Record payment
        </Button>
      }
      title="Record a commission payment"
      description={`Up to ${maxLabel} can be recorded. It counts as collected only after an administrator approves it, and each reference can be used once per order.`}
      action={`/api/admin/finance/commissions/${commissionId}/settlements`}
      confirmLabel="Record payment"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="amount" label={`Amount (${currency})`} required>
          <Input name="amount" inputMode="decimal" autoComplete="off" />
        </Field>
        <Field id="method" label="Method" required>
          <Select name="method" defaultValue="BANK_TRANSFER">
            {Object.entries(SETTLEMENT_METHOD).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="reference" label="Bank or receipt reference" required>
          <Input name="reference" autoComplete="off" />
        </Field>
        <Field id="settledOn" label="Paid on" required>
          <Input name="settledOn" type="date" max={today()} defaultValue={today()} />
        </Field>
      </div>
      <Field id="evidence" label="Evidence" hint="Where the proof is kept, e.g. a bank statement line or file name.">
        <Input name="evidence" autoComplete="off" />
      </Field>
      <Field id="notes" label="Notes">
        <Textarea name="notes" rows={2} />
      </Field>
    </ActionDialog>
  );
}

/** Approve or reject a recorded settlement. */
export function SettlementDecisionButtons({ settlementId, amountLabel }) {
  const action = `/api/admin/finance/settlements/${settlementId}/decision`;
  return (
    <div className="flex flex-wrap gap-2">
      <ActionDialog
        trigger={
          <Button variant="outline" size="sm">
            <Check /> Approve
          </Button>
        }
        title={`Approve ${amountLabel}?`}
        description="Confirm the money has arrived in Fashinza's account. It is added to collected commission and the factory is told."
        action={action}
        hidden={{ decision: "APPROVED" }}
        confirmLabel="Approve"
        tone="accent"
      >
        <Field id="note" label="Note">
          <Textarea name="note" rows={2} />
        </Field>
      </ActionDialog>
      <ActionDialog
        trigger={
          <Button variant="outline" size="sm">
            <X /> Reject
          </Button>
        }
        title={`Reject ${amountLabel}?`}
        description="Use this when the payment cannot be found or the details are wrong. Nothing is added to collected commission."
        action={action}
        hidden={{ decision: "REJECTED" }}
        confirmLabel="Reject"
        tone="danger"
      >
        <Reason label="Why it is rejected" name="note" />
      </ActionDialog>
    </div>
  );
}

const emptyTier = () => ({ name: "", minAmount: "", maxAmount: "", ratePercent: "" });

/**
 * Edits one currency's tiers. Saving replaces the current tiers from now on; confirmed orders keep their snapshot.
 * @param {{ currency: string, tiers: { name: string, minAmount: string, maxAmount: string | null, ratePercent: string }[] }} props
 */
export function TierEditor({ currency: initialCurrency, tiers: initial, currencies = CURRENCIES, allowCurrency = false }) {
  const [currency, setCurrency] = useState(initialCurrency);
  const [rows, setRows] = useState(() =>
    initial?.length ? initial.map((t) => ({ name: t.name ?? "", minAmount: t.minAmount ?? "", maxAmount: t.maxAmount ?? "", ratePercent: t.ratePercent ?? "" })) : [emptyTier()],
  );
  const set = (i, k, v) => setRows((r) => r.map((row, j) => (j === i ? { ...row, [k]: v } : row)));
  const tiers = rows.map((r) => ({ name: r.name, minAmount: r.minAmount, maxAmount: r.maxAmount === "" ? null : r.maxAmount, ratePercent: r.ratePercent }));

  return (
    <ActionForm action="/api/admin/finance/rules" className="space-y-4">
      <input type="hidden" name="currency" value={currency} />
      <input type="hidden" name="tiers" value={JSON.stringify(tiers)} />
      {allowCurrency && (
        <Field id={`tier-currency-${initialCurrency}`} label="Currency" required>
          <Select value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">Tier name</th>
              <th scope="col">From ({currency}, inclusive)</th>
              <th scope="col">Up to ({currency}, exclusive)</th>
              <th scope="col">Rate %</th>
              <th scope="col">
                <span className="sr-only">Remove</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  <Input aria-label={`Tier ${i + 1} name`} value={r.name} onChange={(e) => set(i, "name", e.target.value)} placeholder={`Tier ${i + 1}`} className="min-w-36" />
                </td>
                <td>
                  <Input aria-label={`Tier ${i + 1} from`} inputMode="decimal" value={r.minAmount} onChange={(e) => set(i, "minAmount", e.target.value)} className="min-w-28" />
                </td>
                <td>
                  <Input aria-label={`Tier ${i + 1} up to`} inputMode="decimal" value={r.maxAmount ?? ""} onChange={(e) => set(i, "maxAmount", e.target.value)} placeholder="No limit" className="min-w-28" />
                </td>
                <td>
                  <Input aria-label={`Tier ${i + 1} rate`} inputMode="decimal" value={r.ratePercent} onChange={(e) => set(i, "ratePercent", e.target.value)} className="w-24" />
                </td>
                <td>
                  <Button type="button" variant="ghost" size="sm" aria-label={`Remove tier ${i + 1}`} disabled={rows.length === 1} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
                    <Trash2 />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-5 text-ink-muted">
        Start at 0, leave no gaps, and leave the top tier's upper limit empty. Each order is matched on its full amount in its own currency (no
        conversion).
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setRows((x) => [...x, emptyTier()])} disabled={rows.length >= 10}>
          <Plus /> Add tier
        </Button>
        <SubmitButton size="sm" pendingText="Saving…">
          Save {currency} tiers
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

export function CommissionSettingsForm({ settings }) {
  return (
    <ActionForm action="/api/admin/finance/settings/commission" className="space-y-4">
      <Field id="basis" label="Commission is charged on" required hint={COMMISSION_BASIS[settings.basis]?.description}>
        <Select name="basis" defaultValue={settings.basis}>
          {Object.entries(COMMISSION_BASIS).map(([v, l]) => (
            <option key={v} value={v}>
              {l.label}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="recognition" label="Commission counts as earned" required hint={RECOGNITION_POLICY[settings.recognition]?.description}>
        <Select name="recognition" defaultValue={settings.recognition}>
          {Object.entries(RECOGNITION_POLICY).map(([v, l]) => (
            <option key={v} value={v}>
              {l.label}
            </option>
          ))}
        </Select>
      </Field>
      <SubmitButton size="sm" pendingText="Saving…">
        Save settings
      </SubmitButton>
    </ActionForm>
  );
}

export function FeaturedSettingsForm({ settings }) {
  return (
    <ActionForm action="/api/admin/finance/settings/featured" className="grid gap-4 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end">
      <Field id="priceAmount" label="Price" required>
        <Input name="priceAmount" inputMode="decimal" defaultValue={settings.priceAmount} />
      </Field>
      <Field id="currency" label="Currency" required>
        <Select name="currency" defaultValue={settings.currency}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field id="durationDays" label="Days" required>
        <Input name="durationDays" type="number" min={1} max={365} defaultValue={settings.durationDays} />
      </Field>
      <SubmitButton size="sm" pendingText="Saving…">
        Save price
      </SubmitButton>
    </ActionForm>
  );
}

export function CancelFeaturedButton({ listingId }) {
  return (
    <ActionDialog
      trigger={
        <Button variant="outline" size="sm">
          <Ban /> Cancel
        </Button>
      }
      title="Cancel this featured listing?"
      description="The factory stops being featured straight away and is told why. Any refund is handled separately."
      action={`/api/admin/finance/featured/${listingId}/cancel`}
      confirmLabel="Cancel listing"
      tone="danger"
    >
      <Reason />
    </ActionDialog>
  );
}
