import type Stripe from "stripe";
import { describe, expect, it } from "vitest";
import { launchChecks, remaining, type LaunchInput } from "./launch";
import type { SettingsStore } from "./settings";
import { APP_TAG, PRICE_DEFS, WEBHOOK_EVENTS } from "./stripe-config";
import { connectStripe, settingKey, stripeMode, type StripeStatus } from "./stripe-setup";

/** Just enough of a Stripe account to exercise connectStripe. */
function fakeStripe() {
  let n = 0;
  const id = (p: string) => `${p}_${++n}`;
  const prices: { id: string; lookup_key: string; active: boolean }[] = [];
  const portals: { id: string; active: boolean; metadata: Record<string, string> }[] = [];
  const hooks: { id: string; url: string; metadata: Record<string, string>; enabled_events: string[]; secret?: string }[] = [];
  const calls: string[] = [];
  const client = {
    prices: {
      list: async (p: { lookup_keys: string[] }) => ({ data: prices.filter((x) => x.active && p.lookup_keys.includes(x.lookup_key)) }),
      create: async (p: { lookup_key: string }) => {
        const price = { id: id("price"), lookup_key: p.lookup_key, active: true };
        prices.push(price);
        calls.push("prices.create");
        return price;
      },
    },
    products: { create: async () => ({ id: id("prod") }) },
    billingPortal: {
      configurations: {
        list: async () => ({ data: portals.filter((c) => c.active) }),
        create: async (p: { metadata: Record<string, string> }) => {
          const c = { id: id("bpc"), active: true, metadata: p.metadata };
          portals.push(c);
          calls.push("portal.create");
          return c;
        },
        update: async (cid: string) => {
          calls.push(`portal.update:${cid}`);
          return portals.find((c) => c.id === cid);
        },
      },
    },
    webhookEndpoints: {
      list: async () => ({ data: hooks.map(({ secret: _s, ...h }) => h) }),
      create: async (p: { url: string; enabled_events: string[]; metadata: Record<string, string> }) => {
        const h = { id: id("we"), url: p.url, metadata: p.metadata, enabled_events: p.enabled_events, secret: `whsec_${n}` };
        hooks.push(h);
        calls.push("webhook.create");
        return h;
      },
      update: async (hid: string) => {
        calls.push(`webhook.update:${hid}`);
        return hooks.find((h) => h.id === hid);
      },
      del: async (hid: string) => {
        hooks.splice(
          hooks.findIndex((h) => h.id === hid),
          1,
        );
        calls.push(`webhook.del:${hid}`);
        return { id: hid, deleted: true };
      },
    },
  };
  return { client: client as unknown as Stripe, prices, portals, hooks, calls };
}

function memoryStore(): SettingsStore & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    async get(keys) {
      return Object.fromEntries(keys.filter((k) => k in data).map((k) => [k, data[k]]));
    },
    async set(entries) {
      Object.assign(data, entries);
    },
  };
}

describe("connectStripe", () => {
  const url = "https://quiz.example.org";

  it("creates prices, a portal configuration and a webhook, and stores them for the mode", async () => {
    const s = fakeStripe();
    const store = memoryStore();
    const r = await connectStripe(s.client, url, "test", store);
    expect(r).toMatchObject({ mode: "test", prices: { created: PRICE_DEFS.length, reused: 0 }, portal: "created", webhook: "created" });
    expect(s.hooks).toHaveLength(1);
    expect(s.hooks[0]).toMatchObject({ url: `${url}/api/webhooks/stripe`, metadata: { app: APP_TAG }, enabled_events: WEBHOOK_EVENTS });
    expect(store.data[settingKey("test", "webhook_secret")]).toBe(s.hooks[0].secret);
    expect(store.data[settingKey("test", "portal_configuration")]).toBe(s.portals[0].id);
    for (const d of PRICE_DEFS) expect(store.data[settingKey("test", `price:${d.env}`)]).toMatch(/^price_/);
    expect(Object.keys(store.data).every((k) => k.startsWith("stripe:test:"))).toBe(true);
  });

  it("reuses everything on a second run instead of duplicating it", async () => {
    const s = fakeStripe();
    const store = memoryStore();
    await connectStripe(s.client, url, "test", store);
    const secret = store.data[settingKey("test", "webhook_secret")];
    s.calls.length = 0;
    const r = await connectStripe(s.client, url, "test", store);
    expect(r).toMatchObject({ prices: { created: 0, reused: PRICE_DEFS.length }, portal: "updated", webhook: "updated" });
    expect(s.calls.filter((c) => c.endsWith("create"))).toEqual([]);
    expect(s.hooks).toHaveLength(1);
    expect(store.data[settingKey("test", "webhook_secret")]).toBe(secret);
  });

  it("replaces a tagged webhook whose signing secret it doesn't have", async () => {
    const s = fakeStripe();
    await connectStripe(s.client, url, "test", memoryStore());
    const orphan = s.hooks[0].id;
    const store = memoryStore(); // e.g. a fresh database
    const r = await connectStripe(s.client, url, "test", store);
    expect(r.webhook).toBe("created");
    expect(s.calls).toContain(`webhook.del:${orphan}`);
    expect(s.hooks).toHaveLength(1);
    expect(store.data[settingKey("test", "webhook_secret")]).toBe(s.hooks[0].secret);
  });

  it("points a new webhook at a new address and leaves other endpoints alone", async () => {
    const s = fakeStripe();
    const store = memoryStore();
    await connectStripe(s.client, url, "test", store);
    const r = await connectStripe(s.client, "https://new.example.org", "test", store);
    expect(r.webhook).toBe("created");
    expect(s.hooks.map((h) => h.url).sort()).toEqual(["https://new.example.org/api/webhooks/stripe", `${url}/api/webhooks/stripe`]);
    expect(store.data[settingKey("test", "webhook_url")]).toBe("https://new.example.org/api/webhooks/stripe");
  });

  it("refuses a non-https address", async () => {
    await expect(connectStripe(fakeStripe().client, "http://localhost:3000", "test", memoryStore())).rejects.toThrow(/https/);
  });
});

describe("stripeMode", () => {
  it("reads test or live from the key", () => {
    expect(stripeMode("sk_test_abc")).toBe("test");
    expect(stripeMode("sk_live_abc")).toBe("live");
    expect(stripeMode("rk_live_abc")).toBe("live");
    expect(stripeMode("")).toBeNull();
  });
});

describe("launchChecks", () => {
  const stripeReady: StripeStatus = {
    mode: "live",
    account: { name: "Quizzery", chargesEnabled: true, detailsSubmitted: true, payoutsEnabled: true },
    webhook: { source: "connected" },
    portal: "connected",
    prices: { configured: 6, total: 6 },
  };
  const ready: LaunchInput = {
    appUrl: "https://quizzery.com",
    appSecret: true,
    brandName: "Quizzery",
    companyName: "Quizzery LLC",
    supportEmail: "help@quizzery.com",
    clerkPublishableKey: "pk_live_x",
    clerkWebhook: false,
    adminCount: 1,
    stripe: stripeReady,
    stripeTax: false,
    resendKey: true,
    emailFrom: "Quizzery <hello@quizzery.com>",
    liveQuizzes: 20,
    totalQuizzes: 20,
    analytics: false,
    cronSecret: false,
  };

  it("has nothing required left when everything is set up", () => {
    expect(remaining(launchChecks(ready))).toEqual([]);
  });

  it("flags test mode, a temporary host, placeholders, no Clerk and no published quizzes", () => {
    const left = remaining(
      launchChecks({
        ...ready,
        appUrl: "https://web-production-1692a.up.railway.app",
        brandName: "Quiz Platform",
        supportEmail: "support@example.com",
        clerkPublishableKey: null,
        stripe: { ...stripeReady, mode: "test", webhook: { source: null }, portal: null },
        resendKey: false,
        liveQuizzes: 0,
      }),
    ).map((c) => c.label);
    expect(left).toEqual(
      expect.arrayContaining([
        "Public address",
        "Brand name",
        "Support email",
        "Sign-in (Clerk)",
        "Stripe key",
        "Payment webhook",
        "Customer Portal (receipts, cancel in two clicks)",
        "Receipts and report links",
        "Published quizzes",
      ]),
    );
  });

  it("requires an activated Stripe account only in live mode", () => {
    const inactive = { ...stripeReady.account!, chargesEnabled: false, payoutsEnabled: false };
    const live = remaining(launchChecks({ ...ready, stripe: { ...stripeReady, account: inactive } })).map((c) => c.label);
    expect(live).toContain("Stripe account activated");
    const test = remaining(launchChecks({ ...ready, stripe: { ...stripeReady, mode: "test", account: inactive } })).map((c) => c.label);
    expect(test).not.toContain("Stripe account activated");
  });

  it("warns when the connected webhook points at an old address", () => {
    const c = launchChecks({ ...ready, stripe: { ...stripeReady, webhook: { source: "connected", staleUrl: "https://old.example.org/api/webhooks/stripe" } } });
    expect(c.find((x) => x.label === "Payment webhook")?.status).toBe("warn");
  });
});
