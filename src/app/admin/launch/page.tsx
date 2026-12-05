import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { appUrl } from "@/lib/env";
import { launchChecks, remaining, type CheckStatus, type LaunchCheck } from "@/lib/launch";
import { listQuizzes } from "@/lib/quizzes";
import { stripe } from "@/lib/stripe";
import { stripeMode, stripeStatus } from "@/lib/stripe-setup";
import { AdminAction } from "../AdminButtons";
import { requireAdminPage } from "@/lib/admin";

const BADGE: Record<CheckStatus, { text: string; cls: string }> = {
  done: { text: "Done", cls: "bg-good-soft text-good" },
  todo: { text: "To do", cls: "bg-warn-soft text-warn" },
  warn: { text: "Check", cls: "border border-warn text-warn" },
  optional: { text: "Optional", cls: "bg-paper text-muted border border-line" },
};

/** Everything that has to be true before taking real payments, checked live. */
export default async function LaunchChecklist() {
  await requireAdminPage();
  const url = appUrl();
  const quizzes = await listQuizzes();
  const checks = launchChecks({
    appUrl: url,
    appSecret: (process.env.APP_SECRET ?? "").length >= 32,
    brandName: BRAND.name,
    companyName: BRAND.company,
    supportEmail: BRAND.supportEmail,
    clerkPublishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || null,
    clerkWebhook: !!process.env.CLERK_WEBHOOK_SIGNING_SECRET,
    adminCount: (process.env.ADMIN_EMAILS ?? "").split(",").filter((e) => e.trim()).length,
    stripe: await stripeStatus(stripeMode() ? stripe() : null, url),
    stripeTax: process.env.STRIPE_AUTOMATIC_TAX === "true",
    resendKey: !!process.env.RESEND_API_KEY,
    emailFrom: process.env.EMAIL_FROM ?? null,
    liveQuizzes: quizzes.filter((q) => q.status === "live").length,
    totalQuizzes: quizzes.length,
    analytics: !!(process.env.NEXT_PUBLIC_POSTHOG_KEY || process.env.NEXT_PUBLIC_GA_ID),
    cronSecret: !!process.env.CRON_SECRET,
  });
  const left = remaining(checks);
  const sections = [...new Set(checks.map((c) => c.section))];

  return (
    <div className="max-w-3xl">
      <h1 className="font-serif text-3xl">Launch checklist</h1>
      <p className="mt-2 text-muted">
        {left.length === 0
          ? "Everything required is done. You're ready to take real payments."
          : `${left.length} required step${left.length === 1 ? "" : "s"} left before taking real payments. Most are environment variables on your host; change them there, redeploy, and reload this page.`}
      </p>

      {stripeMode() && (
        <div className="mt-6 rounded-xl border border-line bg-card p-4">
          <p className="text-sm">
            <strong>Connect Stripe</strong> creates (or reuses) the products, the Customer Portal and the payment webhook in the Stripe
            account whose key is set, and stores them for {stripeMode()} mode. Run it again after switching to live keys or changing the
            site&apos;s address.
          </p>
          <div className="mt-3">
            <AdminAction url="/api/admin/stripe/connect" body={{}} label="Connect Stripe" />
          </div>
        </div>
      )}

      {sections.map((section) => (
        <section key={section} className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{section}</h2>
          <ul className="mt-2 divide-y divide-line rounded-xl border border-line bg-card">
            {checks
              .filter((c) => c.section === section)
              .map((c) => (
                <Row key={c.label} check={c} />
              ))}
          </ul>
        </section>
      ))}

      <p className="mt-8 text-sm text-muted">
        The full plan, including the steps only you can do in Stripe, Clerk and your domain registrar, is in{" "}
        <code>docs/LAUNCH.md</code>.
      </p>
    </div>
  );
}

function Row({ check }: { check: LaunchCheck }) {
  const b = BADGE[check.status];
  return (
    <li className="flex gap-3 p-3">
      <span className={`mt-0.5 h-fit shrink-0 rounded-full px-2 py-0.5 text-xs ${b.cls}`}>{b.text}</span>
      <div className="min-w-0">
        <p className="font-medium">
          {check.href ? (
            <Link href={check.href} className="underline">
              {check.label}
            </Link>
          ) : (
            check.label
          )}
          {!check.required && check.status !== "optional" && <span className="ml-2 text-xs text-muted">optional</span>}
        </p>
        <p className="text-sm break-words text-muted">{check.detail}</p>
      </div>
    </li>
  );
}
