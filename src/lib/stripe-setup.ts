import "server-only";
import type Stripe from "stripe";
import { dbSettings, getSetting, type SettingsStore } from "./settings";
import { APP_TAG, DIGITAL_TAX_CODE, PRICE_DEFS, WEBHOOK_EVENTS, portalConfigParams } from "./stripe-config";

export type StripeMode = "test" | "live";

/** Test or live, from the secret key; null when Stripe isn't configured. */
export function stripeMode(key = process.env.STRIPE_SECRET_KEY): StripeMode | null {
  if (!key) return null;
  return /^(sk|rk)_live_/.test(key) ? "live" : "test";
}

export const settingKey = (mode: StripeMode, name: string) => `stripe:${mode}:${name}`;
export const priceSetting = (env: string) => `price:${env}`;
export const webhookUrl = (appUrl: string) => `${appUrl}/api/webhooks/stripe`;

/**
 * A Stripe setting: the environment variable when set, otherwise what "Connect Stripe"
 * stored for the current key's mode (so switching from test to live keys never mixes them).
 */
export async function stripeSetting(envName: string, name: string): Promise<string | undefined> {
  const fromEnv = process.env[envName];
  if (fromEnv) return fromEnv;
  const mode = stripeMode();
  if (!mode) return undefined;
  return (await getSetting(settingKey(mode, name))) ?? undefined;
}

export interface ConnectResult {
  mode: StripeMode;
  prices: { created: number; reused: number };
  portal: "created" | "updated";
  webhook: "created" | "updated";
  webhookUrl: string;
}

/**
 * Creates or reuses everything checkout needs in this Stripe account (prices, Customer Portal
 * configuration, webhook endpoint) and stores the IDs and webhook signing secret for this mode.
 * Safe to run again: it reuses what it made before, and after a domain change it points a new
 * webhook at the new address.
 */
export async function connectStripe(
  client: Stripe,
  appUrl: string,
  mode: StripeMode,
  store: SettingsStore = dbSettings,
): Promise<ConnectResult> {
  if (!appUrl.startsWith("https://")) throw new Error("NEXT_PUBLIC_APP_URL must be the site's public https address.");
  const key = (name: string) => settingKey(mode, name);
  const saved: Record<string, string> = {};

  const prices = { created: 0, reused: 0 };
  for (const def of PRICE_DEFS) {
    const existing = await client.prices.list({ lookup_keys: [def.lookupKey], active: true, limit: 1 });
    let id = existing.data[0]?.id;
    if (id) {
      prices.reused++;
    } else {
      const product = await client.products.create({ name: def.name, tax_code: DIGITAL_TAX_CODE, metadata: { app: APP_TAG } });
      const price = await client.prices.create({
        product: product.id,
        currency: "usd",
        unit_amount: def.cents,
        lookup_key: def.lookupKey,
        ...(def.recurring ? { recurring: { interval: "month" as const } } : {}),
        metadata: { app: APP_TAG },
      });
      id = price.id;
      prices.created++;
    }
    saved[key(priceSetting(def.env))] = id;
  }

  const portalParams = portalConfigParams(appUrl);
  const configs = await client.billingPortal.configurations.list({ active: true, limit: 100 });
  const ourPortal = configs.data.find((c) => c.metadata?.app === APP_TAG);
  let portal: ConnectResult["portal"];
  if (ourPortal) {
    await client.billingPortal.configurations.update(ourPortal.id, portalParams);
    saved[key("portal_configuration")] = ourPortal.id;
    portal = "updated";
  } else {
    saved[key("portal_configuration")] = (await client.billingPortal.configurations.create(portalParams)).id;
    portal = "created";
  }

  const url = webhookUrl(appUrl);
  const stored = await store.get([key("webhook_id"), key("webhook_secret")]);
  const endpoints = await client.webhookEndpoints.list({ limit: 100 });
  const ours = endpoints.data.filter((e) => e.url === url && e.metadata?.app === APP_TAG);
  const current = stored[key("webhook_secret")] ? ours.find((e) => e.id === stored[key("webhook_id")]) : undefined;
  let webhook: ConnectResult["webhook"];
  if (current) {
    await client.webhookEndpoints.update(current.id, { enabled_events: WEBHOOK_EVENTS, disabled: false });
    webhook = "updated";
  } else {
    // A signing secret is only shown when an endpoint is created, so replace any we can't verify.
    for (const e of ours) await client.webhookEndpoints.del(e.id);
    const hook = await client.webhookEndpoints.create({
      url,
      enabled_events: WEBHOOK_EVENTS,
      description: "Quiz platform: payments, subscriptions, refunds, disputes",
      metadata: { app: APP_TAG },
    });
    if (!hook.secret) throw new Error("Stripe did not return a webhook signing secret.");
    saved[key("webhook_id")] = hook.id;
    saved[key("webhook_secret")] = hook.secret;
    webhook = "created";
  }
  saved[key("webhook_url")] = url;

  await store.set(saved);
  return { mode, prices, portal, webhook, webhookUrl: url };
}

export interface StripeStatus {
  mode: StripeMode | null;
  account?: { name: string | null; chargesEnabled: boolean; detailsSubmitted: boolean; payoutsEnabled: boolean };
  /** Why the account couldn't be read (bad key, network). */
  error?: string;
  /** Where the webhook secret comes from, and whether a connected webhook points at an old address. */
  webhook: { source: "env" | "connected" | null; staleUrl?: string };
  portal: "env" | "connected" | null;
  /** How many of the catalog prices are configured (unconfigured ones fall back to inline prices). */
  prices: { configured: number; total: number };
}

/** For the admin launch checklist. */
export async function stripeStatus(client: Stripe | null, appUrl: string, store: SettingsStore = dbSettings): Promise<StripeStatus> {
  const mode = stripeMode();
  const status: StripeStatus = { mode, webhook: { source: null }, portal: null, prices: { configured: 0, total: PRICE_DEFS.length } };
  if (!mode || !client) return status;

  const key = (name: string) => settingKey(mode, name);
  const names = ["webhook_secret", "webhook_url", "portal_configuration", ...PRICE_DEFS.map((d) => priceSetting(d.env))];
  const s = await store.get(names.map(key));
  status.webhook.source = process.env.STRIPE_WEBHOOK_SECRET ? "env" : s[key("webhook_secret")] ? "connected" : null;
  if (status.webhook.source === "connected" && s[key("webhook_url")] !== webhookUrl(appUrl)) status.webhook.staleUrl = s[key("webhook_url")];
  status.portal = process.env.STRIPE_PORTAL_CONFIGURATION ? "env" : s[key("portal_configuration")] ? "connected" : null;
  status.prices.configured = PRICE_DEFS.filter((d) => process.env[d.env] || s[key(priceSetting(d.env))]).length;

  try {
    const a = await client.accounts.retrieveCurrent();
    status.account = {
      name: a.settings?.dashboard?.display_name ?? a.business_profile?.name ?? null,
      chargesEnabled: a.charges_enabled,
      detailsSubmitted: a.details_submitted,
      payoutsEnabled: a.payouts_enabled,
    };
  } catch (err) {
    status.error = err instanceof Error ? err.message : String(err);
  }
  return status;
}
