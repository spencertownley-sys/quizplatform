# Notes for Claude

Quiz platform: results are shown only after payment ($0.99 Snapshot, $2.99 Deep, $1.99 comparison, $4.99 bundles, $9.99/mo All-Access); screeners and the reaction time test are free tools. See README.md and docs/REQUIREMENTS.md. Writing quiz content: docs/CONTENT_GUIDE.md.

## Non-negotiables
- No pricing before a quiz is finished: no prices, plans, "free"/"paid" claims, product names or offers on the directory, category, landing or outcome pages, nav, footer, meta, OG or JSON-LD. Prices appear only on the result page after the last answer. `src/test/pricing-words.ts` is the word list; `src/content/no-pricing.test.ts` and `npm run test:http` enforce it.
- No result before payment: nothing about a result (name, score, type, teaser, preview, chart, share card, email, analytics) leaves the server until a purchase is marked paid by the Stripe webhook (`buildReport` → `lockedModel`). No midpoint reveals, no blurred previews.
- A one-time purchase must never enroll anyone in a subscription. All-Access is its own product, its own button, its own checkout.
- Subscription checkout must show price, monthly renewal and how to cancel next to the pay button, with an unchecked consent box. Cancel stays two clicks (dashboard or receipt email → Stripe Customer Portal).
- No dark patterns: no fake timers, fake viewer counts or reviews, pre-checked boxes, or hidden cancellation. Social proof shows real numbers only.
- Screeners (structure "screener", isScreener) are always free, never paywalled, published wording unchanged, crisis resources on risk items.
- No licensed IP in quizzes or reports: no Harry Potter/Hogwarts, Disney, Pokémon, MBTI, CliftonStrengths or "5 Love Languages" names (`lintQuiz` blocks them). Original items; public-domain scales (IPIP, VVIQ, Rosenberg, PHQ-9, GAD-7) are fine.
- Score on the server only (`scoreQuiz` validates answers). Never trust client-computed results.
- Paid text is never sent to a browser that hasn't paid: `buildReport` leaves it out of the model. Keep it that way; `src/lib/lib.test.ts` checks it.
- Don't show percentiles or IQ-style estimates until a quiz has ~1,000 takers (`NORM_MIN`).
- Only `live` quizzes sell reports; content ships as `draft` until a person publishes it in /admin.

## Stack quirks
- Next.js 16: middleware is `src/proxy.ts`; `params`/`searchParams`/`cookies()` are async. Docs ship in `node_modules/next/dist/docs`.
- Clerk Core 3 (`@clerk/nextjs` v7): `<SignedIn>`/`<SignedOut>` are removed; use `<Show when="signed-in">`. Route matchers are deprecated: check access in pages and routes (`requireUser`, `adminUser`, ownership checks).
- Clerk is optional in development: without keys, `src/lib/auth.ts` uses a dev sign-in cookie. Always go through `currentUser()`/`currentUserId()`, never Clerk's `auth()` directly.
- Drizzle, not Prisma. Edit `src/db/schema.ts`, then `npm run db:generate` and check the SQL (backfill before NOT NULL).
- `db()` and `stripe()` connect lazily so `next build` works without secrets. The quiz registry falls back to code definitions when the database is unreachable.
- Quiz files are registered in a generated `src/content/quizzes/_registry.ts` (`npm run content:registry`).
- Payment fulfilment lives in `src/lib/fulfill.ts` and is shared by the Stripe webhook and dev fake payments; keep handlers idempotent.
- Stripe IDs (prices, portal configuration, webhook secret) come from env vars first, then the `settings` table that "Connect Stripe" (`/admin/launch`, `src/lib/stripe-setup.ts`) fills per test/live mode. Read them with `stripeSetting()`.
- Launch steps for the owner: `docs/LAUNCH.md`; live status: `/admin/launch` (`src/lib/launch.ts`).

## Checks before committing
`npm test && npm run lint && npm run build`. For flow changes, also run `npm run e2e` against `npm run dev` with `DEV_FAKE_PAYMENTS=1 ALLOW_DRAFT_SALES=true DEV_ADMIN=1` (truncate the dev database first).
