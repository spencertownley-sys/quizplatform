/**
 * Rendered-page checks against a running production build. Skipped unless TEST_BASE_URL is set;
 * `npm run test:http` builds nothing itself: run `npm run build` first, then it starts the server
 * on a throwaway Postgres (TEST_DATABASE_URL, which it wipes), runs this file and stops it.
 *
 * (a) Every public page type renders with no pricing words in its visible text, head tags or
 *     structured data.
 * (b) Finishing a quiz shows the paywall and nothing about the result; the result APIs answer
 *     402 (or 404) until payment is confirmed on the server, and only then show the result.
 *
 * Legal pages (/legal/terms, /legal/refunds) are excluded from (a): they must describe purchases
 * and cancellation. They state no amounts.
 */
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { pricingWords } from "./pricing-words";

const base = process.env.TEST_BASE_URL?.replace(/\/$/, "");
const dbUrl = process.env.TEST_DATABASE_URL;
const PAID_QUIZ = "big-five-personality-test"; // published by scripts/test-http.mjs

const decode = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&nbsp;/g, " ");

/** What a visitor or a crawler reads: visible text, head metadata and JSON-LD. Not the React payload. */
export function readable(html: string) {
  const jsonLd = [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
  const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "";
  const metas = [...html.matchAll(/<meta\s+[^>]*(?:name|property)="([^"]+)"[^>]*content="([^"]*)"/g)]
    .filter((m) => /description|og:|twitter:/.test(m[1]))
    .map((m) => m[2]);
  const body = html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<template[\s\S]*?<\/template>/g, " ")
    .replace(/<[^>]+>/g, " ");
  return { title: decode(title), text: decode([title, ...metas, body, jsonLd].join("\n")).replace(/\s+/g, " ") };
}

class Browser {
  jar = new Map<string, string>();
  async fetch(path: string, init: RequestInit = {}) {
    const res = await fetch(`${base}${path}`, {
      redirect: "manual",
      ...init,
      headers: { ...(init.headers ?? {}), cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ") },
    });
    for (const c of res.headers.getSetCookie()) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      this.jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    return res;
  }
  post(path: string, body: unknown) {
    return this.fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  }
}

describe.skipIf(!base)("public pages and result access (running server)", async () => {
  const { codeQuizzes } = await import("@/content/quizzes/_registry");
  const { CATEGORIES } = await import("@/lib/categories");

  const pages: [string, number][] = [
    ["/", 200],
    ...CATEGORIES.map((c) => [`/category/${c.slug}`, 200] as [string, number]),
    ...codeQuizzes.map((q) => [`/quiz/${q.slug}`, 200] as [string, number]),
    ...codeQuizzes.map((q) => [`/quiz/${q.slug}/results/${q.outcomes[0].key}`, 200] as [string, number]),
    ["/reports", 200],
    ["/legal/privacy", 200],
    ["/this-page-does-not-exist", 404],
  ];

  it.each(pages)("%s has no pricing words", async (path, status) => {
    const res = await new Browser().fetch(path);
    expect(res.status).toBe(status);
    const { text } = readable(await res.text());
    expect(pricingWords(text)).toEqual([]);
  });

  it("quiz landing pages have a Start button, length, question count, FAQ and Quiz JSON-LD", async () => {
    const q = codeQuizzes.find((x) => x.slug === PAID_QUIZ)!;
    const html = await (await new Browser().fetch(`/quiz/${q.slug}`)).text();
    const { text, title } = readable(html);
    expect(text).toContain("Start the quiz");
    expect(text).toContain(`About ${q.minutes} min`);
    expect(text).toMatch(/\d+ questions/);
    expect(text).toContain("Questions people ask");
    expect(html).toContain('"@type":"Quiz"');
    expect(title).toContain(q.title);
    expect(html).toMatch(/property="og:image" content="[^"]*opengraph-image/);
  });

  it("the old pricing and marketing URLs 301 to the directory", async () => {
    for (const path of ["/pricing", "/quizzes"]) {
      const res = await new Browser().fetch(path);
      expect(res.status).toBe(301);
      expect(new URL(res.headers.get("location")!, base).pathname).toBe("/");
    }
  });

  it("sitemap and robots: public pages only; results and the paywall stay out of search", async () => {
    const sitemap = await (await new Browser().fetch("/sitemap.xml")).text();
    expect(sitemap).toContain(`/quiz/${PAID_QUIZ}</loc>`);
    expect(sitemap).not.toMatch(/\/(pricing|quizzes|result|s|compare|dashboard)[/<]/);
    const robots = await (await new Browser().fetch("/robots.txt")).text();
    expect(robots).toMatch(/Disallow: \/result\//);
    expect(robots).toMatch(/Disallow: \/s\//);
  });

  it("admin pages 404 for visitors with none of the page in the response (not even the React payload)", async () => {
    const q = codeQuizzes.find((x) => x.slug === PAID_QUIZ)!;
    const reportText = q.outcomes.flatMap((o) => o.deep.map((s) => s.title));
    for (const path of ["/admin", "/admin/quizzes", `/admin/quizzes/${q.slug}`, "/admin/purchases", "/admin/emails", "/admin/reviews", "/admin/launch"]) {
      const html = await new Browser().fetch(path);
      expect(html.status, path).toBe(404);
      // A client-side navigation asks for the React payload instead (Next redirects it to ?_rsc=…).
      const rsc = await fetch(`${base}${path}`, { headers: { RSC: "1" } });
      for (const body of [await html.text(), await rsc.text()]) {
        expect(body, path).not.toContain('"deep":[');
        expect(body, path).not.toContain("Purchase conversion");
        for (const title of reportText) expect(body, path).not.toContain(title);
      }
    }
  });

  describe.skipIf(!dbUrl)("finishing a quiz", async () => {
    process.env.DATABASE_URL = dbUrl;
    const { eq } = await import("drizzle-orm");
    const { db, t } = await import("@/db");
    const { markPaid } = await import("@/lib/fulfill");
    const quiz = codeQuizzes.find((x) => x.slug === PAID_QUIZ)!;
    const names = quiz.outcomes.flatMap((o) => [o.name, o.summary]);
    const answers = Object.fromEntries(quiz.questions.map((q, i) => [q.id, q.kind === "likert" || q.kind === "attention" ? (i % 5) + 1 : null]));

    it("shows only the options until the webhook confirms payment, then the result", async () => {
      const me = new Browser();
      expect((await me.post("/api/age", { birthYear: 1990 })).status).toBe(200);
      const done = await me.post("/api/attempts", { slug: quiz.slug, answers });
      expect(done.status).toBe(200);
      const raw = await done.text();
      for (const n of names) expect(raw).not.toContain(n);
      const { id, token } = JSON.parse(raw) as { id: string; token: string };
      expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["id", "token"]);

      // The page after the last question: the paywall, with prices, and nothing about the result.
      const page = await me.fetch(`/result/${id}?k=${encodeURIComponent(token)}`);
      expect(page.status).toBe(200);
      expect(page.headers.get("x-robots-tag")).toContain("noindex");
      const html = await page.text();
      expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"/);
      for (const n of names) expect(html).not.toContain(n);
      const { text } = readable(html);
      expect(text).toContain("$0.99");
      expect(text).toContain("$2.99");
      expect(text).toContain("$9.99/month");
      expect(text).toMatch(/renews automatically every month/);

      // Result APIs: 402 for the owner, 404 for strangers, no midpoint preview.
      for (const path of [`/api/attempts/${id}`, `/api/attempts/${id}?k=${encodeURIComponent(token)}`]) {
        const res = await me.fetch(path);
        expect(res.status).toBe(402);
        const body = await res.text();
        for (const n of names) expect(body).not.toContain(n);
      }
      expect((await new Browser().fetch(`/api/attempts/${id}`)).status).toBe(404);
      expect((await me.fetch(`/api/report/${id}/pdf?k=${encodeURIComponent(token)}`)).status).toBe(402);
      const preview = await me.post("/api/attempts/preview", { slug: quiz.slug, answers });
      expect([404, 405]).toContain(preview.status);
      expect(await preview.text()).not.toContain("leaning");

      const [row] = await db().select().from(t.attempts).where(eq(t.attempts.id, id));
      expect((await new Browser().fetch(`/s/${row.shareCode}`)).status).toBe(404);
      expect((await new Browser().fetch(`/api/og/${row.shareCode}`)).status).toBe(404);
      for (const c of me.jar.values()) for (const n of names) expect(decodeURIComponent(c)).not.toContain(n);

      // A pending checkout is not payment.
      const sessionId = `cs_test_${randomUUID()}`;
      await db().insert(t.purchases).values({ product: "deep", attemptId: id, guestSessionId: row.guestSessionId, quizSlug: quiz.slug, status: "pending", stripeSessionId: sessionId, amountCents: 299, currency: "usd" });
      expect((await me.fetch(`/api/attempts/${id}`)).status).toBe(402);

      // What the Stripe webhook does once Stripe confirms the payment.
      await markPaid({ stripeSessionId: sessionId, paymentIntentId: "pi_test", amountCents: 299, currency: "usd" });
      const outcome = quiz.outcomes.find((o) => o.key === row.outcomeKey)!;
      const api = await me.fetch(`/api/attempts/${id}`);
      expect(api.status).toBe(200);
      expect(((await api.json()) as { result: { outcome: { name: string } } }).result.outcome.name).toBe(outcome.name);
      expect(await (await me.fetch(`/result/${id}?k=${encodeURIComponent(token)}`)).text()).toContain(outcome.name);
      expect((await new Browser().fetch(`/s/${row.shareCode}`)).status).toBe(200);
    });
  });
});
