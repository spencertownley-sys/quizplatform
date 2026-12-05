import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { AllAccessCheckout } from "@/components/AllAccessCheckout";
import { BuyButton } from "@/components/BuyButton";
import { PaymentPoller } from "@/components/PaymentPoller";
import { TrackOnMount } from "@/components/TrackOnMount";
import { CertificateLink, CompareInvite, DeleteResultButton, EmailCapture, RefundButton, ReviewForm, ShareButtons } from "@/components/actions";
import {
  AbilityBlock,
  ChartBlock,
  CrisisBanner,
  DeepBlock,
  ExtrasBlock,
  MatchesBlock,
  PerformanceBlock,
  QuadrantMap,
  RankingBlock,
  ReviewBlock,
  ScoresBlock,
  ScreenerBlock,
} from "@/components/report";
import { Container, QuizCard, RichText } from "@/components/ui";
import { db, t } from "@/db";
import { viewerAge } from "@/lib/age-server";
import { signUpPath } from "@/lib/auth";
import { variantLabel } from "@/lib/experiments";
import { REFUND_DAYS } from "@/lib/fulfill";
import { PRODUCTS, SNAPSHOT_TEST, atLeast, formatCents, sellableBundles } from "@/lib/products";
import { listQuizzes, onSale, reportMinAge, sellsReports } from "@/lib/quizzes";
import { resultUnlocked } from "@/lib/report";
import { loadResult } from "@/lib/results";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function ResultPage({
  params,
  searchParams,
}: {
  params: Promise<{ attemptId: string }>;
  searchParams: Promise<{ k?: string; paid?: string }>;
}) {
  const [{ attemptId }, { k, paid }] = await Promise.all([params, searchParams]);
  const loaded = await loadResult(attemptId, k);
  if (!loaded) notFound();
  const { attempt, quiz, viewer, owner, model, variants } = loaded;
  const token = k ?? attempt.accessToken; // owners can always build links; others came with k
  const level = model.level;
  const paidQuiz = sellsReports(quiz);
  const selling = paidQuiz && onSale(quiz);
  const waitingForPayment = paid === "1" && paidQuiz && level === "free";
  // Nothing about the result is on this page until payment is confirmed on the server (webhook).
  const unlocked = resultUnlocked(quiz, level);
  const variant = variantLabel(variants);

  const age = await viewerAge(viewer.guestId);
  const oldEnough = age.age !== null && age.age >= reportMinAge(quiz);

  // Buyer context: this attempt's purchases, and how much this person has bought before.
  const buyer = [viewer.userId ? eq(t.purchases.userId, viewer.userId) : undefined, viewer.guestId ? eq(t.purchases.guestSessionId, viewer.guestId) : undefined].filter(
    (c) => c !== undefined,
  );
  const [mine, monthCount, reviews, all] = await Promise.all([
    buyer.length
      ? db()
          .select()
          .from(t.purchases)
          .where(and(or(...buyer), inArray(t.purchases.status, ["paid", "refunded"])))
          .orderBy(desc(t.purchases.paidAt))
      : Promise.resolve([]),
    db()
      .select({ n: sql<number>`count(*)::int` })
      .from(t.purchases)
      .where(and(eq(t.purchases.status, "paid"), gte(t.purchases.paidAt, new Date(Date.now() - 30 * 86_400_000))))
      .then((r) => r[0]?.n ?? 0),
    db()
      .select()
      .from(t.reviews)
      .where(and(eq(t.reviews.quizSlug, quiz.slug), eq(t.reviews.status, "approved")))
      .orderBy(desc(t.reviews.createdAt))
      .limit(3),
    listQuizzes(),
  ]);
  const thisPurchase = mine.find((p) => p.attemptId === attempt.id && p.status === "paid");
  const paidCount = mine.filter((p) => p.status === "paid" && p.product !== "all_access").length;
  const spent = mine.filter((p) => p.status === "paid" && p.product !== "all_access").reduce((s, p) => s + (p.amountCents ?? 0), 0);
  const hasReview = thisPurchase ? (await db().select({ id: t.reviews.id }).from(t.reviews).where(eq(t.reviews.purchaseId, thisPurchase.id)).limit(1)).length > 0 : true;
  const comparisons = owner ? await db().select().from(t.comparisons).where(or(eq(t.comparisons.attemptA, attempt.id), eq(t.comparisons.attemptB, attempt.id))) : [];

  const onSaleSlugs = new Set(all.filter(onSale).map((q) => q.slug));
  const bundle = sellableBundles(onSaleSlugs).find((b) => b.included.includes(quiz.slug));
  const related = (quiz.related ?? []).map((s) => all.find((q) => q.slug === s)).filter((q) => !!q);
  const snapshotPrice = variants.snapshot_price === "199" ? SNAPSHOT_TEST.priceLabel : PRODUCTS.snapshot.priceLabel;
  const pdfHref = `/api/report/${attempt.id}/pdf?k=${encodeURIComponent(token)}`;
  const shareTitle = `I got ${model.outcome.name} on the ${quiz.title}`;
  const resultPath = `/result/${attempt.id}?k=${encodeURIComponent(token)}`;
  const risk = model.flags.includes("risk_item");

  // The paywall appears only here, after the last answer. It shows the options and nothing about the result.
  const paywall = paidQuiz && level !== "deep" && !waitingForPayment && (
    <section id="unlock" className="scroll-mt-4 rounded-3xl border border-line bg-card p-6">
      <TrackOnMount event="paywall_view" params={{ slug: quiz.slug, level, variant }} />
      {!selling ? (
        <>
          <h2 className="font-serif text-2xl">Results for this quiz open soon</h2>
          <p className="mt-1 text-sm text-muted">Your answers are scored and saved. Keep this page&apos;s link and come back: your result will be here.</p>
        </>
      ) : !oldEnough ? (
        <>
          <h2 className="font-serif text-2xl">Results for this quiz are for adults</h2>
          <p className="mt-1 text-sm text-muted">Results here are for people {reportMinAge(quiz)} and over.</p>
        </>
      ) : (
        <>
          <h2 className="font-serif text-2xl">{level === "snapshot" ? "Go deeper" : "Choose how to see your result"}</h2>
          <p className="mt-1 text-sm text-muted">
            {level === "snapshot" ? "Upgrade for the difference." : "Your answers are scored and saved."} Reports are a one-time payment with a {REFUND_DAYS}-day refund.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {level === "free" && (
              <div className="flex flex-col rounded-2xl border border-line p-4">
                <p className="font-semibold">
                  {PRODUCTS.snapshot.name} · {snapshotPrice}
                </p>
                <p className="mt-1 flex-1 text-sm text-muted">Your result, {PRODUCTS.snapshot.blurb.charAt(0).toLowerCase() + PRODUCTS.snapshot.blurb.slice(1)}</p>
                <p className="mt-2 text-xs text-muted">One-time payment. No subscription.</p>
                <div className="mt-3">
                  <BuyButton product="snapshot" attemptId={attempt.id} token={token} slug={quiz.slug} label={`Get Snapshot, ${snapshotPrice}`} />
                </div>
              </div>
            )}
            <div className="flex flex-col rounded-2xl border-2 border-ink p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-accent">Most popular</p>
              <p className="font-semibold">
                {PRODUCTS.deep.name} · {level === "snapshot" ? formatCents(PRODUCTS.deep.cents - PRODUCTS.snapshot.cents) : PRODUCTS.deep.priceLabel}
              </p>
              <p className="mt-1 flex-1 text-sm text-muted">
                {level === "snapshot" ? "Upgrade for the difference: your full personalized report and PDF." : `Your result, ${PRODUCTS.deep.blurb.charAt(0).toLowerCase() + PRODUCTS.deep.blurb.slice(1)}`}
              </p>
              <p className="mt-2 text-xs text-muted">One-time payment. No subscription.</p>
              <div className="mt-3">
                <BuyButton
                  product="deep"
                  attemptId={attempt.id}
                  token={token}
                  slug={quiz.slug}
                  primary
                  label={level === "snapshot" ? `Upgrade, ${formatCents(PRODUCTS.deep.cents - PRODUCTS.snapshot.cents)}` : `Get Deep Report, ${PRODUCTS.deep.priceLabel}`}
                />
              </div>
            </div>
          </div>
          {bundle && level === "free" && (
            <div className="mt-4 flex flex-col gap-3 rounded-2xl bg-paper p-4 sm:flex-row sm:items-center">
              <div className="flex-1 text-sm">
                <p className="font-semibold">
                  {bundle.name} · {PRODUCTS.bundle.priceLabel} once
                </p>
                <p className="text-muted">
                  Deep Reports for {bundle.included.length} quizzes, this one included:{" "}
                  {bundle.included.map((s) => all.find((q) => q.slug === s)?.title ?? s).join(", ")}. Take the others whenever you like.
                </p>
              </div>
              <div className="sm:w-44">
                <BuyButton product="bundle" bundleKey={bundle.key} slug={quiz.slug} returnTo={resultPath} label={`Get bundle, ${PRODUCTS.bundle.priceLabel}`} />
              </div>
            </div>
          )}
          <div className="mt-4 rounded-2xl border border-line p-4">
            <p className="font-semibold">
              {PRODUCTS.all_access.name} · {PRODUCTS.all_access.priceLabel}
            </p>
            <p className="mt-1 text-sm text-muted">
              {PRODUCTS.all_access.blurb} A separate monthly plan, never added to a one-time purchase. Needs a free account so you can cancel in two clicks.
              {paidCount >= 1 ? ` You've spent ${formatCents(spent)} on reports so far.` : ""}
            </p>
            <div className="mt-3 max-w-md">
              <AllAccessCheckout priceLabel={PRODUCTS.all_access.priceLabel} returnTo={resultPath} />
            </div>
          </div>
          <div className="mt-5 space-y-2 border-t border-line pt-4 text-xs text-muted">
            {monthCount >= 25 && <p>{monthCount.toLocaleString("en-US")} reports bought in the last 30 days.</p>}
            {reviews.length >= 3 && (
              <ul className="space-y-2">
                {reviews.map((r) => (
                  <li key={r.id}>
                    <span className="text-ink">{"★".repeat(r.rating)}</span> “{r.body}”, {r.displayName}
                  </li>
                ))}
              </ul>
            )}
            <p>
              <Link href="/legal/refunds" className="underline">
                Refunds and cancellation
              </Link>
            </p>
          </div>
        </>
      )}
    </section>
  );

  return (
    <Container>
      <article className="space-y-10">
        <TrackOnMount event="result_view" params={{ slug: quiz.slug, ...(unlocked ? { outcome: model.outcome.key } : {}), variant }} />
        {risk && <CrisisBanner />}

        <header>
          <Link href={`/quiz/${quiz.slug}`} className="text-xs uppercase tracking-wide text-muted hover:underline">
            {quiz.title}
          </Link>
          {unlocked ? (
            <>
              {model.outcome.emoji && <p className="mt-3 text-6xl">{model.outcome.emoji}</p>}
              <h1 className="mt-2 font-serif text-5xl leading-tight">{model.outcome.name}</h1>
              {model.outcome.tagline && <p className="mt-2 text-lg text-ink-soft">{model.outcome.tagline}</p>}
              <p className="mt-4 text-lg">{model.outcome.summary}</p>
            </>
          ) : (
            <>
              <h1 className="mt-2 font-serif text-5xl leading-tight">You finished the {quiz.title}</h1>
              <p className="mt-4 text-lg text-ink-soft">Your answers are scored and saved privately. Your result appears on this page once you choose an option below.</p>
            </>
          )}
          {quiz.disclaimer && <p className="mt-4 text-xs text-muted">{quiz.disclaimer}</p>}
        </header>

        {waitingForPayment && <PaymentPoller />}

        {paid === "1" && level !== "free" && paidQuiz && (
          <section className="rounded-2xl border border-good/40 bg-good-soft p-5">
            <p className="font-semibold text-good">Thank you! Your {level === "deep" ? "Deep Report" : "Snapshot"} is unlocked below.</p>
            <p className="mt-1 text-sm">
              Your receipt has a permanent link to this report.{" "}
              {!viewer.userId && (
                <>
                  <Link href={signUpPath(`/result/${attempt.id}?k=${encodeURIComponent(token)}`)} className="underline">
                    Save it to a free dashboard
                  </Link>{" "}
                  to keep all your results in one place.
                </>
              )}
            </p>
          </section>
        )}

        {unlocked && (
          <section className="space-y-3">
            <ShareButtons code={attempt.shareCode} title={shareTitle} />
          </section>
        )}

        {unlocked ? (
          <>
            {model.screener && <ScreenerBlock model={model} source={model.screener.source} />}
            {model.performance && <PerformanceBlock model={model} />}
            {model.quadrant && <QuadrantMap q={model.quadrant} />}
            {model.chart && <ChartBlock model={model} />}
            {model.ability && <AbilityBlock model={model} />}
            <MatchesBlock model={model} />
            {paidQuiz && <ScoresBlock model={model} />}
            <RankingBlock model={model} />
            <ExtrasBlock model={model} />
            {model.snapshot.length > 0 && (
              <section className="space-y-2">
                <h2 className="font-serif text-2xl">Key points</h2>
                <ul className="list-disc space-y-1 pl-5">
                  {model.snapshot.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </section>
            )}
            {paidQuiz && <DeepBlock model={model} />}
            <ReviewBlock model={model} />
            {paywall}
          </>
        ) : (
          paywall
        )}

        {level !== "free" && paidQuiz && (
          <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5">
            <p className="font-semibold">Keep your report</p>
            {quiz.structure === "ability" && level === "deep" ? (
              <CertificateLink href={pdfHref} />
            ) : (
              <a href={pdfHref} className="self-start rounded-full border border-ink px-4 py-2 text-sm">
                Download PDF
              </a>
            )}
            {thisPurchase && owner && (
              <div className="space-y-3 border-t border-line pt-3">
                {!hasReview && (
                  <details>
                    <summary className="cursor-pointer text-sm underline">Leave a review</summary>
                    <div className="mt-3">
                      <ReviewForm purchaseId={thisPurchase.id} />
                    </div>
                  </details>
                )}
                {thisPurchase.paidAt && Date.now() - thisPurchase.paidAt.getTime() < REFUND_DAYS * 86_400_000 && (
                  <RefundButton purchaseId={thisPurchase.id} label={`Not happy? Refund within ${REFUND_DAYS} days`} />
                )}
              </div>
            )}
          </section>
        )}

        {quiz.compare && owner && unlocked && (
          <section className="rounded-2xl border border-line bg-card p-5">
            <h2 className="font-serif text-xl">{quiz.compare.invite}</h2>
            <p className="mt-1 text-sm text-muted">
              They take the same quiz. When they finish, the comparison report shows both results side by side, where you match and where you differ:{" "}
              {PRODUCTS.comparison.priceLabel}, once, for both of you.
            </p>
            <div className="mt-3">
              <CompareInvite attemptId={attempt.id} other={quiz.compare.other} />
            </div>
            {comparisons.filter((c) => c.attemptB).length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {comparisons
                  .filter((c) => c.attemptB)
                  .map((c) => (
                    <li key={c.id}>
                      <Link href={`/compare/${c.id}?k=${encodeURIComponent(c.accessToken)}`} className="underline">
                        See your comparison ({c.completedAt?.toLocaleDateString("en-US", { dateStyle: "medium" })})
                      </Link>
                    </li>
                  ))}
              </ul>
            )}
          </section>
        )}

        {owner && !attempt.email && (
          <section className="rounded-2xl border border-line bg-card p-5">
            <p className="mb-3 text-sm">Want a link to this result in your inbox? Optional.</p>
            <EmailCapture attemptId={attempt.id} token={token} />
          </section>
        )}

        {model.quiz.method && (
          <section className="space-y-2">
            <h2 className="font-serif text-2xl">How this quiz works</h2>
            <RichText text={model.quiz.method} className="text-sm text-ink-soft" />
          </section>
        )}

        {related.length > 0 && (
          <section>
            <h2 className="font-serif text-2xl">Try next</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {related.map((q) => (
                <QuizCard key={q!.slug} quiz={q!} emoji={q!.outcomes[0]?.emoji} />
              ))}
            </div>
          </section>
        )}

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-muted">
          <span>
            Taken {attempt.completedAt.toLocaleDateString("en-US", { dateStyle: "medium" })}. This page is private: only you and people you give the link to can see it.
          </span>
          {owner && <DeleteResultButton attemptId={attempt.id} />}
        </footer>
      </article>
    </Container>
  );
}
