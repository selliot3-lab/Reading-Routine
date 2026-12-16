# Release candidate: status and deployment map

Status is pass / fail / not done. Nothing here is deployed, nothing touches live DNS, paid billing, inbox or external services.

## Verified in this container
- Owner pilot browser run against the real `next start` build, isolated Postgres, Stripe mock, signed webhooks and outbox email: 34/34 checks passed on the candidate commit (see the commit message for the hash of the run).
- Unit and route tests: `npx vitest run` passes (226 pass, 28 DB-gated skipped); with `PILOT_DATABASE_URL` on the disposable database all 254 pass.
- `npx tsc --noEmit` and `npx eslint .` pass.
- Cloudflare build (`npm run cf:build`, OpenNext) completes locally and writes `.open-next/worker.js`. Not deployed.

## Printed book library: not loaded, not verified
- The 13 approved ZIP uploads are **not in this environment**. No ZIP exists here.
- `docs/` and `scripts/import-books.ts` expect those ZIPs. The importer has not been run against them.
- `Reading_Routine_Send_Order.csv` (457 rows: 448 nightly, 9 alternates) passes `validateManifest` with no errors.
- The 8 PDFs found in the scratchpad match their CSV SHA-256 values. They are ReportLab samples generated with the manifest (title "… | The Reading Routine", same timestamp as the CSV). They are **not** the approved library and must not be used as delivered content.
- Empty-library behaviour: placing or advancing a printed book with no library loaded now returns to the account with a notice and changes nothing. The account page shows the notice while the library is empty. No sample library is ever auto-imported.

## Story approval gate
- The shipped grown-up stories are not approved yet. With drafts off, a routine fails with "No reviewed grown-up stories are approved yet" and nothing is sent.
- `ALLOW_DRAFT_STORIES` defaults on outside production. The owner browser test sets it explicitly as a fixture switch. It must be unset for any release and must never be set for a paying parent.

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
