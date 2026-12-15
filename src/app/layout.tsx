import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource/grand-hotel/400.css";
import "@fontsource/dm-sans/400.css";
import "@fontsource/dm-sans/700.css";
import "@fontsource/bodoni-moda/500.css";
import "@fontsource/andika/400.css";
import "./globals.css";
import { STAGING } from "@/lib/siteMode";

export const metadata: Metadata = {
  title: "The Reading Routine — 15 minutes of reading together, every day",
  description:
    "A nightly reading routine made for your child, by Sarah, a public school teacher and a mom. Your child reads a little book at their level to you, then you read them a bedtime story. Real reading together.",
  robots: STAGING ? { index: false, follow: false } : undefined,
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-CA">
      <body>
        {STAGING && (
          <div className="staging-banner" role="note">
            Private preview for review. This is not the public site. Sign-ups, payments and emails are switched off. Personalised stories and private book delivery are not live in this preview.
          </div>
        )}
        <header className="site-header">
          <div className="container">
            <Link href="/" className="brand" aria-label="The Reading Routine home">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/approved-logo.png" alt="The Reading Routine logo" width={104} height={66} />
            </Link>
            <nav className="nav" aria-label="Main">
              <Link href="/#teacher">Made by a teacher</Link>
              <Link href="/research">The research</Link>
              <Link href="/#how">How it works</Link>
              {!STAGING && <Link href="/#pricing">Pricing</Link>}
              {!STAGING && <Link href="/account">Sign in</Link>}
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="container">
            <span>© {new Date().getFullYear()} The Reading Routine · Made in Canada by a teacher and mom {!STAGING && "· Your family's data is stored in Canada"}</span>
            <span>
              <Link href="/faq">Questions</Link> · <Link href="/cancellation">Cancellation</Link> · <Link href="/privacy">Privacy</Link> · <Link href="/terms">Terms</Link>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
