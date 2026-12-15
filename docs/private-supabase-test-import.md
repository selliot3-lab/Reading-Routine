# Smallest private Supabase test import (outline, nothing created)

Status: outline only. No Supabase project, bucket, key or upload exists. Do not run this against a shared or production project.

## Scope
- One fixture book from the 457-row manifest (`Reading_Routine_Send_Order.csv`), for example `001`.
- One private, non-public bucket in a dedicated Reading Routine project (free tier if available; region confirmed before creation).
- Checkout, subscriber sends and public book delivery stay off.
- The 14 grown-up stories stay unapproved; this import does not touch them.

## Steps
1. Confirm the project: a dedicated Reading Routine project, name and region chosen by the owner. No other project is reused.
2. Create one bucket with public access off. No bucket policy that allows anonymous reads.
3. Upload the one fixture PDF through the server-side `uploadBook` path (service key, never in the repo or chat). Check the object's SHA-256 against the manifest row before recording it.
4. Create a signed link with `signedBookUrl` using a short expiry (60–600 seconds, per `src/lib/books/storage.ts`).

## Checks (each must match)
| Request | Expected |
|---|---|
| Anonymous GET of the object path | Refused (403 or 404). Never the PDF. |
| Signed link, within expiry, valid signature | 200 with the PDF bytes, `Cache-Control: no-store`. |
| Same signed link after expiry | Refused. |
| Signed link with a tampered signature or book ID | Refused. |
| Logged-out visitor to the book route | Refused. |

## One outbox email
- Set `EMAIL_TRANSPORT=outbox` so exactly one message is written to the outbox, not sent through SES.
- Check the message contains the signed link to the fixture book and no raw storage path.

## Reporting
Record the manifest SHA-256, the HTTP status of each row above, and the outbox file name. Do not record keys, signed URLs or the PDF.

## Sizing check

- Original printable PDFs: 457 files, 181.3 MB total, largest 2.16 MB.
- Fits the Supabase free-tier storage limit for a pilot before derivatives. Verify the plan and account first; do not assume the limit.
