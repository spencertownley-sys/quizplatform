# Launch plan: from preview to taking real payments

The site is built and running on Railway. This is everything left between that preview and charging real customers, in order. Each step says who does it: **You** for steps that need your accounts, money, identity or judgement, and **Claude** for steps I can do from a session.

`/admin/launch` checks most of this live and shows what's left. Use it as you go.

## How people pay: Stripe Checkout

Stripe is already built in, so it's the easiest option. Buyers go to Stripe's hosted checkout page, which shows:

- **Cards**
- **Apple Pay and Google Pay**, automatically on devices that support them (on by default in Stripe → Settings → Payment methods)
- **Link**, Stripe's saved-card checkout

Google Pay isn't a payment processor on its own; it runs inside a processor like Stripe, so you get it with Stripe. Stripe also handles card security (PCI), the monthly All-Access billing, the "cancel in two clicks" Customer Portal, refunds and disputes.

**What it costs:** Stripe charges per successful payment, 2.9% + 30¢ for standard US cards (check stripe.com/pricing for your country). That fixed 30¢ matters at these prices:

| Product | Price | Stripe fee (approx.) | You keep |
| --- | --- | --- | --- |
| Snapshot | $0.99 | $0.33 | $0.66 |
| Deep Report | $2.99 | $0.39 | $2.60 |
| Bundle | $4.99 | $0.44 | $4.55 |
| All-Access (monthly) | $9.99 | $0.59 | $9.40 |

Deep Reports, bundles and All-Access keep far more of each sale. Watch the Snapshot-to-Deep mix in `/admin`. The `snapshot_price` experiment tests $1.99.

## Phase 1: test payments on the preview (about 30 minutes of your time)

Nothing here charges real money.

1. **Point Railway at `main`.** You: Railway → project `quizplatform` → service `web` → Settings → Source → Branch → `main`. Or reconnect the Railway connector in claude.ai settings and ask Claude to do it.
2. **Create a Stripe account.** You: sign up at stripe.com. Stay in test mode, copy the **secret key** (Developers → API keys, starts `sk_test_`), and add it in Railway → `web` → Variables as `STRIPE_SECRET_KEY`.
3. **Create a Clerk app for sign-in.** You: sign up at clerk.com and create an application (email plus Google is a good default). Copy both keys into Railway Variables: `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_test_…`) and `CLERK_SECRET_KEY` (`sk_test_…`).
4. **Make yourself the admin.** You: in Railway Variables, set `ADMIN_EMAILS` to the email you'll sign in with.
5. **Let Railway redeploy.** Saving variables triggers a new deploy. Wait for it to go green (a few minutes).
6. **Connect Stripe.** You: sign in on the site → `/admin/launch` → **Connect Stripe**. It creates the products, the Customer Portal and the payment webhook in your Stripe account and stores them. It's safe to click again.
7. **Publish one quiz to test with.** You: `/admin/quizzes` → read one quiz → **Publish**. Only published quizzes sell reports.
8. **Buy everything with Stripe's test card.** You, or Claude in a session: card `4242 4242 4242 4242`, any future expiry, any CVC. Check each of these:
   - Snapshot, then the Deep upgrade: the report unlocks and the receipt shows
   - a comparison report and a bundle
   - All-Access: subscribe, then cancel from the dashboard in two clicks
   - a refund from `/admin/purchases`: the report locks again

While the key is in test mode, anyone with the link can unlock reports with the test card. Keep the link to yourself until Phase 4.

## Phase 2: make it yours (brand, domain, email)

9. **Pick a brand name and domain.** You (Claude can suggest names and check which domains are free). Buy the domain at any registrar, for about $10–15 a year.
10. **Point the domain at Railway.** You: Railway → `web` → Settings → Networking → Custom Domain, then add the DNS record it shows at your registrar. Then set these Railway Variables and redeploy:
    - `NEXT_PUBLIC_APP_URL=https://yourdomain.com`
    - `NEXT_PUBLIC_BRAND_NAME`
    - `NEXT_PUBLIC_COMPANY_NAME` (your legal name or LLC)
    - `NEXT_PUBLIC_SUPPORT_EMAIL` (an inbox you read)
11. **Reconnect Stripe.** You: `/admin/launch` → **Connect Stripe**. This moves the webhook to the new address.
12. **Set up email.** You: create a Resend account, add your domain and its DNS records, then set `RESEND_API_KEY` and `EMAIL_FROM="Brand <hello@yourdomain.com>"`. Without this, guests who close the tab can't get back to what they bought. For a free support inbox, use your registrar's email forwarding (Cloudflare Email Routing, for example) to your Gmail.
13. **Switch Clerk to production.** You: Clerk → create the production instance on your domain, add its DNS records, and swap the two Clerk keys for the `pk_live_`/`sk_live_` ones. Development instances show a banner and are meant for testing.

## Phase 3: content, legal and tax

14. **Review and publish the quizzes.** You: `/admin/quizzes`. Each quiz lists what to check under reviewer notes. Start with your 5–10 strongest. A bundle goes on sale once 3 of its quizzes are live.
15. **Two facts to verify.** You: the career test's pay and outlook figures against bls.gov/ooh, and the WHO's terms for showing the ASRS screener.
16. **Legal review.** You (with a lawyer): the terms, privacy, refunds and All-Access checkout. US auto-renewal laws (California, New York and others) have specific rules for subscriptions. The site already shows price, renewal and how to cancel beside the button, with an unchecked consent box.
17. **Sales tax on digital goods.** You (with an accountant): some US states and many countries tax digital products. If you need to collect it, turn on Stripe Tax (about 0.5% per transaction) and set `STRIPE_AUTOMATIC_TAX=true`. If you'd rather not handle tax at all, a "merchant of record" such as Paddle or Lemon Squeezy collects and files it for you, at a higher fee and with checkout changes.
18. **Business basics.** You: Stripe will ask whether you're an individual or a company. An LLC and a separate bank account are optional but common.

## Phase 4: go live

19. **Activate Stripe.** You: Stripe dashboard → activate your account (business details, identity, bank account for payouts). Set the **statement descriptor** to your brand so buyers recognize the charge. Unclear descriptors cause chargebacks.
20. **Switch to live keys.** You: replace `STRIPE_SECRET_KEY` with the `sk_live_` key in Railway and let it redeploy. Then `/admin/launch` → **Connect Stripe** again. Live mode gets its own products and webhook.
21. **Make one real purchase.** You: buy a $0.99 Snapshot with your own card, check the receipt email, then refund it from `/admin/purchases`.
22. **Confirm the checklist.** `/admin/launch` should say nothing required is left.
23. **Announce it.**

## Phase 5: after launch

- **Analytics:** set `NEXT_PUBLIC_POSTHOG_KEY` (you have PostHog; Claude can find the project key) to see traffic and the funnel. It loads only after cookie consent.
- **Win-back emails:** set `CRON_SECRET`, then add a Railway cron (Claude can set it up) that calls `/api/cron/winback` daily.
- **Backups:** turn on backups for the Postgres service in Railway.
- **Disputes:** Stripe emails you about chargebacks. Respond before the deadline in the email; if you don't, you lose the dispute automatically.
- **Weekly:** check `/admin` metrics, purchases, refunds and review moderation.
- **More quizzes:** the other 80 from the catalog. Start them in `/admin/quizzes` from the catalog template, with no deploy needed.

## Running costs (roughly)

| Service | Cost |
| --- | --- |
| Railway (app + Postgres) | usage-based, about $5–20/month at low traffic |
| Stripe | per payment (above), no monthly fee |
| Clerk, Resend, PostHog | free tiers cover early traffic |
| Domain | about $10–15/year |
