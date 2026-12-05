import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";
import { CATEGORIES, listQuizzes } from "@/lib/quizzes";

export const revalidate = 3600;

/** Public pages only: the directory, topics, quiz landing pages and outcome pages. Never pricing, results or the paywall. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = appUrl();
  const quizzes = await listQuizzes();
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    ...CATEGORIES.map((c) => ({ url: `${base}/category/${c.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...quizzes.flatMap((q) => [
      { url: `${base}/quiz/${q.slug}`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.9 },
      ...q.outcomes.map((o) => ({ url: `${base}/quiz/${q.slug}/results/${o.key}`, lastModified: now, changeFrequency: "monthly" as const, priority: 0.6 })),
    ]),
  ];
}
