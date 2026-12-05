import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db, t } from "@/db";
import { isOwner } from "@/lib/access";
import { deleteAttempts } from "@/lib/deletion";
import { resultUnlocked } from "@/lib/report";
import { loadResult } from "@/lib/results";
import { getViewer } from "@/lib/viewer";

const NO_STORE = { "Cache-Control": "private, no-store" };

/**
 * The result as JSON, for the person who took the quiz (or holds the link).
 * 404 if they can't see the attempt; 402 until payment is confirmed on the server
 * (Stripe webhook), with no part of the result in the body; then the report model
 * at exactly the level they've paid for.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const loaded = await loadResult(id, new URL(req.url).searchParams.get("k"));
  if (!loaded) return NextResponse.json({ error: "Not found" }, { status: 404, headers: NO_STORE });
  const { quiz, model } = loaded;
  if (!resultUnlocked(quiz, model.level)) {
    return NextResponse.json({ error: "payment_required", quiz: { slug: quiz.slug, title: quiz.title } }, { status: 402, headers: NO_STORE });
  }
  return NextResponse.json({ result: model }, { headers: NO_STORE });
}

/** "Delete this result": the person who took it (same browser or account) can remove it. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [attempt] = await db().select().from(t.attempts).where(eq(t.attempts.id, id)).limit(1);
  if (!attempt || !isOwner(attempt, await getViewer())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  await deleteAttempts([attempt.id]);
  return NextResponse.json({ ok: true });
}
