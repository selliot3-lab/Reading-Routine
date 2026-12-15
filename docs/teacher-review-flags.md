# Teacher review flags

These items need Sarah's or a teacher's decision. None has been validated.

1. **Spark Words count mismatch.** The site copy now says two oral vocabulary words and one talk prompt. `src/lib/story/sparkWords.ts` (`pickSparkWords`) still defaults to three words, and `src/lib/routine.ts` uses that default. The emails in `src/lib/emails.ts` still list "Spark Words". Decide whether to change the count to two, with tests.
2. **Placement thresholds.** The check stops on two misses in a row (two or more misses in a checkpoint). Checkpoints are 1, 6, 12, 18, 24, 30 and 36, each with five words. These thresholds are product choices, not validated against outcomes.
3. **Word lists.** Words in `placementWords` and `LEVELS` (`src/lib/curriculum.ts`) need a teacher pass for suitability and any unusable sample words.
4. **Repetition and spacing claims.** The research page (`src/app/research/page.tsx`) says Spark Words appear at least three times in a story and come back two and four weeks later. These claims are unverified.
5. **Level-move rule.** The homepage says three "too easy" nights move a child up and three "too hard" nights step them back (`src/app/page.tsx`). Confirm this rule.
6. **Statistic removed.** The 290,000-word figure was removed and must stay out unless it is sourced.
7. **Founder line.** Sarah's text includes "make that story about your child and something they love". Personalisation is not live; keep it labelled as coming later or remove it.
8. **Signup form fields.** The onboarding form still asks for the child's name, age (3 to 12), interests, and optional special people and pets. Copy no longer implies personalisation is live, but the form still collects these. Age is not used for placement.
9. **Grown-up stories.** All 14 are unapproved. Nothing here approves them.
