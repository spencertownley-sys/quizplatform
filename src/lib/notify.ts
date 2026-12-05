import "server-only";
import type { Attempt } from "@/db/schema";
import type { QuizDefinition } from "./engine/types";
import { resultCopyEmail } from "./email/templates";
import { sendEmail } from "./email/send";
import { resultUrl } from "./links";
import { rateLimit } from "./ratelimit";

/**
 * "Email me a link to my result." Rate-limited per address so the form can't be used to spam someone.
 * The email holds only the private link, never the result itself.
 */
export async function sendResultCopy(attempt: Attempt, quiz: QuizDefinition) {
  if (!attempt.email) return;
  if (!(await rateLimit(`copy:${attempt.email}`, 10, 3600))) return;
  await sendEmail(resultCopyEmail({ to: attempt.email, quizTitle: quiz.title, resultUrl: resultUrl(attempt.id, attempt.accessToken) }));
}
