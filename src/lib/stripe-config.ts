/**
 * What the app sets up in Stripe. Shared by the admin "Connect Stripe" button
 * (src/lib/stripe-setup.ts) and `npm run stripe:setup`, so plain TypeScript with no app imports.
 */
import type Stripe from "stripe";

/** Tags everything the app creates, so setup can find and reuse it instead of duplicating it. */
export const APP_TAG = "quizplatform";

/** Events handled by src/app/api/webhooks/stripe/route.ts. */
export const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.expired",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "charge.refunded",
  "charge.dispute.created",
];

/** Catalog prices, found again by lookup key. `env` is the variable that overrides each one. */
export const PRICE_DEFS = [
  { env: "STRIPE_PRICE_SNAPSHOT", lookupKey: "qp_snapshot_099", name: "Snapshot report", cents: 99, recurring: false },
  { env: "STRIPE_PRICE_SNAPSHOT_TEST", lookupKey: "qp_snapshot_199", name: "Snapshot report ($1.99 test)", cents: 199, recurring: false },
  { env: "STRIPE_PRICE_DEEP", lookupKey: "qp_deep_299", name: "Deep Report", cents: 299, recurring: false },
  { env: "STRIPE_PRICE_COMPARISON", lookupKey: "qp_comparison_199", name: "Comparison report", cents: 199, recurring: false },
  { env: "STRIPE_PRICE_BUNDLE", lookupKey: "qp_bundle_499", name: "Report bundle", cents: 499, recurring: false },
  { env: "STRIPE_PRICE_ALL_ACCESS", lookupKey: "qp_all_access_999_month", name: "All-Access", cents: 999, recurring: true },
] as const;

/** txcd_10000000: general electronically supplied services (Stripe Tax). */
export const DIGITAL_TAX_CODE = "txcd_10000000";

/** Customer Portal: receipts, payment method, and cancel at period end (people keep what they paid for). */
export function portalConfigParams(appUrl?: string): Stripe.BillingPortal.ConfigurationCreateParams {
  return {
    business_profile: {
      headline: "Manage your plan, receipts and payment method",
      ...(appUrl ? { privacy_policy_url: `${appUrl}/legal/privacy`, terms_of_service_url: `${appUrl}/legal/terms` } : {}),
    },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["email", "address"] },
      subscription_cancel: { enabled: true, mode: "at_period_end", cancellation_reason: { enabled: false, options: [] } },
    },
    ...(appUrl ? { default_return_url: `${appUrl}/dashboard` } : {}),
    metadata: { app: APP_TAG },
  };
}
