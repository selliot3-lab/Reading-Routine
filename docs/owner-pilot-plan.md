# Owner pilot plan: test-mode journey on this app, no charges

Status: plan and safety code only. Nothing here has been run against Stripe, a database, storage or an inbox. No keys are in this repo, and none should be pasted into chat or logs.

## Goal

Prove the real customer journey on a machine the owner controls, using Stripe **test mode** only:

1. Parent signs up (Canada only, as the live guard already requires) and reaches Stripe Checkout in test mode.
2. The real webhook (delivered by the Stripe CLI) syncs the subscription.
3. Entitlement follows the subscription: a trialing or active parent receives tonight's routine; a cancelled one does not.
4. Cancellation goes through the real Stripe customer portal.
5. Sign-in link works from the outbox email.
6. Nightly content renders for one fixture family, with one sample PDF the owner has authorised.

## What is real and what is simulated

| Step | Real Stripe test mode | Simulated locally | Notes |
|---|---|---|---|
| Checkout session | Yes, once the owner has a `sk_test_` key | No | Test card numbers are Stripe's documented test values, not real cards. |
| Webhook delivery | Yes, through `stripe listen` (test mode) | No | The CLI forwards test-mode events to localhost. |
| Customer portal cancellation | Yes, in test mode | No | The portal must be enabled in the Stripe test dashboard first (owner action). |
| Live-mode refusal | No | Yes: `tests/pilot-safety.test.ts` signs a live-mode event with a fixture secret | This proves the refusal path, not Stripe's behaviour. |
| Entitlement after checkout/cancel | Depends on the step above | Can be forced with `stripe trigger` or a test-mode subscription update | Both are still test mode. |

Nothing in the plan calls the live Stripe API. Live keys are refused by code when `PILOT_MODE=1`.

## Safety rules (implemented)

- `PILOT_MODE=1` turns on the rules. It is off by default, and when off the behaviour is unchanged.
- `src/lib/pilot.ts`: in pilot mode, a missing key, a `sk_live_`, `rk_live_` or `pk_live_` key, or any non-`sk_test_` key is refused before a Stripe client is created (`getStripe` in `src/lib/stripe.ts`).
- The webhook (`src/app/api/stripe/webhook/route.ts`) refuses any event with `livemode: true` in pilot mode, before it touches the database.
- `ownerAllowed()` denies everyone unless pilot mode is on, the visitor is signed in, and their email is on `PILOT_OWNER_EMAILS`. No pilot-only page is wired to it yet (see gaps).
- The live paid signup guard is untouched: `PAID_SIGNUP_COUNTRIES` still fails closed and `src/lib/markets.ts` is unchanged.

## Required from the owner (names only; set locally, never committed)

| Variable | Purpose | Source |
|---|---|---|
| `SITE_STAGING=0` | Enables signup, webhook and cron. Staging is the default and must be turned off explicitly for the pilot. | Owner sets locally |
| `PILOT_MODE=1` | Turns on the pilot safety rules. | Owner sets locally |
| `PILOT_OWNER_EMAILS` | Owner email(s) allowed to use owner-only pilot pages. | Owner sets locally |
| `STRIPE_SECRET_KEY` | Must start `sk_test_`. | Owner copies from the Stripe **test-mode** dashboard into a local `.env` (gitignored) |
| `STRIPE_WEBHOOK_SECRET` | Must start `whsec_`. | Printed by `stripe listen` for the test session |
| `STRIPE_PRICE_FIRST_CHILD`, `STRIPE_PRICE_SIBLING` | Test-mode recurring Price IDs. The amounts are set in the owner's Stripe test dashboard and are not written in the repo. | Owner creates in test mode |
| `TRIAL_DAYS` | Defaults to 14. | Optional |
| `DATABASE_URL` | Local Postgres for the pilot. Not Supabase. | Owner runs a local Postgres (for example, a Docker container) |
| `SESSION_SECRET` | At least 32 random characters. | Owner generates locally |
| `CRON_SECRET` | Random value for the dispatch endpoint. | Owner generates locally |
| `APP_URL` | `http://localhost:3000` for the pilot. Checkout success and cancel URLs are built from it. | Owner sets locally |
| `EMAIL_TRANSPORT=outbox` | Emails are written to `./.outbox/` and not sent. (Default.) | Repo default |
| `BOOK_DELIVERY=off` | No private book storage. (Default.) | Repo default |
| `STORY_ENGINE=mock` | Offline story writer. (Default.) | Repo default |
| `STORY_BANK=fixture` | Local test only. Selects the synthetic approved test bank (pilot mode, localhost). Never a release setting. None of the real grown-up stories are approved, so nightly dispatch throws until they are (`src/lib/story/grownUp.ts:124`). Setting it sends unapproved stories to the fixture family. | Owner decides |

The Stripe CLI itself is owner-installed and owner-logged-in (`stripe login`, test mode). This plan does not ask for or store its key.

## Dependencies the repo does not satisfy

1. **Stripe test account** (owner). Needs test secret key, two test recurring prices, and the **customer portal enabled** in test mode. The cancellation page still has an owner TODO about this (`src/app/cancellation/page.tsx`).
2. **Local Postgres** (owner). Migrations `0000` to `0005` are in `drizzle/`. Migration `0003_book_delivery.sql` is not confirmed as applied anywhere, so run `npm run db:migrate` on a fresh local database and check the result before relying on it.
3. **Grown-up stories** (owner decision). At least 14 general stories must be approved before any trial avoids repeats. See `docs/story-qc.md`.
4. **Sample PDF** (owner). Nightly email PDFs are generated by the app (`routinePdf`), so the pilot needs no uploaded file. A licensed or third-party PDF must not be committed or copied into the repo; if the owner wants one, it stays in a local, gitignored folder and the owner confirms authorisation in writing first.
5. **Owner-only pilot pages** (gap). `ownerAllowed()` exists and is tested, but no pilot page uses it. The pilot is therefore run only on the owner's machine (`localhost`), with no public URL, and no pilot admin page is added in this change.
6. **Sign-in email** (owner check). `loginEmail` goes through `sendEmail`. In outbox mode it writes `.outbox/<stamp>-<email>.html`. Confirm this file appears before testing the link.
7. **No sender, storage, auth provider or domain** is needed for the pilot: SES is not used in outbox mode, Supabase is off, sign-in is the app's own magic link (no Supabase Auth), and no custom domain is bound.

## Test plan (run in order, on localhost, owner-operated)

Each step lists the expected result. A step that cannot run is recorded as blocked, not passed.

| # | Step | How | Expected |
|---|---|---|---|
| 0 | Safety | `npx vitest run tests/pilot-safety.test.ts` | 12 pass. Live keys, live events and non-owners refused. |
| 1 | Start | `SITE_STAGING=0 PILOT_MODE=1 ... npm run dev`, then open `/start` | Signup form visible. Country must be `CA`. |
| 2 | Fixture family | Sign up one family: one parent (owner's test email), one child, country `CA`. Check the placement (signed token) | Child placed; a signed token is required before signup. |
| 3 | Checkout (test mode) | Complete Stripe Checkout with Stripe's documented test card and trial | Redirect to `/welcome`. Stripe test dashboard shows a subscription in `trialing`. |
| 4 | Webhook | `stripe listen --forward-to localhost:3000/api/stripe/webhook` during step 3 | Event received, status row updated to `trialing`. |
| 5 | Entitlement after checkout | `npm run dispatch` | Tonight's routine is generated for the family. Email written to `.outbox/`. |
| 6 | Sign-in link | Request a sign-in link from `/account/login` | Link appears in `.outbox/`. Following it sets the session cookie and opens `/account`. |
| 7 | Nightly content | Open the outbox email | Exactly two vocabulary words; a coaching cue; the grown-up story; a talk prompt; PDF attached. |
| 8 | Portal cancellation | From `/account`, open the billing portal and cancel | Stripe test dashboard shows `canceled`. Webhook sets `subscriptionStatus` to `canceled`. |
| 9 | Entitlement after cancellation | `npm run dispatch` again | No routine for the family. No new email in `.outbox/`. |
| 10 | Live refusal | Set `STRIPE_SECRET_KEY` to a live-prefix fixture value and restart | `getStripe` throws "refuses live Stripe keys". Nothing is sent. |

## Gaps to close before the pilot is more than a dry run

- No owner-only pilot page uses `ownerAllowed()`. Add one only after the owner confirms it is needed.
- Steps 5 and 9 need a repeatable fixture (a seed script or a test database). Not written yet, and it needs a database.
- There is no automated test that drives Checkout or the portal. Those steps stay manual until the owner runs them in test mode.
- The cancellation page's owner TODO and the privacy page's provider-location TODOs remain open (legal review).

## Not done in this change

No keys were requested, read or logged. No Stripe, database, inbox or storage call was made. No prices were committed. No charge was made. No deploy. The live paid signup guard was not changed.

## Managed Payments and market scenarios (added with the fixture work)

Status: **Managed Payments is not verified.** The Stripe docs pages (`docs.stripe.com/payments/managed-payments/update-checkout` and `.../how-it-works`) could not be fetched from this environment, because that host is not on the session's network allowlist. Nothing below about Managed Payments eligibility, Checkout parameters or tax handling is confirmed. It must be read from the official pages by the owner, or the host must be allowed, before any sandbox checkout is attempted.

Decisions recorded from Sarah:
- The paid reading subscription should use Stripe Managed Payments **if eligible**. Initial paid markets are **Canada and the United States**. Other English-speaking countries come later.
- The $25 one-hour live parent Q&A is a separate standard-payment product. It is **out of scope** for this pilot. No tickets are published.

Still open before any sandbox checkout (owner or legal decision, not code):
- Managed Payments eligibility for the account, and whether subscriptions are supported for Canada and the US.
- Tax code and tax treatment for each market.
- Market approval: `src/lib/markets.ts` lists US as `review`, so US paid signup is refused. Changing it to `pilot` or `cleared` is an owner decision.

Smallest sandbox-only checks to run once the owner has test credentials (all test mode, all local):
1. Signup refuses a US family while the market is `review`, even when `PAID_SIGNUP_COUNTRIES` lists US (`tests/pilot-fixture.test.ts`).
2. Checkout creates a test-mode session only for CA, in CAD, with the owner's test-mode price IDs. Confirm with Stripe's test dashboard, not in the repo.
3. The webhook syncs `trialing` and `active` only. `past_due`, `canceled`, `paused` and `incomplete` are not entitled (`src/lib/entitlement.ts`, tests in `tests/pilot-fixture.test.ts`).
4. Portal cancellation sets `canceled` and stops the next routine. Confirm with `stripe trigger` or a portal cancel in test mode.
5. Renewal, payment failure and refund events: **not handled yet.** The webhook handles only `checkout.session.completed` and `customer.subscription.created|updated|deleted`. There is no `invoice.payment_failed`, `invoice.paid` or `charge.refunded` handling, so no entitlement or email change happens for those events. This is a gap to close after the Managed Payments docs are read.

Fixtures (`src/lib/pilotFixture.ts`): one CA family (CAD, `America/Vancouver`, billing CA) and one US family (USD, `America/New_York`, billing CA, so signup country and billing country differ). All emails use `.invalid`. Names are invented. No prices, Stripe IDs, PDFs or enrolments are stored. The child skill gate is unchanged: a signup needs a token minted by `POST /api/placement/verify`.

Not done: no database seeding, no PDF fixture, no sandbox checkout, no portal test and no event-handling change. Those need the owner's local database and test credentials.

## Managed Checkout slice (route level, test mode)

Implemented behind `PILOT_MODE=1` in `src/app/api/signup/route.ts`. Production and the public preview are unchanged: the branch is taken only in pilot mode.

- Preflight (`src/lib/pilot/signupGate.ts`) runs before any database write. It refuses unless `PILOT_MANAGED_SANDBOX_APPROVED=1`, a Stripe key is set, there is exactly one child, billing is CA or US and matches the signup country, Quebec is excluded, the currency is in `PILOT_CHECKOUT_CURRENCIES` (default CAD only), the plan is monthly or annual, and the Price and product IDs are configured.
- The Stripe Price is retrieved and checked against the approved plan (product, currency, interval, amount, active) before any write. Any drift is refused.
- The request (`src/lib/pilot/managedCheckout.ts`) sets `managed_payments.enabled=true`, `subscription_data.trial_period_days=14`, mode `subscription`, and one Price line. It never sends `automatic_tax`, `adaptive_pricing` or `currency`, and no standard fallback exists.
- The returned session is checked: mode, Managed flag, no tax or adaptive-pricing conflict, currency, and URL. A failing session returns no URL. The response fields are the pinned mock contract until a real Managed sandbox run confirms them.
- The placement requirement is unchanged: a signed token from `POST /api/placement/verify` is still needed before the parent or child is written.

Tests:
- `tests/pilot-managed.test.ts` (pure): request contract for CA$10 and CA$100 with 14 days free; response refusals; preflight refusals; synthetic USD fixture refused by default and passing only under a test-only currency list.
- `tests/pilot-signup-managed.test.ts` (route, needs `PILOT_DATABASE_URL` on localhost, database named `reading_pilot*`): the real signup and verify routes against the disposable database, Stripe stubbed at the `getStripe` seam. Both CA plans succeed and store no entitlement. Quebec, USD, mismatch, missing plan, price drift, non-Managed session, tax conflict and blank check are all refused with no parent row, except that a non-Managed session leaves a parent in status `none`, which is not entitled.

Not yet done: the webhook confirmation path (billing check on `checkout.session.completed`, trial conversion at day 14, cancel-before-charge, duplicate-event protection, renewal failure handling) and a real Managed sandbox check. Those are the next task.

## Webhook confirmation and dispatch slice (route level, test mode)

Implemented in `src/lib/pilot/webhookPilot.ts`, used by the webhook route only when `PILOT_MODE=1`. Production keeps its own handler.

- Every event ID is claimed once in `pilot_processed_events`. A replay returns `duplicate` and does nothing. A failed run releases its claim so Stripe's retry can apply it.
- `checkout.session.completed` is confirmed from Stripe's own session record. It must be subscription mode, Managed, not live, complete, for the same customer, with billing that matches the signup country and is not Quebec. The Price must match the approved plan. Only then is a row written to `pilot_subscription_checks`.
- Subscription and invoice events re-read the subscription from Stripe. They entitle only when a verified check exists, the customer and parent match, the Price is unchanged and approved, and the subscription is not live. Anything else is held and set to `none`.
- An event older than one already applied for the same subscription is skipped.
- Entitlement in pilot mode: `trialing`, `active` and `past_due`. `past_due` covers Stripe's retry window. `unpaid` and `canceled` remove entitlement. Production is unchanged.
- The welcome email is sent once, on the first verified move from `none` to `trialing` or `active`.
- `charge.refunded` is recorded and does not change entitlement. Refund handling needs owner review.
- Migration `0006` adds the two tables. It is additive only.

Tests: `tests/pilot-subscription-rules.test.ts` (pure rules) and `tests/pilot-webhook.test.ts` (real routes against the disposable database, signed webhooks, stubbed Stripe, outbox email and PDF through the real nightly dispatch). Scenarios: confirmation, replay, out-of-order, stale events, cancel before the first charge, conversion, renewal retry with final cancellation, billing and price mismatch, a non-Managed session, a customer mismatch, a transient failure that releases its claim, a live-mode event and a bad signature, and the nightly email count.

Test-infrastructure note: Vitest now uses the automatic JSX runtime (`vitest.config.ts`), because the nightly dispatch imports the PDF renderer. Production build settings are unchanged.

Not done: a real Managed sandbox run, the trial length under Managed, and day-14 timing driven by Stripe's clock rather than by fixture events.
