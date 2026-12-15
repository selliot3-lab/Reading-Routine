# Printed books: private import and delivery (owner setup)

Status: code is on branch `claude/book-import-delivery`. Nothing here is live.
Book delivery stays off (`BOOK_DELIVERY=off`) until every step below is done and checked.

## What the code does
- Each intended family gets tonight's single printable PDF through a short-lived, signed link in the nightly email (`/b/<token>?e=&s=`). No password. The link expires after `BOOK_LINK_DAYS` (default 14) and the download redirect lasts `BOOK_DOWNLOAD_SECONDS` (default 300).
- PDFs live in a **private** Supabase Storage bucket. The route signs a fresh URL per click. Nothing is public and no PDF is in Git.
- Placement is explicit per child: start from the beginning, start at a teacher-confirmed lesson, or "not sure" (teacher check, nothing sent). Existing children are never auto-placed at Book 001.
- One printable per scheduled night. A missed night, a timer or a pause never moves the cursor. The cursor moves only after a real send. Repeat and pause carry no penalty.
- Untaught lessons are never sent; the night gets a review of the last book instead.
- Alternates (ALT01–ALT09) are stored but never selected for the nightly schedule.

## Owner steps (not done by the code)
1. In Supabase (existing project, Canada region), create a **private** bucket named `reading-routine-books` (or set `BOOKS_BUCKET`). Do not enable public access.
2. In Vercel project settings (server-side only, never `NEXT_PUBLIC_`): set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BOOK_DELIVERY` (leave `off` until step 6), optionally `BOOK_LINK_DAYS` and `BOOK_DOWNLOAD_SECONDS`.
3. Run the migration: `npm run db:migrate` (adds `0003_book_delivery`: `book_files` table and placement columns on `children`/`routines`).
4. Dry-run the import, from a folder that holds the 13 ZIPs and the CSV:
   `npx tsx scripts/import-books.ts --csv Reading_Routine_Send_Order.csv --from <zip folder>`
   It checks 457 rows, presence and SHA-256 of every PDF, and stops on any problem.
5. Import for real: add `--upload`. Re-running is safe (upserts by book id).
6. Set `BOOK_DELIVERY=on` and redeploy. Then set each child's placement on the account page. Unplaced children get no book.
7. Preview one routine and check the iPhone email-to-print flow with the actual PDF (not verified by automated tests).

## 15-minute cron: why it exists and the cheapest option
- `vercel.json` runs `/api/cron/dispatch` every 15 minutes. `dispatchDue` sends each child's routine once per local day, at or after the parent's chosen delivery time. Hourly or daily schedules would deliver up to an hour (or a day) late, so the 15-minute tick is what keeps local-time delivery reliable.
- Vercel Hobby allows only daily crons, so a 15-minute schedule needs Pro (already the README's requirement).
- Cheapest option that still delivers on time: keep Pro and the existing 15-minute cron. Cheaper alternatives (an external free scheduler hitting the endpoint, or a 60-minute cron) either need an extra service or shift delivery by up to an hour. Cadence is unchanged in this branch.

## Not verified here
- Real Supabase bucket behaviour (private access, signed URL expiry).
- iPhone email-to-print flow with the actual PDF and fold instructions.
- Parent pilot of the "Your child's turn" / "Your turn" copy.
