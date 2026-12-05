import type { Metadata } from "next";
import Link from "next/link";
import { Container, QuizCard } from "@/components/ui";
import { BRAND } from "@/lib/brand";
import { appUrl } from "@/lib/env";
import { CATEGORIES, listQuizzes } from "@/lib/quizzes";

export const revalidate = 300;

const title = `${BRAND.name}: every quiz, by topic`;
const description = "Personality, relationship, brain, career, style and wellbeing quizzes, grouped by topic. See what each one measures and how long it takes.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", type: "website" },
};

/** The site root is a plain directory of quizzes: no marketing, no offers. Each card opens that quiz's landing page. */
export default async function Home() {
  const quizzes = await listQuizzes();
  const groups = CATEGORIES.map((c) => ({ c, items: quizzes.filter((q) => q.category === c.name) })).filter((g) => g.items.length > 0);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: title,
    itemListElement: groups
      .flatMap((g) => g.items)
      .map((q, i) => ({ "@type": "ListItem", position: i + 1, name: q.title, url: `${appUrl()}/quiz/${q.slug}` })),
  };

  return (
    <Container wide>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <header>
        <h1 className="font-serif text-4xl sm:text-5xl">Quizzes</h1>
        <p className="mt-2 text-ink-soft">
          {quizzes.length} quizzes in {groups.length} topics. Open one to see what it measures, how many questions it has and how long it takes.
        </p>
        <nav aria-label="Topics" className="mt-5 flex flex-wrap gap-2">
          {groups.map(({ c, items }) => (
            <a key={c.slug} href={`#${c.slug}`} className="rounded-full border border-line bg-card px-3 py-1 text-sm hover:border-ink">
              <span aria-hidden>{c.emoji}</span> {c.label} <span className="text-muted">{items.length}</span>
            </a>
          ))}
        </nav>
      </header>

      <div className="mt-4 space-y-12">
        {groups.map(({ c, items }) => (
          <section key={c.slug} id={c.slug} aria-labelledby={`${c.slug}-heading`} className="scroll-mt-6 pt-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <h2 id={`${c.slug}-heading`} className="font-serif text-2xl">
                <span aria-hidden>{c.emoji}</span> {c.label}
              </h2>
              <Link href={`/category/${c.slug}`} className="text-sm text-muted underline-offset-2 hover:text-ink hover:underline">
                About {c.label.toLowerCase()} quizzes
              </Link>
            </div>
            <p className="mt-2 text-sm text-muted">{c.blurb}</p>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((q) => (
                <li key={q.slug}>
                  <QuizCard quiz={q} emoji={q.outcomes[0]?.emoji} showCategory={false} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Container>
  );
}
