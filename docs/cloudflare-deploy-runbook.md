# Deploy runbook: reading-routine-site (workers.dev proof only)

Scope: deploy the verified original site to the existing Worker `reading-routine-site` on its workers.dev hostname.
Not in scope: custom domain, signups, checkout, subscriber email, cron, database, book delivery.

## Pinned revision
- Branch: `claude/book-import-delivery`
- Commit: `3bfbe94` (or a newer commit that passes every step below; record it before deploying)
- Working tree must be clean before the build: `git status --short` prints nothing.

## Account and Worker (identifiers, not secrets)
- Account ID: `fcd884524cb0497f70b9421d7017851c`
- Worker: `reading-routine-site` (name is set in `wrangler.jsonc`; do not change it)

## Credentials (never written to files, logs or chat)
- Use a Cloudflare account API token scoped to this Worker. It is supplied by the environment, not by any file in this repo.
- Wrangler reads it from `CLOUDFLARE_API_TOKEN`. Set `CLOUDFLARE_ACCOUNT_ID` to the account ID above.
- Do not use a build token or user token that was created by a Git integration for another project.

## Gate: check before building
1. `wrangler.jsonc` has `"name": "reading-routine-site"`, no `routes`, no custom domain, and no `triggers` block.
2. `grep -R "CRON_SECRET\|DATABASE_URL\|SUPABASE_\|STRIPE_" wrangler.jsonc` finds nothing. Secrets are not stored in the repo.
3. Worker variables to set in Cloudflare (names and values, no secrets):
   - `SITE_STAGING` = `1`
   - `PAID_SIGNUP_COUNTRIES` = empty
   - `EMAIL_TRANSPORT` = `outbox`
   - `BOOK_DELIVERY` = `off`
   - `APP_URL` = the workers.dev URL of this Worker (set after the first deploy)

## Build
```
npm ci
npm run lint          # eslint . (must print no errors)
npx tsc --noEmit
npx vitest run        # expect 138 passing (current integration count)
npm run cf:build      # expect "OpenNext build complete."
```

## Deploy (only after the gate and build pass)
```
CLOUDFLARE_ACCOUNT_ID=fcd884524cb0497f70b9421d7017851c npx wrangler deploy
```
The Worker must not gain a route or custom domain as part of this step.

## Verify the live workers.dev hostname
Replace `$URL` with the workers.dev URL. Each check must match.
- `GET $URL/` → 200; body contains "Private preview for review"; no "14-day free trial"; no "$10"; `noindex, nofollow` meta.
- `GET $URL/faq`, `/start`, `/research`, `/terms`, `/privacy`, `/cancellation` → 200.
- `GET $URL/start` body contains "Sign-ups are not open yet".
- `GET $URL/robots.txt` → body contains "Disallow: /".
- `POST $URL/api/signup` → 403.
- `GET $URL/api/cron/dispatch` → 404.
- `POST $URL/api/stripe/webhook` → 404.
Database-backed routes (`/r/…`, `/b/…`, `/f/…`, and `/account` sign-in flows) are not part of this proof.

## Rollback
- Redeploy the previous Worker version from the Cloudflare dashboard (Workers → reading-routine-site → Deployments), or redeploy the last known-good commit.
- Nothing is bound to a domain, so rollback does not change DNS.

## Reporting
Record the commit, build output, Wrangler output, and the HTTP status for each verify check. Do not record token values.

## Storage sizing for the private pilot (Supabase)

- The 457 original printable PDFs total 181.3 MB; the largest single file is 2.16 MB.
- That total fits the Supabase free-tier storage limit for a pilot, before any derivatives are added. This is subject to verifying the plan and account; confirm the current limit in the Supabase dashboard before uploading.
- The PDFs stay private: a non-public bucket, no public paths, and nothing committed to Git.
- Next step remains a single private book and one staged outbox message, not the full collection.
