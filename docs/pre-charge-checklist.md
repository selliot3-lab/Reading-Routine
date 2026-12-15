# Pre-charge review checklist

Status: draft. Do not charge anyone, and do not deploy the legal drafts, until every item below is done.
Run `npm run launch:check`: it must pass, and it is only a check for open TODO markers.
Nothing in this checklist has been certified by a lawyer, accountant or regulator.

## Owner facts (fill in the TODO markers)
- [ ] Legal entity name, registration, province, postal address, contact details
- [ ] Market: Canada only, or named provinces/countries. New provinces or countries need their own review.
- [ ] Currency and exact plan: name, price per child, trial length
- [ ] Sales tax: GST/PST/HST or other rules for each province served. Confirm the exact total, including taxes, shown before payment (Stripe Tax or an equivalent, configured by the owner).
- [ ] Each processor from the live configuration (Vercel, Supabase, Amazon SES, Stripe, Amazon Bedrock) and where each stores data, including any transfer outside Canada
- [ ] Retention periods for account data, progress history, email logs and payment records
- [ ] Privacy contact, response time and identity check for requests

## Product and billing (audit before charging)
- [ ] Stripe Checkout (`src/app/api/signup/route.ts`): confirm mode, trial and price IDs in live mode. Paid checkout stays disabled until this is signed off.
- [ ] Stripe customer portal: cancellation enabled, self-serve, and reached from "Billing or cancel" in the account
- [ ] Receipts and a durable contract confirmation (order summary, terms, cancellation steps) sent after payment. Not verified in code yet: confirm Stripe receipts or add one.
- [ ] Disclosure shown before paying: seller and contact, exact total including taxes, cadence and renewal, trial end, access, cancellation and refunds, and the difference between pausing reading and cancelling billing
- [ ] Adult-only signup: the signup form asks the adult to confirm they are 18 or older, and the parent or guardian of each child
- [ ] No child accounts or child-facing sign-in
- [ ] No analytics, advertising pixels or tracking tags (audit found none in the code; confirm in the deployed site)
- [ ] Service emails only. No marketing list exists. Any future marketing email needs its own unticked consent, consent records and a working unsubscribe honoured under CRTC rules (https://crtc.gc.ca/eng/com500/faq500.htm).

## Legal review (counsel)
- [ ] Terms, Privacy and Cancellation and refunds reviewed against BPCPA (BC) ss. 18.2 to 18.4, 25.1 and 46 to 49 and the BC renewal-cancellation rules in force on the launch date (https://www.bclaws.gov.bc.ca/civix/document/id/complete/statreg/04002_04)
- [ ] Privacy reviewed against BC PIPA and PIPEDA, using the OPC consent guidance (https://www.priv.gc.ca/en/privacy-topics/privacy-for-businesses/appropriate-handling-of-personal-information/collecting-personal-information-and-consent/consent/gl_omc_201805/)
- [ ] Refund rules for each charge stated. No blanket no-refund or rights waiver.
- [ ] Content rights: original text and art, authorised fonts, no UFLI logo or official printables
- [ ] Personal household use licence reviewed. No repost, resale or group distribution without permission.
- [ ] Tax and any new province or country: reviewed by a professional, not assumed

## Product checks on a real device
- [ ] FAQ navigation and keyboard use on a phone and a desktop
- [ ] Cancellation link reached from the account on a phone
- [ ] iPhone printing steps verified on a real iPhone before the FAQ states them
- [ ] Parent pilot of the reading copy and the two-turn email

## Sign-off
- [ ] Sarah (founder) has read and confirmed each page and the disclosure
- [ ] Counsel sign-off recorded (date and reviewer)
