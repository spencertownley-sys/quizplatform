import { categoryLabel, categorySlug } from "./categories";
import type { QuizDefinition } from "./engine/types";
import { itemCountLabel } from "./counts";

/**
 * Title, description and structured data for a quiz's landing page. Kept pure so tests can
 * check every quiz: no prices, plans, offers or result data in any of it.
 */

export const clip = (s: string, max: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[\s,;:.]+$/, "")}…`;
};

/** "Big Five Personality Test: 60 questions, 12 min" (the layout appends the brand). */
export const landingTitle = (q: QuizDefinition) => `${q.title}: ${itemCountLabel(q)}, ${q.minutes} min`;

export const landingDescription = (q: QuizDefinition) => clip(q.description, 160);

export function quizJsonLd(q: QuizDefinition, base: string) {
  const url = `${base}/quiz/${q.slug}`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Quiz",
        "@id": `${url}#quiz`,
        name: q.title,
        description: q.description,
        url,
        inLanguage: "en",
        timeRequired: `PT${q.minutes}M`,
        about: { "@type": "Thing", name: categoryLabel(q.category) },
        educationalUse: "self-assessment",
      },
      ...(q.seo.faqs.length
        ? [
            {
              "@type": "FAQPage",
              "@id": `${url}#faq`,
              mainEntity: q.seo.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
            },
          ]
        : []),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Quizzes", item: `${base}/` },
          { "@type": "ListItem", position: 2, name: categoryLabel(q.category), item: `${base}/category/${categorySlug(q.category)}` },
          { "@type": "ListItem", position: 3, name: q.title, item: url },
        ],
      },
    ],
  };
}

/** Outcome pages describe a possible result in general terms, never anyone's own result. */
export const outcomeDescription = (q: QuizDefinition, o: QuizDefinition["outcomes"][number]) =>
  clip(`${o.tagline} ${o.about.replace(/^[-#*\s]+/gm, "")}`, 160);
