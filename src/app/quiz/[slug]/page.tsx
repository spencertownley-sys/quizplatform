import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuizRunner } from "@/components/QuizRunner";
import { Chip, Container, QuizCard, RichText } from "@/components/ui";
import { codeQuizzes } from "@/content/quizzes/_registry";
import { BRAND } from "@/lib/brand";
import { toClientQuiz } from "@/lib/engine/client";
import { appUrl } from "@/lib/env";
import { landingDescription, landingTitle, quizJsonLd } from "@/lib/landing";
import { categoryLabel, categorySlug, getQuiz, listQuizzes, takeMinAge } from "@/lib/quizzes";
import { itemCountLabel } from "@/lib/counts";

export const revalidate = 300;

export function generateStaticParams() {
  return codeQuizzes.map((q) => ({ slug: q.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const quiz = await getQuiz((await params).slug);
  if (!quiz) return {};
  const title = landingTitle(quiz);
  const description = landingDescription(quiz);
  return {
    title,
    description,
    alternates: { canonical: `/quiz/${quiz.slug}` },
    openGraph: { title, description, url: `/quiz/${quiz.slug}`, type: "website", siteName: BRAND.name },
    twitter: { card: "summary_large_image", title, description },
  };
}

/**
 * A quiz's landing page: what it measures, how long it takes, how many questions, a Start
 * button, FAQ and structured data. No prices, plans or offers: the options appear only on
 * the result page, after the last answer.
 */
export default async function QuizPage({ params }: { params: Promise<{ slug: string }> }) {
  const quiz = await getQuiz((await params).slug);
  if (!quiz) notFound();
  const all = await listQuizzes();
  const related = (quiz.related ?? []).map((s) => all.find((q) => q.slug === s)).filter((q) => !!q);
  const sampleQuestions = quiz.questions.filter((q) => q.kind !== "attention").slice(0, 3);
  const minAge = takeMinAge(quiz);
  const name = quiz.title.replace(/\s*\(.*\)$/, "");

  return (
    <Container>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(quizJsonLd(quiz, appUrl())).replace(/</g, "\\u003c") }} />
      <article className="space-y-10">
        <header>
          <Link href={`/category/${categorySlug(quiz.category)}`} className="text-xs uppercase tracking-wide text-muted hover:underline">
            {categoryLabel(quiz.category)}
          </Link>
          <h1 className="mt-1 font-serif text-4xl leading-tight sm:text-5xl">{quiz.title}</h1>
          <p className="mt-3 text-lg text-ink-soft">{quiz.description}</p>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="About this quiz">
            <li>
              <Chip>{itemCountLabel(quiz)}</Chip>
            </li>
            <li>
              <Chip>About {quiz.minutes} min</Chip>
            </li>
            <li>
              <Chip>No email needed</Chip>
            </li>
          </ul>
          {minAge === 18 && <p className="mt-3 text-xs text-muted">For adults 18 and over.</p>}
        </header>

        <QuizRunner quiz={toClientQuiz(quiz)} minAge={minAge} />

        {quiz.disclaimer && <p className="rounded-xl bg-card p-4 text-sm text-ink-soft ring-1 ring-line">{quiz.disclaimer}</p>}

        <section className="space-y-4">
          <RichText text={quiz.seo.intro} className="text-lg" />
          <h2 className="font-serif text-2xl">What the {name} measures</h2>
          <RichText text={quiz.seo.measures} />
        </section>

        {sampleQuestions.length > 0 && (
          <section>
            <h2 className="font-serif text-2xl">Sample questions</h2>
            <ul className="mt-3 space-y-2">
              {sampleQuestions.map((q) => (
                <li key={q.id} className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
                  {q.text}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <h2 className="font-serif text-2xl">Possible results</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {quiz.outcomes.map((o) => (
              <li key={o.key}>
                <Link href={`/quiz/${quiz.slug}/results/${o.key}`} className="flex items-center gap-2 rounded-xl border border-line bg-card px-4 py-3 hover:border-ink">
                  {o.emoji && <span className="text-xl">{o.emoji}</span>}
                  <span>
                    <span className="block font-semibold">{o.name}</span>
                    <span className="block text-xs text-muted">{o.tagline}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-serif text-2xl">Where it comes from</h2>
          <RichText text={quiz.seo.origin} />
        </section>

        {quiz.seo.faqs.length > 0 && (
          <section>
            <h2 className="font-serif text-2xl">Questions people ask</h2>
            <div className="mt-3 divide-y divide-line rounded-2xl border border-line bg-card">
              {quiz.seo.faqs.map((f) => (
                <details key={f.q} className="group p-4">
                  <summary className="cursor-pointer list-none font-semibold">
                    <span className="mr-2 inline-block transition group-open:rotate-90">›</span>
                    {f.q}
                  </summary>
                  <p className="mt-2 text-sm text-ink-soft">{f.a}</p>
                </details>
              ))}
            </div>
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
      </article>
    </Container>
  );
}
