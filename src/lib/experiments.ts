import { createHash } from "node:crypto";
import type { QuizDefinition } from "./engine/types";

/**
 * A/B tests from the requirements doc. Assignment is deterministic per guest
 * (same browser, same variant) and recorded on attempts and purchases.
 * Turn tests on with EXPERIMENTS=snapshot_price,email_timing.
 * There is no paywall, preview or subscription-timing test any more: every result of a
 * quiz that sells reports stays private until payment is confirmed (src/lib/report.ts),
 * and the paywall after the last question always shows every option.
 */
export const EXPERIMENTS = {
  /** $0.99 vs. $1.99 Snapshot. Needs Stripe (or fake payments locally). */
  snapshot_price: ["99", "199"],
  /** Optional email capture before vs. after the result. */
  email_timing: ["before", "after"],
} as const;

export type ExperimentKey = keyof typeof EXPERIMENTS;
export type Variants = Partial<Record<ExperimentKey, string>>;

const enabled = () => new Set((process.env.EXPERIMENTS ?? "").split(",").map((s) => s.trim()).filter(Boolean));

export function variantFor(key: ExperimentKey, guestId: string | null): string {
  const options = EXPERIMENTS[key];
  if (!guestId) return options[0];
  const h = createHash("sha256").update(`${key}:${guestId}`).digest();
  return options[h[0] % options.length];
}

/** The variants that apply to this guest on this quiz. Control (first option) when a test is off. */
export function variantsFor(guestId: string | null, _quiz?: QuizDefinition): Variants {
  const on = enabled();
  const v: Variants = {};
  for (const key of Object.keys(EXPERIMENTS) as ExperimentKey[]) {
    if (key === "snapshot_price" && !process.env.STRIPE_SECRET_KEY && !process.env.DEV_FAKE_PAYMENTS) continue;
    if (on.has(key)) v[key] = variantFor(key, guestId);
  }
  return v;
}

export const variantLabel = (v: Variants | null | undefined) =>
  Object.entries(v ?? {})
    .map(([k, val]) => `${k}=${val}`)
    .sort()
    .join(";");
