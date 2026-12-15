import type { Metadata } from "next";
import { LegalPage } from "../legal/Page";
import { STAGING } from "@/lib/siteMode";

const CONTACT = STAGING ? "[contact email to be confirmed]" : "hello@thereadingroutine.ca";

export const metadata: Metadata = { title: "Privacy — The Reading Routine", robots: { index: false, follow: false } };

export default function Privacy() {
  return (
    <LegalPage title="Privacy">
      <h2>Who is responsible</h2>
      <p>
        [TODO: owner: legal entity name and privacy contact]. Email {CONTACT} for any privacy question.
      </p>
      <h2>What we collect</h2>
      <ul>
        <li>About you (the adult): email address, first name, time zone, delivery time, and billing details that our payment provider handles.</li>
        <li>About your child: first name, age, interests, reading progress, placement choices and the feedback you tap after reading.</li>
        <li>Not collected: photos, birth dates, home addresses, or any identifier beyond what the service needs. Nicknames are not collected today.</li>
      </ul>
      <h2>How we use it</h2>
      <p>
        Only to make and send your child&apos;s reading routine, keep their progress right, and run your account. We do not sell it,
        and we do not use it for advertising or profiling.
      </p>
      <h2>Who processes it</h2>
      <p>
        [TODO: owner: confirm each processor from the live configuration before publishing]. Current design, to be verified:
        website and app hosting (Vercel); database and file storage (Supabase, Canadian region); email delivery (Amazon SES,
        Canadian region); payments and subscription billing (Stripe). Chapter books for graduates are written by an AI model
        through Amazon Bedrock&apos;s Canadian region. Bedtime stories are not written by AI, and your child&apos;s details are never
        sent to an AI model for story writing.
      </p>
      <h2>Where it is stored</h2>
      <p>
        [TODO: owner: confirm each provider&apos;s data location and any transfer outside Canada, including Stripe]. Where information
        leaves Canada, we will say so here before you give it to us.
      </p>
      <h2>Consent and email</h2>
      <p>
        Nightly routines and account messages are service emails. We do not currently send marketing email. If we ever do, it
        will be a separate, unticked choice, and every marketing email will have a working unsubscribe link that we honour.
      </p>
      <h2>Analytics and tracking</h2>
      <p>
        [TODO: owner: confirm no analytics or advertising tags are loaded before publishing. A code audit found none.]
      </p>
      <h2>How long we keep it</h2>
      <p>[TODO: owner: set retention periods for account data, progress history, email logs and payment records].</p>
      <h2>Your choices and requests</h2>
      <p>
        You can change your child&apos;s details, pause the reading, or cancel in your account. To ask what we hold, to correct it, or
        to delete your account and your child&apos;s information, email {CONTACT}. [TODO: owner: confirm response time and
        identity check]. This policy is drafted to reflect the BC Personal Information Protection Act and PIPEDA, and must be
        reviewed by a qualified professional before publication.
      </p>
    </LegalPage>
  );
}
