/**
 * Words that must not appear on any page a visitor sees before finishing a quiz:
 * prices, plans, offers, product names, and claims about what's free or paid.
 * Shared by the content test and the rendered-page test.
 */
export const PRICING_PATTERNS: RegExp[] = [
  /\$\s?\d/,
  /\bpric(e|es|ed|ing)\b/i,
  /\bpremium\b/i,
  /\bsubscri(be|ber|bers|ption|ptions)\b/i,
  /\bpaid\b/i,
  /\bpaywall/i,
  /\b(monthly|annual|yearly|pricing|paid) plans?\b/i,
  /\ball-access\b/i,
  /\bDeep Reports?\b/,
  /\bSnapshots?\b/,
  /\bone-time\b/i,
  /\bbundles?\b/i,
  /\bunlock/i,
  /\bcheckout\b/i,
  /\brefund/i,
  /\bpurchas/i,
  /\bbuy\b/i,
  /\bupgrade/i,
  /\bfull report\b/i,
  /\b(charge for|be charged|charged later)\b/i,
  /\bfree\b/i,
];

/**
 * Ordinary uses of "free" that aren't about our prices (stripped before checking).
 * Keep this list short and specific.
 */
const ALLOWED_FREE = [
  "free time",
  "free evening",
  "free spirit",
  "free-spirited",
  "guilt-free",
  "problem-free",
  "phone-free",
  "run free",
  "free from distractions",
  "feel free to be themselves",
  "free occupation database",
  "free, public-domain",
  "free, confidential",
  "counselor for free",
  "free day",
  "free saturday",
  "free afternoon",
  "to be free and satisfied",
];

/** The pricing words found in a piece of visible text (empty when clean). */
export function pricingWords(text: string): string[] {
  let t = text;
  for (const ok of ALLOWED_FREE) t = t.replace(new RegExp(ok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  const hits: string[] = [];
  for (const re of PRICING_PATTERNS) {
    const m = t.match(re);
    if (m) hits.push(m[0]);
  }
  return hits;
}
