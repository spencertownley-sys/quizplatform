import type { Metadata } from "next";
import Link from "next/link";
import { FindReportsForm } from "@/components/actions";
import { Container } from "@/components/ui";

export const metadata: Metadata = {
  title: "Find my results",
  description: "Get an email with links to every result saved with your email address.",
  robots: { index: false, follow: true },
};

export default function FindReports() {
  return (
    <Container>
      <h1 className="font-serif text-4xl">Find my results</h1>
      <p className="mt-2 text-ink-soft">
        Enter the email you used when you finished a quiz or at checkout. We&apos;ll send a link to each result saved with it. Links never expire.
      </p>
      <div className="mt-6">
        <FindReportsForm />
      </div>
      <p className="mt-6 text-sm text-muted">
        Took a quiz without giving an email? Your results are saved in the browser you used. <Link href="/dashboard" className="underline">Create an account</Link> there
        to keep them everywhere.
      </p>
    </Container>
  );
}
