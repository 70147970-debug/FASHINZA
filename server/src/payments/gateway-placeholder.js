/**
 * Placeholder for a real Pakistani gateway (Safepay or PayFast, docs/payments.md §5).
 *
 * Deliberately NOT implemented: their checkout, refund, status and webhook-signature APIs must be built from the
 * provider's official, current documentation and tested in their sandbox with merchant credentials. Nothing here
 * guesses an endpoint, a field name or a signature scheme. Selecting one of these providers fails loudly on every
 * call instead of silently moving to an untested integration.
 *
 * When implementing, keep the PaymentProvider interface from provider.js:
 *   createCheckout · checkoutUrl · createRefund · retrievePayment · verifyWebhook (verify the provider's signature on
 *   the raw body, reject stale timestamps, and map events to payment.succeeded / payment.failed / refund.succeeded /
 *   refund.failed with an id that is unique per event so WebhookEvent can de-duplicate it).
 * Credentials come from PAYMENT_GATEWAY_PUBLIC_KEY, PAYMENT_GATEWAY_SECRET_KEY and PAYMENT_WEBHOOK_SECRET, never
 * from code, and card details must only ever be entered on the provider's hosted page.
 */
export class GatewayNotConfiguredError extends Error {}

/** @param {string} name @returns {import("./provider.js").PaymentProvider} */
export function gatewayPlaceholder(name) {
  const refuse = () => {
    throw new GatewayNotConfiguredError(
      `The ${name} adapter has not been implemented yet. It must be built from ${name}'s official documentation and tested with sandbox credentials before use. Set PAYMENT_PROVIDER=sandbox until then.`,
    );
  };
  return {
    name,
    isSandbox: false,
    createCheckout: async () => refuse(),
    checkoutUrl: () => refuse(),
    createRefund: async () => refuse(),
    retrievePayment: async () => refuse(),
    verifyWebhook: () => refuse(),
  };
}
