# Market plan: English-speaking families, staged

Status: planning only. No country beyond Canada is cleared, no checkout is changed, and no subscriber email has been sent.

## Gate (in code)
- `PAID_SIGNUP_COUNTRIES` (env, default `CA`) lists the countries that may pay.
- `src/lib/markets.ts` marks each country `pilot`, `cleared`, `review` or `not-yet`.
- Paid signup is allowed only when a country is both listed in the env and marked `pilot` or `cleared`. Signup refuses everything else on the server, before any record or payment is created.
- Prices are shown only for cleared markets, in that market's currency. Only the Canadian price is configured.

## Waves
1. **Canada (pilot).** CAD. Taxes (GST/HST/PST by province) need a tax professional's review before charges.
2. **United States, United Kingdom and Ireland, Australia and New Zealand (review).** Each needs its own review of: consumer cancellation and renewal rules, refund rules, taxes (sales tax, VAT, GST), payments, privacy law, and a check that the phonics content fits local pronunciation and spelling. Nothing is cleared until its review is signed off.
3. **Remaining English-speaking markets.** Not started. Each one needs the same review as wave 2.

## Per-market flags to close before clearing
| Flag | What is needed |
|---|---|
| Adult account | Confirm the 18+ statement at signup meets local rules |
| Privacy and consent | Local privacy law (for example, UK GDPR, the US state laws, Australia's APPs), and the consent wording |
| Cancellation and refunds | Local renewal and cancellation rules, and refund rights |
| Taxes | Sales tax, VAT or GST, and how the total is shown before payment |
| Payments | Stripe availability and any local payment rules |

## Content checks before country-specific materials
- Check accent-sensitive examples and irregular words against each country's pronunciation and spelling. This has not been done yet.
- Do not assume Canada's sequence matches any other country's phonics programme, or that the 448 books map onto it.
- Original book files are not modified. Any local version would be a separate, reviewed file.

## Printing: Letter and A4
- Current books are Letter. A4 must not be offered until a test print confirms: the fold, the cut lines, the cover and the font size all stay intact on A4.
- Pages must not be stretched or scaled silently. Any A4 version is a separately reviewed file.
- Not done: no A4 files exist yet, and this has not been test-printed.

## Still open
- Real deployment blockers: Stripe live keys and price, tax configuration, approved stories, Supabase bucket, the legal TODOs (see `npm run launch:check`), and the country reviews above.
