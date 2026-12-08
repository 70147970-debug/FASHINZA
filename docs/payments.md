# Payments, commission and monetization

This document covers how Fashinza takes milestone payments, charges commission to factories, sells featured
listings, and how administrators run the money side from the **Finance** section of the Admin dashboard.

> **Important limitation.** Fashinza does **not** hold funds. The payment schedule tells the brand what to pay and
> when, and records what the payment provider confirms. It is **not** escrow and must not be described as escrow,
> buyer protection or guaranteed release of funds. Regulated escrow, payouts and split payments would need a
> licensed provider and legal advice.

**Status at a glance**

| Area | Status |
| --- | --- |
| Commission engine (tiers, snapshot, recognition, reversal) | Implemented and tested |
| Sandbox payment provider (signed webhooks, refunds, failures) | Implemented and tested |
| Partial and failed refunds | Implemented and tested |
| Append-only financial ledger | Implemented and tested |
| Manual commission settlements (record → approve or reject) | Implemented and tested |
| Featured (sponsored) listings | Implemented and tested |
| Reconciliation of stale checkouts | Implemented and tested |
| Admin finance dashboard, commission tiers, featured listings, ledger | Implemented and tested |
| **Safepay / PayFast live integration** | **Placeholder only.** Refuses every call until built from official docs (§5) |
| Tax invoices | **Not implemented.** Statements say "not a tax invoice" |

---

## 1. What already existed (audit summary)

The audit found the following before this work started:

- **Milestone payments.** Each order had three payment milestones (30% after sampling, 40% after quality control,
  30% on delivery). They lived in `PaymentMilestone`, and a `PaymentTransaction` was created for each provider
  charge or refund.
- **Sandbox provider** (`server/src/payments/provider.js`). It imitated a hosted checkout and sent HMAC-signed
  webhooks (`x-fashinza-signature: t=…,v1=…`, 300 s tolerance) to `/api/webhooks/payments/sandbox`.
- **Idempotent webhooks.** `WebhookEvent` stores each provider event id once (a unique `{provider, eventId}`).
  A state change happens only while the transaction is still `PENDING`.
- **Refunds.** Admins could issue full refunds only. There was no ledger, no commission, no featured listings and
  no finance reporting.

All of this was kept. The new work extends the same services, routes, models and UI components.

## 2. Commission calculation and tier selection

Code: `shared/src/commission.js` holds the pure, decimal-safe maths and is shared by server and client.
`server/src/services/commission.js` holds the database side.

**Launch tiers (PKR).** These are inserted automatically the first time commission is needed. Administrators can
change them.

| Order value (PKR) | Rate |
| --- | --- |
| below 200,000 | 5% |
| 200,000 to below 1,000,000 | 4% |
| 1,000,000 and above | 3% |

**Rules for matching an order to a tier**

- **Whole-order tier, not marginal.** The order's full value picks one tier, and that rate applies to the whole
  amount. Example: PKR 500,000 at 4% = PKR 20,000.
- **Boundaries.** The lower limit is inclusive and the upper limit is exclusive. PKR 199,999.99 is charged 5%;
  PKR 200,000.00 is charged 4%.
- **Rounding.** Commission is rounded half-up to 2 decimals with `decimal.js`. No floating-point maths is used.
- **Commissionable base.** This is configurable on the Commission tiers page:
  - whole order total (default),
  - total excluding tax,
  - total excluding tax and logistics.
- **Currency.** Tiers are per currency and there is **no FX conversion**. An order in a currency without tiers gets
  the status **Needs a rule**: nothing is charged, and administrators are notified. Today's demo orders are in USD,
  so they show this status until USD tiers are added.
- **Validation when saving tiers.** The tiers must start at 0, leave no gaps, not overlap, and leave the top tier
  open-ended. Every rate must be between 0% and 100%.
- **Snapshot.** When a brand accepts a quotation, a `Commission` record is created in the same database
  transaction. It stores the base, rate, basis, recognition policy and a copy of the matched tier
  (`ruleSnapshot`). Changing the tiers later never changes confirmed orders.
- **History.** Saving new tiers ends the current ones (`active: false`, `effectiveTo: now`) and inserts the new
  ones. The old tiers stay listed under "Earlier tiers".

## 3. How commission is recognized and collected

Each commission keeps separate amounts. They are never mixed:

| Amount | Meaning |
| --- | --- |
| **Estimated** | Rate × base, fixed at confirmation |
| **Recognized (earned)** | The part of the commission earned from provider-confirmed payments |
| **Collected** | Approved settlements only |
| **Outstanding** | Recognized − collected |
| **Reversed** | Commission taken back after refunds |

**Recognition policy** (configurable):

- **Proportional (default).** Earned commission = estimated × (net confirmed payments ÷ order total). Example:
  after the 30% deposit on a PKR 496,770.50 order, PKR 5,961.25 of PKR 19,870.82 is earned.
- **On full payment.** Nothing is earned until the order is fully paid.

**Net confirmed payments** = the paid milestone amounts minus completed refunds. Commission is re-derived from
this number after every confirmed payment and refund, so running it twice changes nothing. Each change is
written to the ledger with an idempotency key taken from the event that caused it.

**Collecting commission.** Fashinza has no payout or split-payment arrangement with a provider, so commission is
collected manually:

1. The factory pays Fashinza by bank transfer (or another method) and quotes the order reference.
2. An administrator records the payment: **Admin → Finance → Commissions → Record payment**. They enter the amount,
   method, reference, date, and optionally evidence and notes. The amount cannot exceed the outstanding balance
   minus settlements already waiting for approval. A reference can be used only once per order.
3. An administrator approves it, which adds the amount to *collected*. Rejecting requires a reason. Both steps are
   audited, written to the ledger and shown to the factory on its statement.

## 4. Refunds, cancellations and disputes

- **Who can refund.** Administrators only, from **Admin → Payments and refunds → Refund**. An empty amount refunds
  everything not yet refunded; a smaller amount is a partial refund. The server rejects any amount above the
  captured amount minus earlier refunds.
- **When a refund counts.** Only when the provider confirms it with `refund.succeeded`. The milestone then becomes
  **Partly refunded** or **Refunded**, and the commission on the refunded part is reversed in the ledger.
- **Failed refunds.** A `refund.failed` event keeps the payment **Paid**. The refund transaction is flagged for
  review and administrators are notified.
- **Duplicate events.** These are acknowledged and ignored: the event id is stored once, state changes are
  conditional, and ledger entries have unique keys.
- **Disputes.** These keep using the existing disputes module. Financial changes resulting from a dispute are made
  through refunds, so they are reflected in commission and the ledger.

## 5. Payment gateway integration and limitations

**Provider interface** (`server/src/payments/provider.js`):

- `createCheckout`
- `checkoutUrl`
- `createRefund`
- `retrievePayment` (a server-side status check)
- `verifyWebhook`

Webhook events are normalised to `payment.succeeded`, `payment.failed`, `refund.succeeded` and `refund.failed`.

**Sandbox (working).** No real money moves. The sandbox checkout page sends a signed webhook to Fashinza, exactly
as a real provider would. The page a payer returns to only says the payment is being confirmed. A payment counts
only after a verified webhook.

**Safepay and PayFast (evaluated, not built).** `server/src/payments/gateway-placeholder.js` is a deliberately empty
adapter. Choosing `PAYMENT_PROVIDER=safepay` or `payfast` makes every call fail with a clear message, and the
server logs an error at startup. No endpoint, field name or signature scheme has been guessed.

Before building either adapter, someone must:

1. Get merchant onboarding approved, and sandbox and live credentials, from the provider.
2. Confirm from the provider's **current official documentation**:
   - the supported payment methods and PKR settlement,
   - the hosted checkout flow,
   - the refund API (including partial refunds),
   - the status lookup API,
   - the webhook signature scheme and retry behaviour.
3. Confirm the merchant agreement allows Fashinza's marketplace model: Fashinza is paid by brands, and it collects
   commission from factories separately.
4. Implement the adapter against the interface above and run the full test suite against the provider's sandbox.

**Card data.** Card details are only ever entered on the provider's hosted page. Fashinza stores provider
references, never card numbers.

## 6. Data model changes

**New collections**

| Collection | Purpose |
| --- | --- |
| `commission_rule` | Tiers per currency with effective dates (history kept) |
| `commission` | One per order: snapshot plus estimated, recognized, collected, reversed amounts and status |
| `commission_settlement` | Manually recorded payments from factories; `PENDING_APPROVAL` → `APPROVED` or `REJECTED`. Unique `{commissionId, reference}` |
| `featured_listing` | Purchases with start and end dates, linked to the paying transaction |
| `ledger_entry` | Append-only: model hooks refuse updates and single deletes. Unique `idempotencyKey` |
| `platform_setting` | Commission basis and recognition policy; featured price, currency and duration |

**Changed models**

- `PaymentTransaction`:
  - `purpose` (`MILESTONE` | `FEATURED_LISTING`)
  - `featuredListingId`
  - `refundOfId`
  - `reconciledAt`, `reconciledById`
  - `needsReview`, `reviewNote`
- `PaymentMilestone`: `refundedAmount`, and a new status `PARTIALLY_REFUNDED`.

**Migrations.** Collections and indexes are created by `ensureCollections()` at startup. Orders confirmed before
this change get a commission the first time an administrator opens Finance or Commissions (`backfillCommissions`,
idempotent), or when you run `npm run seed`. The backfill uses the rules in effect at that moment and says so in
the commission's note.

## 7. Featured (sponsored) listings

- **Price.** PKR 2,000 for 30 days by default. Administrators change it under **Admin → Finance → Featured
  listings**, and the new price applies to new purchases only.
- **Buying.** The factory buys or extends a listing from **Commission** in its menu, through the payment provider.
  The listing is activated only by a verified webhook. Buying early extends the listing from the current end date.
- **Where it shows.** Brands see a section titled **Featured (sponsored)** on their dashboard, and a **Sponsored**
  badge on matches. Neither says anything about verification or quality, and the match score and ranking are not
  changed.
- **Notifications.** Factories are notified when a listing activates, when a payment fails, and five days before a
  listing ends. Administrators can cancel a listing with a reason; any refund is handled separately.

## 8. Admin dashboard (Finance section)

| Page | What it shows |
| --- | --- |
| `/admin/finance` | Totals per currency: GMV, payments succeeded, pending and failed, refunds, net received, commission (potential, earned, collected, outstanding, reversed), featured revenue. Filters by date, currency, provider, factory and brand. "Needs attention" counts link to each queue. |
| `/admin/commissions` | Every order's commission with status tabs and filters; settlements awaiting approval; Record payment. |
| `/admin/payments` | Milestones with full or partial refunds; payments to review (duplicate charges, failed refunds); stale checkouts to reconcile; the webhook event log. |
| `/admin/ledger` | The append-only ledger, filterable by date, currency, provider, factory, brand and entry type. |
| `/admin/commission-rules` | Tier editor per currency, commission basis and recognition policy, earlier tiers. |
| `/admin/featured` | Featured price and every listing, with cancel. |

**Other dashboards**

- **Factories:** `/commission` shows the statement (rate applied, estimated, earned, paid, outstanding,
  settlements, printable) and the featured listing card.
- **Brands:** payments and the order payment tab show refunded amounts and provider references.

Every admin action is checked on the server (`assertRole`). Hiding a button is never the authorization.

## 9. API endpoints

**Admin finance endpoints** (all under `/api/admin/finance`, ADMIN only)

| Method and path | Purpose |
| --- | --- |
| `GET /` | Finance overview (query: `from`, `to`, `currency`, `provider`, `manufacturerId`, `brandId`) |
| `GET /ledger` | Ledger page (same filters plus `type`, `page`) |
| `GET /commissions` | Commissions (`status`, `currency`, `manufacturerId`, `q`, `page`) |
| `POST /commissions/:id/settlements` | Record a settlement |
| `POST /settlements/:id/decision` | Approve or reject (`decision`, `note`) |
| `GET /rules`, `POST /rules` | List tiers, or replace a currency's tiers (`currency`, `tiers` as JSON) |
| `POST /settings/commission` | `basis`, `recognition` |
| `POST /settings/featured` | `priceAmount`, `currency`, `durationDays` |
| `GET /featured`, `POST /featured/:id/cancel` | Featured listings |
| `POST /checkouts/:id/expire` | Close a stale checkout (asks the provider first) |
| `POST /transactions/:id/resolve` | Clear a review flag (`reason`) |

**Other new or changed endpoints**

| Method and path | Who | Purpose |
| --- | --- | --- |
| `POST /api/admin/payments/milestones/:id/refund` | ADMIN | Now accepts an optional `amount` (partial refund) |
| `GET /api/commission` | MANUFACTURER | Own statement plus featured listing |
| `POST /api/commission/featured/checkout` | MANUFACTURER | Start or continue a featured purchase |
| `GET/POST /api/sandbox-checkout/:ref` | BRAND, MANUFACTURER | Featured checkouts too; another account's checkout returns 404 |

All request bodies are validated with zod schemas (`shared/src/validation/finance.js`). Amounts and currencies are
checked again on the server.

## 10. Environment variables

See `.env.example`. Never commit real values.

| Variable | Purpose |
| --- | --- |
| `PAYMENT_PROVIDER` | `sandbox` (default). `safepay` and `payfast` are reserved and refuse every call until implemented |
| `PAYMENT_SANDBOX_SECRET` | At least 32 random characters; signs sandbox webhooks |
| `PAYMENT_GATEWAY_PUBLIC_KEY`, `PAYMENT_GATEWAY_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET` | Real gateway credentials (placeholders) |
| `PAYMENT_SUCCESS_URL`, `PAYMENT_CANCEL_URL` | Return pages for a real gateway (placeholders) |

At startup the server logs `[payments] …` problems:

- a missing sandbox secret,
- the sandbox running in production,
- an unimplemented provider or missing keys.

Secrets are never logged.

## 11. Local sandbox testing

```bash
npm run seed          # adds the PKR launch tiers; with SEED_DEMO=1 also a PKR demo order (4% tier, deposit paid)
npm run dev           # API :4000, web :5173
```

1. Sign in as the administrator and open **Finance overview**, then **Commissions**. The PKR demo order shows 4%,
   PKR 17,400.00 estimated and PKR 5,220.00 earned.
2. **Record payment** on that order, then **Approve** it. Collected and outstanding update, and the factory sees it.
3. Sign in as the demo knitwear factory, open **Commission**, then **Get featured**. The sandbox checkout opens;
   choose **Simulate successful payment**. The listing becomes active, and brands see it under
   "Featured (sponsored)".
4. As the administrator, refund part of a paid milestone under **Payments and refunds** and watch the commission
   reverse in the **Ledger**.

**Automated tests**

| Command | Covers |
| --- | --- |
| `npm test` | Shared and server unit tests, including tier boundaries, rounding, recognition and validation |
| `npm run test:integration` | `server/tests/integration/commission-payments.test.js`, 30 cases from spec §12: snapshots, tier changes, proportional recognition, amount and currency mismatch, bad signatures, unknown references, duplicate events, partial, full and failed refunds, settlements, the append-only ledger, reconciliation, featured listings, HTTP authorization, no secrets in responses |
| `npm run test:e2e` | `tests/e2e/finance.spec.js`, the browser flows above |

## 12. Operating procedures

**Reconciliation** (Admin → Payments and refunds → Stale checkouts). A charge still pending after 30 minutes is
listed together with the provider's own status. **Close checkout** marks it failed only if the provider reports no
success, which lets the brand pay again.

- If the provider later sends a verified success for a closed charge, it is still applied.
- If the milestone was paid another way in the meantime, the charge is flagged under **Payments to review** so a
  duplicate can be refunded.

**Refunds.**

1. Agree the refund with the parties.
2. Issue it with a reason (this is audited).
3. Confirm it shows as refunded (the provider's webhook).
4. Check **Payments to review** for failures.

**Commission settlement.** This is the record-then-approve flow in §3. Prefer a different administrator for the
approval when possible.

**Audit and retention.** Admin actions go to the audit log (`/admin/audit`). Money movements go to the ledger,
which the app never edits or deletes. Back up the MongoDB database regularly, including `ledger_entry`,
`audit_log`, `payment_transaction` and `webhook_event`. Keep them for as long as your accounting and tax rules
require.

**Monitoring.** These are logged without secrets or card data:

- webhook signature failures and processing errors (stored on the `WebhookEvent` and counted on Finance),
- amount and currency mismatches,
- refund failures,
- commission rule gaps (Needs a rule),
- duplicate charges.

## 13. Production checklist and remaining manual steps

- [ ] Choose the provider and complete merchant onboarding. Confirm the marketplace model is allowed (§5).
- [ ] Implement and test the provider adapter against official documentation and its sandbox, then set the
      `PAYMENT_*` variables.
- [ ] Register the webhook URL `https://<your-domain>/api/webhooks/payments/<provider>` (HTTPS only) and the
      allowed return URLs in the provider's dashboard.
- [ ] Decide commission tiers for any non-PKR currencies you accept, or restrict briefs to PKR.
- [ ] Confirm the commission basis (with or without tax and logistics) with your accountant.
- [ ] Get legal and tax advice on invoices: the statements are explicitly *not* tax invoices.
- [ ] Never describe payments as escrow without a licensed escrow arrangement.
- [ ] Run `npm run test:all` against staging before going live.
