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
| `ALLOW_DRAFT_STORIES=1` | **Owner decision.** None of the grown-up stories are approved, so nightly dispatch throws without this (`src/lib/story/grownUp.ts:124`). Setting it sends unapproved stories to the fixture family. | Owner decides |

The Stripe CLI itself is owner-installed and owner-logged-in (`stripe login`, test mode). This plan does not ask for or store its key.

## Dependencies the repo does not satisfy

1. **Stripe test account** (owner). Needs test secret key, two test recurring prices, and the **customer portal enabled** in test mode. The cancellation page still has an owner TODO about this (`src/app/cancellation/page.tsx`).
2. **Local Postgres** (owner). Migrations `0000` to `0005` are in `drizzle/`. Migration `0003_book_delivery.sql` is not confirmed as applied anywhere, so run `npm run db:migrate` on a fresh local database and check the result before relying on it.
3. **Grown-up stories** (owner decision). See `ALLOW_DRAFT_STORIES` above.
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
