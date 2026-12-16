# Release candidate: status and deployment map

Status is pass / fail / not done. Nothing here is deployed, nothing touches live DNS, paid billing, inbox or external services.

## Verified in this container
- Owner pilot browser run against the real `next start` build, isolated Postgres, Stripe mock, signed webhooks and outbox email: 34/34 checks passed on the candidate commit (see the commit message for the hash of the run).
- Unit and route tests: `npx vitest run` passes (226 pass, 28 DB-gated skipped); with `PILOT_DATABASE_URL` on the disposable database all 254 pass.
- `npx tsc --noEmit` and `npx eslint .` pass.
- Cloudflare build (`npm run cf:build`, OpenNext) completes locally and writes `.open-next/worker.js`. Not deployed.

## Printed book library: source recovered and verified externally; production storage not provisioned
- Sarah's two delivered Print Library volumes were recovered from her saved files by the owner, outside this environment. Their ZIP integrity and per-entry SHA-256 were verified externally: 448 numbered + 9 alternate = 457/457 exact matches, zero unmapped.
- Volume 1 SHA-256: `944c11e17adca2ad1b844a481f4ec5f3e2902fc2c7dd6472af34a5286527f5e4`.
- Volume 2 SHA-256: `d9f5d7ce88a7621d6f03be6779d584a62c21ec01000d9a41b97a3139befa1da2`.
- Authoritative catalogue (extracted from Volume 1, 457 rows) SHA-256: `167316c6e7c5ed4ef85bcfd928b924850051579f0a98e1322b1331960eb5c2fa`. The `Reading_Routine_Send_Order.csv` in this environment matches that hash and passes `validateManifest` (457 rows, no problems).
- The two volume ZIPs are **not present in this environment**. Only the catalogue CSV and 8 extracted PDFs are in the scratchpad. The importer has not been run against the full set; it correctly refuses a partial set (exit 1, "Missing PDFs (449)").
- Book 001 (`001_Alligator_Al.pdf`) is the delivered file, not a regenerated stand-in: full SHA-256 `67b863edf27be7b24e615682f52341a1046bbdd632e70c02031f083a8ae0f64e`, which matches the owner's value. The other 7 extracted PDFs were also checked against the catalogue hashes.
- Local proof (isolated, not committed, not public): book 001 was imported with `--only 001` into a private local store outside the repository and the local test database. The pilot browser test places the owner's child, sends the routine email with a signed book link, and checks the authorised download's SHA-256 against `67b863…`. Negative cases (anonymous, another family, forged, expired, tampered expiry) are refused. No PDF bytes are committed.
- Full dry run (this session, both volume archives as provided, hashes re-checked before use): 457 of 457 PDFs verified against the catalogue (448 nightly, 9 alternates). Catalogue identical in both volumes. 001–224 are in Volume 1; 225–448 and ALT01–ALT09 are in Volume 2. 439 A Bed for a Kitten and 448 The Unfinished Mural are Child-read stories with the review gate column blank.
- Full local import into a disposable Postgres (`reading_pilot_e2e`, 457 rows: 448 nightly, 9 alternate) and a private local store outside the repository. All 457 stored files re-hashed to the catalogue values with zero mismatches. No PDF bytes are in git (`git ls-files '*.pdf'` returns none). The stored copies are not shared, served publicly or uploaded anywhere.
- Book download access, all modes: the emailed link is a bearer token only for its routine. The signed-in parent must own the child and be entitled (trialing or active, not paused; pilot also keeps its signed check). Otherwise 403. Covered by `tests/book-access.test.ts`.
- Browser run (49/49): includes an owner whose subscription is later cancelled. Their emailed book link is refused (403) after cancellation.
- Not yet run: a second active, entitled family downloading its own book in the browser. The cancelled-family refusal only proves a non-entitled account is refused.
- Production private storage is **not provisioned**. The code path is Supabase Storage (private bucket); Cloudflare R2 would need a code change and a token scoped to R2.
- Empty-library behaviour: placing or advancing a printed book with no library loaded returns to the account with a notice and changes nothing. No sample library is ever auto-imported.

- Synthetic browser run (`tests/e2e/pilot-browser.mjs`, production build, Stripe test double): 47/47 checks passed, including the book 001 proof above.

## Siblings and family access (this tranche)
- Each child has their own profile, reading check, starting point, story preference, progress and nightly selection under one parent login. The pilot allows up to 6 children (the existing signup cap), one unfinished check at a time.
- Integration run (`tests/pilot-siblings.test.ts`, disposable database, real routes and dispatch; sign-in and email replaced): siblings get different starting books and stories; an unplaced sibling sends nothing and does not block the others; a paused sibling does not suppress or reset the other; account edits cannot overwrite a sibling, from the same family or another; a second active family downloads its own PDF (SHA-256 checked) and is refused the first family's; a cancelled family and a cancelled owner are refused.
- Production-mode fixture (`tests/production-book-protocol.test.ts`): pilot mode off; the private store is a fixture URL; the emailed link needs a signed-in, entitled owner; the pilot disk is refused and its endpoint returns 404.
- Not changed: production signup still deletes a returning parent's children before re-inserting (`src/app/api/signup/route.ts`). Owner decision needed before a returning family signs up again.
- Sibling billing: no new seats or prices in this tranche. Whether siblings add a billable seat is an owner decision.

## Returning parents, stories, and launch checklist (this tranche)
- Returning-parent signup: an existing email is changed only when that parent is signed in. Children are never deleted or changed by signup. A returning account with children keeps them and their progress. Covered by `tests/signup-returning.test.ts` (database) and the browser run.
- Browser run (`tests/e2e/pilot-browser.mjs`, 64/64): Sam and Tam through the real profile and check screens; different books and stories; a second active family downloads its own book (SHA-256 checked) and is refused the first family's link, and vice versa; the owner signs out and back in with both children and routines unchanged; cancellation still refused.
- Story choice: approved stories only, drafts never; an unplayed approved interest story first (when personalised), then an unplayed general story; repeats only when the eligible approved pool is used up. Minimum coverage: 14 approved general stories for any trial with no repeats (see `docs/story-qc.md`). Nothing is approved in this repository.
- `STORY_BANK=fixture` is a local test switch: it selects the synthetic bank only with pilot mode on and a localhost APP_URL.

**Minimal launch dependency checklist (not ready; nothing deployed):**
1. Editorial approval of at least 14 general stories (and interest stories where wanted). Approval is recorded by Sarah or a named reviewer, not by a script.
2. The two volume ZIPs (private) for the full import; production Postgres and private storage chosen and provisioned.
3. Email provider and sending identity approved (test address only until then).
4. Stripe Managed Payments and live prices approved; no live keys in this environment.
5. Sibling billing decision (this tranche adds no seats).
6. Worker deploy to workers.dev only, after the above; no DNS change.

## Story approval gate
- A separately reviewed bedtime story is still needed before any paid send. The book library does not clear this gate.
- The shipped grown-up stories are not approved yet. With drafts off, a routine fails with "No reviewed grown-up stories are approved yet" and nothing is sent.
- Drafts are never used. `STORY_BANK=fixture` is a local test switch (pilot mode, localhost only) for the synthetic test bank; it is not a release setting.

## Deployment dependency map (proposed, low cost, none activated)
| Need | Option verified in repo | Status |
|---|---|---|
| Worker | Cloudflare Worker `reading-routine-site` (OpenNext build) | Local build passes. Deploy needs owner approval. |
| Database | Postgres (drizzle, postgres.js). Existing docs name Supabase, Canada region | Not provisioned. Cloudflare D1 is SQLite and cannot run this schema without a rewrite. Hyperdrive only proxies an existing Postgres. |
| Private PDF storage | `src/lib/books/storage.ts` calls Supabase Storage (private bucket) | Not provisioned. Cloudflare R2 is S3-compatible and could replace it only after a code change and a token scoped to R2. No Cloudflare token is present in this environment. |
| Email | `EMAIL_TRANSPORT=ses` (AWS SES SDK) | AWS credential names exist in the environment. Not used. Needs owner approval of the sending identity and purpose. |
| Payments | Stripe Managed Payments, CAD only, 14-day trial, fixed CA$10/month and CA$100/year | Test mode only. No live key, no live price. Needs owner approval. |
| Cancellation | Stripe webhook (signed) + customer portal | Verified against the mock. Not verified against Stripe. |
| HTTPS / domain | Worker URL first; no custom domain | Not done. Needs owner approval. |

Cloudflare can cover the Worker. It does **not** cover the Postgres database without a provider. R2 can cover private PDF storage only after the code change above.

## Owner approvals needed before any external step
1. The 13 approved ZIPs (or a private folder path) for the importer dry run.
2. Which Postgres and private storage to use (Supabase as documented, or Cloudflare R2 with a code change).
3. Which email sending identity SES should use, and approval to send to a test address only.
4. Stripe: confirm Managed Payments is enabled for the account, and approve the live price creation (no live keys until then).
5. Approval of the grown-up story review, or a decision on what a routine sends before a story is approved.
6. Approval to deploy the Worker to `workers.dev` only.
