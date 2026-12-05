import "server-only";
import { eq } from "drizzle-orm";
import { db, t } from "@/db";
import { accessLevel } from "./access";
import { getQuiz } from "./quizzes";
import { resultUnlocked } from "./report";

export const SHARE_FORMATS = {
  og: { width: 1200, height: 630 },
  x: { width: 1200, height: 675 },
  story: { width: 1080, height: 1920 },
  square: { width: 1080, height: 1080 },
} as const;
export type ShareFormat = keyof typeof SHARE_FORMATS;

/**
 * What a public share link may show: the quiz and the headline result only.
 * Until the taker has paid (free tools aside) the link shows nothing: it is a 404.
 */
export async function shareInfo(code: string) {
  if (!/^[A-Za-z0-9_-]{6,20}$/.test(code)) return null;
  const [a] = await db().select().from(t.attempts).where(eq(t.attempts.shareCode, code)).limit(1);
  if (!a) return null;
  const quiz = await getQuiz(a.quizSlug);
  if (!quiz) return null;
  const outcome = quiz.outcomes.find((o) => o.key === a.outcomeKey);
  // An unpaid result has no public page or card at all (404), not even "someone took this quiz".
  if (!outcome || !resultUnlocked(quiz, await accessLevel(a))) return null;
  return {
    quiz: { slug: quiz.slug, title: quiz.title, tagline: quiz.tagline, minutes: quiz.minutes },
    outcome: { key: outcome.key, name: outcome.name, tagline: outcome.tagline, emoji: outcome.emoji ?? "✨", summary: outcome.summary },
  };
}
