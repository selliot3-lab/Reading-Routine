# Cloudflare Worker: original site (not deployed)

Status: prepared on `claude/book-import-delivery`. Nothing is deployed, no domain is bound, no cron, no signups, no checkout.

## Target
- Account: Sarah's existing Cloudflare account. Do not touch "School Shop Network", "Do It All" or the sample project.
- Worker name: `reading-routine-site` (new, free plan).
- Custom domain: none yet. Bind `thereadingroutine.com` only after the original-site build is verified. No DNS change before then.

## Git-connected build settings
- Repository: `selliot3-lab/Reading-Routine`
- Production branch: `claude/book-import-delivery` (do not deploy from another branch)
- Build command: `npm ci && npm run cf:build`
- Deploy command: `npx wrangler deploy`
- Output directory: `.open-next` (assets served from `.open-next/assets`)
- Node: 22

## Variables and secrets (names only; values entered in the Cloudflare dashboard or the secure credential form, never in Git or chat)
- `APP_URL`: the Worker URL (for example `https://reading-routine-site.<account>.workers.dev`) until the domain is bound
- `CRON_SECRET`: required. Dispatch fails closed when unset.
- `DATABASE_URL`: the Postgres connection (see Supabase below). Not yet configured.
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`: private book storage. Server-only.

## Disabled until verified
- Signups: `PAID_SIGNUP_COUNTRIES` left empty. The signup gate fails closed.
- Checkout: no Stripe keys set.
- Subscriber sends: `EMAIL_TRANSPORT` left at `outbox`, so nothing leaves the system.
- Book delivery: `BOOK_DELIVERY=off`.
- Cron: no `triggers` block in `wrangler.jsonc`.

## Supabase (private book storage)
- Project: not yet confirmed. Do not import into any other project.
- Create one private bucket (no public access). Object keys only; no public URLs.
- Only the server holds the service key. Signed links expire within 60–600 seconds.

## Smoke checks after deploy (before binding the domain)
1. `GET /` returns 200 and shows the approved logo in the header and hero.
2. `GET /faq`, `/start`, `/terms`, `/privacy`, `/cancellation` return 200.
3. `GET /api/cron/dispatch` returns 401 without the bearer token, and also with `Bearer` and an empty secret.
4. `POST /api/signup` with a non-pilot country returns 403 and creates no record.
5. A private book URL without a valid signature returns 403 or 404, never the PDF.

## Rollback
Redeploy the previous Worker version from the Cloudflare dashboard. Nothing is bound to a domain until step 6 is complete.
