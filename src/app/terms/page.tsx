import type { Metadata } from "next";
import { LegalPage } from "../legal/Page";
import { STAGING } from "@/lib/siteMode";

export const metadata: Metadata = { title: "Terms — The Reading Routine", robots: { index: false, follow: false } };

export default function Terms() {
  return (
    <LegalPage title="Terms">
      <h2>Who we are</h2>
      <p>
        The Reading Routine is provided by [TODO: owner: legal entity name, registered business name and province of
        registration]. Contact: [TODO: owner: postal address] and {STAGING ? "[contact email to be confirmed]" : "hello@thereadingroutine.ca"}.
      </p>
      <h2>What the service is</h2>
      <p>
        The Reading Routine is independent home practice for children learning to read. It is not made by, endorsed by, or
        affiliated with any school, school board, or structured literacy program such as UFLI. It works alongside school
        instruction and does not replace it. We do not promise any particular result.
      </p>
      <h2>Adult accounts</h2>
      <p>You must be 18 or older, and the parent or guardian of each child you add. Only adults may create accounts.</p>
      <h2>Price, trial and renewal</h2>
      <p>
        [TODO: owner: confirm exact plan names, price per child, currency, trial length, and how sales tax is shown
        (GST/PST/HST or other rules by province, reviewed by a tax professional)]. Subscriptions renew at the end of each
        billing period until you cancel. The exact total, including taxes, is shown before you pay.
      </p>
      <h2>Cancelling and refunds</h2>
      <p>
        See <a href="/cancellation">Cancellation and refunds</a>. Cancelling stops future billing. Pausing the reading in your
        account does not cancel your billing.
      </p>
      <h2>Personal use of the printed books and routines</h2>
      <p>
        You may print and read the books and routines for your own household. Please do not repost, resell, or distribute
        them, or use them with a group (such as a class or a daycare), without our written permission.
      </p>
      <h2>Our content</h2>
      <p>
        We use only original text and artwork that we have the rights to use, and authorised fonts. Nothing here is an
        official printable from any other program.
      </p>
      <h2>Your rights</h2>
      <p>
        Nothing in these terms takes away any right you have under the law where you live, including consumer protection
        laws. In British Columbia, that includes the Business Practices and Consumer Protection Act. [TODO: owner and legal
        reviewer: confirm the BC provisions that apply (BPCPA ss. 18.2 to 18.4, 25.1 and 46 to 49) and any other province&apos;s
        rules before offering the service there.]
      </p>
      <h2>Governing law and changes</h2>
      <p>
        [TODO: owner and legal reviewer: governing law and courts]. We will tell you by email before we make material changes
        to these terms.
      </p>
    </LegalPage>
  );
}
