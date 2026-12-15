# Teacher review flags

These items need Sarah's or a teacher's decision. None has been validated.

1. **Spark Words count (resolved on the integration branch).** The site copy now says two oral vocabulary words and one talk prompt. `src/lib/story/sparkWords.ts` (`pickSparkWords`) still defaults to three words, and `src/lib/routine.ts` uses that default. The emails in `src/lib/emails.ts` still list "Spark Words". Decide whether to change the count to two, with tests.
2. **Placement thresholds.** The check stops on two misses in a row (two or more misses in a checkpoint). Checkpoints are 1, 6, 12, 18, 24, 30 and 36, each with five words. These thresholds are product choices, not validated against outcomes.
3. **Word lists.** Words in `placementWords` and `LEVELS` (`src/lib/curriculum.ts`) need a teacher pass for suitability and any unusable sample words.
4. **Repetition and spacing claims.** The research page (`src/app/research/page.tsx`) says Spark Words appear at least three times in a story and come back two and four weeks later. These claims are unverified.
5. **Level-move rule.** The homepage says three "too easy" nights move a child up and three "too hard" nights step them back (`src/app/page.tsx`). Confirm this rule.
6. **Statistic removed.** The 290,000-word figure was removed and must stay out unless it is sourced.
7. **Founder line.** Sarah's text includes "make that story about your child and something they love". Personalisation is not live; keep it labelled as coming later or remove it.
8. **Signup form fields.** The onboarding form still asks for the child's name, age (3 to 12), interests, and optional special people and pets. Copy no longer implies personalisation is live, but the form still collects these. Age is not used for placement.
9. **Grown-up stories.** All 14 are unapproved. Nothing here approves them.

## Decisions for Sarah before the Worker review URL

These are visible in the review build. Each needs Sarah's decision; none has been assumed.

A. **"A teacher confirms it before any book is chosen."** The home page (How it works), the placement check screen and the email say a teacher confirms the starting point. The code has no automated teacher step. The account page has a manually entered "teacher-confirmed lesson number". Decide who confirms, how, and whether the copy should say so. Until then the wording is a process claim, not a feature.

B. **Child fields on the signup form.** The form still asks for name and age (3 to 12, required), interests, special people and pets. Age is not used for placement. Special people and pets only feed the personalised stories, which are not live. Decide whether to remove them for the proof, or keep them and label them as coming later.

C. **Data location.** The footer says "Made in Canada" (fine), and the signup form says "My child's information is stored in Canada". The FAQ answer "stored on Canadian servers" is hidden in staging. Confirm the Canada storage claim before any signup, or reword it.

D. **Level-move rule.** The home page says three "too easy" nights in a row move a child up sooner, and three "too hard" nights step them back. Confirm this rule.

E. **Format claims.** "Some books print as a folding little book... no stapler or tape" and "not every printable folds". Confirm the folding instructions, and that about 338 of 457 printables are foldable, before the proof.

F. **Personalisation wording.** Staging hides "make the story about your child" and the FAQ's personal-story answers. Keep them hidden until personalised stories are live, or label them as coming later.

G. **Interests.** The onboarding copy lists dinosaurs, hockey, fairies and bugs. Interests still choose the grown-up story variant. Decide whether they stay in the proof.

H. **Research claims.** Words "come back two and four weeks later", and "appear at least three times in the story", are product claims. The Dowdall and IES citations are summaries; the IES text was not checked against the guide itself. Check both before publishing.
