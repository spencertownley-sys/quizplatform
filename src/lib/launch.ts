import type { StripeStatus } from "./stripe-setup";

/** Everything the launch checklist looks at, gathered by /admin/launch. Pure so it can be tested. */
export interface LaunchInput {
  appUrl: string;
  appSecret: boolean;
  brandName: string;
  companyName: string;
  supportEmail: string;
  clerkPublishableKey: string | null;
  clerkWebhook: boolean;
  adminCount: number;
  stripe: StripeStatus;
  stripeTax: boolean;
  resendKey: boolean;
  emailFrom: string | null;
  liveQuizzes: number;
  totalQuizzes: number;
  analytics: boolean;
  cronSecret: boolean;
}

export type CheckStatus = "done" | "todo" | "warn" | "optional";

export interface LaunchCheck {
  section: "Site" | "Accounts" | "Payments" | "Email" | "Content" | "Extras";
  label: string;
  status: CheckStatus;
  /** What it means or what to do, in one or two sentences. */
  detail: string;
  /** Needed before taking real payments (optional checks never block). */
  required: boolean;
  /** Where to fix it, when that's a page in this app. */
  href?: string;
}

const placeholder = (s: string) => /example\.(com|org)|yourdomain/i.test(s);

export function launchChecks(i: LaunchInput): LaunchCheck[] {
  const checks: LaunchCheck[] = [];
  const add = (c: LaunchCheck) => checks.push(c);
  const host = (() => {
    try {
      return new URL(i.appUrl).host;
    } catch {
      return "";
    }
  })();

  // Site
  if (!i.appUrl.startsWith("https://") || /localhost|127\.0\.0\.1/.test(host)) {
    add({ section: "Site", label: "Public address", status: "todo", required: true, detail: `NEXT_PUBLIC_APP_URL is ${i.appUrl || "not set"}. Set it to the site's https address and redeploy.` });
  } else if (host.endsWith(".up.railway.app") || host.endsWith(".vercel.app")) {
    add({ section: "Site", label: "Public address", status: "warn", required: true, detail: `${host} works for testing. Before launch, point your own domain at it (Clerk production sign-in and email both need one), update NEXT_PUBLIC_APP_URL, redeploy and reconnect Stripe.` });
  } else {
    add({ section: "Site", label: "Public address", status: "done", required: true, detail: host });
  }
  add({ section: "Site", label: "Link-signing secret", status: i.appSecret ? "done" : "todo", required: true, detail: i.appSecret ? "APP_SECRET is set." : "Set APP_SECRET to 32+ random characters." });
  add({
    section: "Site",
    label: "Brand name",
    status: i.brandName === "Quiz Platform" ? "todo" : "done",
    required: true,
    detail: i.brandName === "Quiz Platform" ? "Still the placeholder. Set NEXT_PUBLIC_BRAND_NAME and NEXT_PUBLIC_COMPANY_NAME, then redeploy." : `${i.brandName} (${i.companyName}).`,
  });
  add({
    section: "Site",
    label: "Support email",
    status: placeholder(i.supportEmail) ? "todo" : "done",
    required: true,
    detail: placeholder(i.supportEmail) ? "Set NEXT_PUBLIC_SUPPORT_EMAIL to an inbox you read. Stripe requires contact details on the site, and receipts link to it." : i.supportEmail,
  });

  // Accounts
  if (!i.clerkPublishableKey) {
    add({ section: "Accounts", label: "Sign-in (Clerk)", status: "todo", required: true, detail: "Add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY. Needed for All-Access, dashboards and this admin area." });
  } else if (i.clerkPublishableKey.startsWith("pk_test_")) {
    add({ section: "Accounts", label: "Sign-in (Clerk)", status: "warn", required: true, detail: "Using a Clerk development instance (shows a development banner). Create a production instance on your domain and swap in its keys before launch." });
  } else {
    add({ section: "Accounts", label: "Sign-in (Clerk)", status: "done", required: true, detail: "Production instance." });
  }
  add({ section: "Accounts", label: "Admins", status: i.adminCount > 0 ? "done" : "todo", required: true, detail: `${i.adminCount} address${i.adminCount === 1 ? "" : "es"} in ADMIN_EMAILS.` });
  add({
    section: "Accounts",
    label: "Clerk webhook",
    status: i.clerkWebhook ? "done" : "optional",
    required: false,
    detail: i.clerkWebhook ? "CLERK_WEBHOOK_SIGNING_SECRET is set." : "Backstop for claiming guest purchases at sign-up; the dashboard also claims them on load.",
  });

  // Payments
  const s = i.stripe;
  if (!s.mode) {
    add({ section: "Payments", label: "Stripe key", status: "todo", required: true, detail: "Add STRIPE_SECRET_KEY (start with the sk_test_ key), redeploy, then come back and click Connect Stripe." });
  } else {
    add({
      section: "Payments",
      label: "Stripe key",
      status: s.error ? "todo" : s.mode === "test" ? "warn" : "done",
      required: true,
      detail: s.error
        ? `Stripe rejected the key: ${s.error}`
        : s.mode === "test"
          ? "Test mode: no real money moves, and anyone can unlock reports with Stripe's test card. Test everything, then swap in the sk_live_ key and click Connect Stripe again."
          : "Live mode.",
    });
    if (s.account) {
      add({
        section: "Payments",
        label: "Stripe account activated",
        status: s.account.chargesEnabled && s.account.payoutsEnabled ? "done" : "todo",
        required: s.mode === "live",
        detail:
          s.account.chargesEnabled && s.account.payoutsEnabled
            ? `${s.account.name ?? "Your account"} can take payments and receive payouts.`
            : "Finish account activation in the Stripe dashboard (business details, identity, bank account) to accept live payments.",
      });
    }
    add({
      section: "Payments",
      label: "Payment webhook",
      status: s.webhook.source === null ? "todo" : s.webhook.staleUrl ? "warn" : "done",
      required: true,
      detail:
        s.webhook.source === null
          ? "Not connected. Click Connect Stripe. Without it, paid reports don't unlock."
          : s.webhook.staleUrl
            ? `Points at ${s.webhook.staleUrl}. Click Connect Stripe to point it at this address.`
            : s.webhook.source === "env"
              ? "Using STRIPE_WEBHOOK_SECRET from the environment."
              : "Connected.",
    });
    add({
      section: "Payments",
      label: "Customer Portal (receipts, cancel in two clicks)",
      status: s.portal ? "done" : "todo",
      required: true,
      detail: s.portal ? "Configured." : "Click Connect Stripe.",
    });
    add({
      section: "Payments",
      label: "Products and prices",
      status: s.prices.configured === s.prices.total ? "done" : "optional",
      required: false,
      detail:
        s.prices.configured === s.prices.total
          ? "All products are set up in Stripe."
          : `${s.prices.configured} of ${s.prices.total} set up. Checkout still works (it uses an inline price), but Connect Stripe gives tidier Stripe reports.`,
    });
  }
  add({
    section: "Payments",
    label: "Apple Pay and Google Pay",
    status: "optional",
    required: false,
    detail: "Stripe Checkout shows them automatically when they're on in Stripe → Settings → Payment methods (usually on by default).",
  });
  add({
    section: "Payments",
    label: "Sales tax (Stripe Tax)",
    status: i.stripeTax ? "done" : "optional",
    required: false,
    detail: i.stripeTax ? "Automatic tax is on." : "Ask your accountant whether you must collect tax on digital goods where your buyers live. If so, set up Stripe Tax and set STRIPE_AUTOMATIC_TAX=true.",
  });

  // Email
  add({
    section: "Email",
    label: "Receipts and report links",
    status: i.resendKey && i.emailFrom && !placeholder(i.emailFrom) ? "done" : "todo",
    required: true,
    detail:
      i.resendKey && i.emailFrom && !placeholder(i.emailFrom)
        ? `Sending as ${i.emailFrom}.`
        : "Add RESEND_API_KEY and EMAIL_FROM on a domain you verified in Resend. Until then, guests who close the tab can't get back to what they bought.",
  });

  // Content
  add({
    section: "Content",
    label: "Published quizzes",
    status: i.liveQuizzes > 0 ? "done" : "todo",
    required: true,
    href: "/admin/quizzes",
    detail:
      i.liveQuizzes > 0
        ? `${i.liveQuizzes} of ${i.totalQuizzes} are live and selling reports.`
        : `None of the ${i.totalQuizzes} quizzes are published, so nothing is for sale. Read each one and click Publish.`,
  });

  // Extras
  add({ section: "Extras", label: "Analytics", status: i.analytics ? "done" : "optional", required: false, detail: i.analytics ? "GA4 or PostHog is set." : "Add NEXT_PUBLIC_POSTHOG_KEY or NEXT_PUBLIC_GA_ID to see traffic and the funnel (loaded only after cookie consent)." });
  add({ section: "Extras", label: "Win-back emails", status: i.cronSecret ? "done" : "optional", required: false, detail: i.cronSecret ? "CRON_SECRET is set; make sure something calls /api/cron/winback daily." : "Set CRON_SECRET and schedule a daily call to /api/cron/winback." });

  return checks;
}

/** Required checks not yet done (a "warn" still needs attention before launch). */
export const remaining = (checks: LaunchCheck[]) => checks.filter((c) => c.required && c.status !== "done");
