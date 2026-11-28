import { NextResponse } from "next/server";
import { adminUser } from "@/lib/admin";
import { appUrl } from "@/lib/env";
import { stripe } from "@/lib/stripe";
import { connectStripe, stripeMode } from "@/lib/stripe-setup";

/** "Connect Stripe" on /admin/launch: creates or reuses prices, the portal configuration and the webhook. */
export async function POST() {
  if (!(await adminUser())) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const mode = stripeMode();
  if (!mode) return NextResponse.json({ error: "Add STRIPE_SECRET_KEY to the server's environment first." }, { status: 400 });
  try {
    return NextResponse.json(await connectStripe(stripe(), appUrl(), mode));
  } catch (err) {
    console.error("Connect Stripe failed", err);
    return NextResponse.json({ error: err instanceof Error ? err.message : "Stripe setup failed" }, { status: 502 });
  }
}
