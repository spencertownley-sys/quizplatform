import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { ClerkProvider } from "@clerk/nextjs";
import { AccountLinks } from "@/components/AccountLinks";
import { Consent, CookieSettingsLink } from "@/components/Consent";
import { BRAND } from "@/lib/brand";
import { appUrl, clerkEnabled, devToolsEnabled } from "@/lib/env";
import "./globals.css";

// No prices, plans or offers in site-wide metadata: they appear only after a quiz is finished.
export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: `${BRAND.name}: personality, relationship and brain quizzes`, template: `%s · ${BRAND.name}` },
  description: "Personality, relationship, brain and style quizzes, grouped by topic. Short, private and no email needed.",
  openGraph: { siteName: BRAND.name, type: "website" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#faf7f2" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const clerk = clerkEnabled();
  const page = (
    <html lang="en">
      <body className="flex min-h-screen flex-col antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:rounded focus:bg-card focus:px-3 focus:py-2">
          Skip to content
        </a>
        <header className="border-b border-line">
          <nav className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
            <Link href="/" className="whitespace-nowrap font-serif text-xl">
              {BRAND.name}
            </Link>
            <div className="flex items-center gap-3 text-sm sm:gap-4">
              <Link href="/" className="text-muted hover:text-ink">
                Quizzes
              </Link>
              <Link href="/reports" className="hidden text-muted hover:text-ink md:inline">
                Find my results
              </Link>
              {(clerk || devToolsEnabled()) && <AccountLinks clerk={clerk} />}
            </div>
          </nav>
        </header>

        <main id="main" className="w-full flex-1">
          {children}
        </main>

        <footer className="mt-16 border-t border-line">
          <div className="mx-auto max-w-5xl px-4 py-8 text-sm text-muted">
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <Link href="/" className="underline hover:text-ink">
                All quizzes
              </Link>
              <Link href="/reports" className="underline hover:text-ink">
                Find my results
              </Link>
              <Link href="/legal/privacy" className="underline hover:text-ink">
                Privacy
              </Link>
              <Link href="/legal/terms" className="underline hover:text-ink">
                Terms
              </Link>
              <CookieSettingsLink />
              <a href={`mailto:${BRAND.supportEmail}`} className="underline hover:text-ink">
                Contact
              </a>
            </div>
            <p className="mt-6 max-w-2xl text-xs">
              Quizzes here are for self-reflection and fun. They are not medical, psychological or professional assessments. If you are in crisis, call or text 988 in the
              US, or your local emergency number.
            </p>
            <p className="mt-2 text-xs">© {new Date().getFullYear()} {BRAND.company}</p>
          </div>
        </footer>
        <Consent gaId={process.env.NEXT_PUBLIC_GA_ID} posthogKey={process.env.NEXT_PUBLIC_POSTHOG_KEY} posthogHost={process.env.NEXT_PUBLIC_POSTHOG_HOST} />
      </body>
    </html>
  );
  return clerk ? <ClerkProvider>{page}</ClerkProvider> : page;
}
