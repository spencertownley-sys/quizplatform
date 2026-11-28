/**
 * Command-line version of the "Connect Stripe" button in /admin/launch (the button is easier:
 * it stores everything for you). Run in test mode first. Prints env lines to paste into
 * .env.local or your host's environment:
 *   - prices for every product (reused by lookup key if they already exist)
 *   - a Customer Portal configuration with invoices, payment methods and cancellation
 *     (cancel at period end, so people keep what they paid for)
 *   - the webhook endpoint, when APP_URL is a public https URL
 *
 *   STRIPE_SECRET_KEY=sk_test_... [APP_URL=https://yourdomain.com] npm run stripe:setup
 */
import Stripe from "stripe";
import { APP_TAG, DIGITAL_TAX_CODE, PRICE_DEFS, WEBHOOK_EVENTS, portalConfigParams } from "../src/lib/stripe-config.ts";

const key = process.env.STRIPE_SECRET_KEY;
if (!key) throw new Error("Set STRIPE_SECRET_KEY (use a test key first).");
const stripe = new Stripe(key);
const appUrl = process.env.APP_URL?.replace(/\/$/, "");

const lines: string[] = [];
for (const d of PRICE_DEFS) {
  const existing = await stripe.prices.list({ lookup_keys: [d.lookupKey], active: true, limit: 1 });
  let id = existing.data[0]?.id;
  if (!id) {
    const product = await stripe.products.create({ name: d.name, tax_code: DIGITAL_TAX_CODE, metadata: { app: APP_TAG } });
    const price = await stripe.prices.create({
      product: product.id,
      currency: "usd",
      unit_amount: d.cents,
      lookup_key: d.lookupKey,
      ...(d.recurring ? { recurring: { interval: "month" as const } } : {}),
      metadata: { app: APP_TAG },
    });
    id = price.id;
  }
  lines.push(`${d.env}=${id}`);
}

const portal = await stripe.billingPortal.configurations.create(portalConfigParams(appUrl));
lines.push(`STRIPE_PORTAL_CONFIGURATION=${portal.id}`);

if (appUrl?.startsWith("https://")) {
  const hook = await stripe.webhookEndpoints.create({
    url: `${appUrl}/api/webhooks/stripe`,
    enabled_events: WEBHOOK_EVENTS,
    metadata: { app: APP_TAG },
  });
  lines.push(`STRIPE_WEBHOOK_SECRET=${hook.secret}`);
} else {
  console.error("No public APP_URL: skipped the webhook. Locally, run: stripe listen --forward-to localhost:3000/api/webhooks/stripe");
}

console.log(lines.join("\n"));
