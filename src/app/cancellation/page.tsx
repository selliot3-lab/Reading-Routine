import type { Metadata } from "next";
import { LegalPage } from "../legal/Page";
import { STAGING } from "@/lib/siteMode";

export const metadata: Metadata = { title: "Cancellation and refunds — The Reading Routine", robots: { index: false, follow: false } };

export default function Cancellation() {
  return (
    <LegalPage title="Cancellation and refunds">
      <h2>Cancel online, any time</h2>
      <p>
        Open your account and choose “Billing or cancel.” You cancel on our payment provider&apos;s page. No phone call or letter is
        needed. [TODO: owner: confirm the Stripe customer portal cancellation setting is on before charging anyone].
      </p>
      <h2>Monthly renewal</h2>
      <p>
        You can cancel before or after a renewal. Cancelling stops the next renewal, and you are not charged or penalised for
        cancelling. [TODO: owner and legal reviewer: confirm the exact wording against the BC rules in force on the launch date].
      </p>
      <h2>Free trial</h2>
      <p>If you cancel before the trial ends, you will not be charged.</p>
      <h2>Pausing is not cancelling</h2>
      <p>
        “Pause the book” in your account stops new books for your child, and you can restart at any time. Pausing does not cancel
        your billing. To stop billing, cancel.
      </p>
      <h2>Refunds</h2>
      <p>
        [TODO: owner and legal reviewer: state the refund rule for each charge. Nothing here waives any refund or consumer right you
        have by law.] Where a longer billing term is ever offered, it will come with its own notices and refund rules before you pay.
      </p>
      <h2>Getting help</h2>
      <p>Email {STAGING ? "[contact email to be confirmed]" : "hello@thereadingroutine.ca"} and we will reply. [TODO: owner: confirm reply time].</p>
    </LegalPage>
  );
}
