# Parent walkthrough: the reading check during sign-up (for Sarah's review)

Status: draft for review. This describes what the code does today. It is not a validated assessment, and the wording has not been tested with real parents.

## What the parent sees, in order
1. **About your reader.** Enter the child's first name, age and one thing they love. The age is only for the story and the routine. It does not decide a starting level.
2. **A quick reading check.** "This takes about 5 minutes and suggests where [name] could start. A teacher confirms it." The parent sits side by side with the child.
3. **One word at a time.** The child reads each word aloud. The parent taps **Got it** or **Not yet**. No help or hints. **Undo last answer** fixes a mis-tap.
4. **Help and stopping at any time.**
   - **I need help with this** shows a short note: say the word sound by sound, then let the child try alone.
   - **Stop for today** saves nothing. The parent returns to the start of the check. Nothing is placed, and the next step stays hidden.
5. **The result.** The check stops on its own after two words are not yet secure at one level. The parent then sees "[Name] will start at Level X, for a teacher to confirm", with the reason in plain words. Two options follow: **Next: delivery time**, or **Check again**.

## What the check never does
- It never sets a level from age, grade, a lesson number, or an older test.
- It never places a child when the check is blank, abandoned, or stopped by the parent for today.
- It never stores the child's answers, audio, or notes. The server returns only the suggested level and a signed, short-lived completion.
- It never gives a score, a diagnosis or a guarantee.

## Still to validate before this is used with real families
- Whether the wording and help note are clear to parents with different reading levels and accessibility needs.
- Whether a teacher should confirm every starting level before the first book is chosen (the current copy says so).
- Whether two misses is the right stop rule for the child's first week. This is the existing scope & sequence rule, not a new one.
