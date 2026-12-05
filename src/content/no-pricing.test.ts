/**
 * Spencer's rule: nothing about prices, plans or offers appears before a quiz is finished.
 * This checks every quiz's public copy (cards, landing pages, outcome pages, FAQ and
 * structured data); src/test/public-pages.http.test.ts checks the rendered pages.
 * Question items are the quiz itself (e.g. "Negotiate the price of a deal") and are not
 * marketing copy, so they're not checked here.
 */
import { describe, expect, it } from "vitest";
import { toClientQuiz } from "@/lib/engine/client";
import { landingDescription, landingTitle, outcomeDescription, quizJsonLd } from "@/lib/landing";
import { CATEGORIES } from "@/lib/categories";
import { pricingWords } from "@/test/pricing-words";
import { codeQuizzes } from "./quizzes/_registry";

function publicCopy(q: (typeof codeQuizzes)[number]): [string, string][] {
  return [
    ["title", q.title],
    ["tagline", q.tagline],
    ["description", q.description],
    ["disclaimer", q.disclaimer ?? ""],
    ["instructions", q.instructions ?? ""],
    ["seo.intro", q.seo.intro],
    ["seo.measures", q.seo.measures],
    ["seo.origin", q.seo.origin],
    ...q.seo.faqs.flatMap((f, i) => [[`faq ${i} q`, f.q], [`faq ${i} a`, f.a]] as [string, string][]),
    ...q.outcomes.flatMap((o) => [[`outcome ${o.key} name`, o.name], [`outcome ${o.key} tagline`, o.tagline], [`outcome ${o.key} about`, o.about]] as [string, string][]),
    ["landing title", landingTitle(q)],
    ["landing description", landingDescription(q)],
    ["JSON-LD", JSON.stringify(quizJsonLd(q, "https://example.com"))],
    ...q.outcomes.map((o) => [`outcome ${o.key} meta description`, outcomeDescription(q, o)] as [string, string]),
  ];
}

describe("no pricing before a quiz is finished", () => {
  it("the word list catches pricing copy and allows ordinary words", () => {
    expect(pricingWords("Reports start at $0.99, one-time.")).not.toEqual([]);
    expect(pricingWords("Get the Deep Report")).not.toEqual([]);
    expect(pricingWords("A free result every time")).not.toEqual([]);
    expect(pricingWords("No hidden subscription")).not.toEqual([]);
    expect(pricingWords("They love their free time and a self-report snapshot.")).toEqual([]);
  });

  it.each(codeQuizzes.map((q) => [q.slug, q] as const))("%s: public copy has no pricing words", (_slug, q) => {
    const found = publicCopy(q).flatMap(([field, text]) => pricingWords(text).map((w) => `${field}: "${w}"`));
    expect(found).toEqual([]);
  });

  it("category names and blurbs have no pricing words", () => {
    for (const c of CATEGORIES) expect(pricingWords(`${c.label} ${c.blurb}`)).toEqual([]);
  });

  it("every landing page has a unique title and description, and Quiz structured data", () => {
    const titles = new Set(codeQuizzes.map(landingTitle));
    const descriptions = new Set(codeQuizzes.map(landingDescription));
    expect(titles.size).toBe(codeQuizzes.length);
    expect(descriptions.size).toBe(codeQuizzes.length);
    for (const q of codeQuizzes) {
      expect(landingDescription(q).length).toBeLessThanOrEqual(160);
      const graph = quizJsonLd(q, "https://example.com")["@graph"] as { "@type": string; offers?: unknown; timeRequired?: string }[];
      const quiz = graph.find((n) => n["@type"] === "Quiz");
      expect(quiz?.timeRequired).toBe(`PT${q.minutes}M`);
      expect(JSON.stringify(graph)).not.toMatch(/"offers"|"price"|isAccessibleForFree/);
    }
  });
});

describe("the quiz runner gets nothing that reveals a result", () => {
  it.each(codeQuizzes.map((q) => [q.slug, q] as const))("%s: client quiz has no outcomes, weights, answers or report text", (_slug, q) => {
    const json = JSON.stringify(toClientQuiz(q));
    for (const o of q.outcomes) {
      expect(json).not.toContain(o.summary);
      for (const s of o.deep) expect(json).not.toContain(s.body.slice(0, 60));
    }
    expect(json).not.toMatch(/"weights"|"correct"|"explanation"|"outcomes"|"dimension"|"leaning"|midpoint/);
  });
});
