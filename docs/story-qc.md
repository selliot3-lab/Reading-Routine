# Grown-up story bank: QC report

Status: **no story is approved.** Every story in `content/grown-up-stories.json` is `approved: false`. Passing the automated checks below is not approval. Editorial review by Sarah (or a named reviewer) is still required, story by story, before any paid send.

## Inventory (14 drafts)

| id | kind | title | words | approved |
|---|---|---|---|---|
| `default-mitten-parade` | default | The Lost Mitten Parade | 150 | no |
| `default-slow-snail-race` | default | The Very Slow Snail Race | 127 | no |
| `default-upside-down-map` | default | The Map That Was Upside Down | 127 | no |
| `default-muddy-creek-bridge` | default | The Bridge Over Muddy Creek | 139 | no |
| `default-great-bread-bake` | default | The Great Bread Bake | 144 | no |
| `default-library-lights` | default | The Library Lights Flicked On | 146 | no |
| `interest-animals` | interest (animals) | The Kitten Who Needed a Sign | 143 | no |
| `interest-art` | interest (art) | The Mural That Changed Colours | 141 | no |
| `interest-building` | interest (building) | The Tower That Kept Falling | 133 | no |
| `interest-sports` | interest (sports) | The Ribbon Relay | 123 | no |
| `interest-nature` | interest (nature) | The Pond That Was Too Quiet | 131 | no |
| `interest-space` | interest (space) | The Comet That Came to Class | 133 | no |
| `interest-music` | interest (music) | The Drum That Would Not Keep Time | 120 | no |
| `interest-cooking` | interest (cooking) | The Soup With Too Many Carrots | 130 | no |

Six defaults rotate for every child. Eight interest stories are used only when a parent has chosen that interest and turned on the personal variant.

## Automated checks (`checkGrownUpStory`)

All 14 pass the structural checks (vocabulary words, talk question, placeholders, length bounds). This is a structure check only. It does not judge tone, accuracy or suitability.

## Repeat coverage for a 14-night trial

Simulated with the real `chooseGrownUp` and the same per-child history rule as the nightly routine (last 5 stories avoided, rotation from the day index):

- **Default child (no interest):** 6 distinct stories across 14 nights, no story more than 3 times.
- **Personalised child (interest and personal variant on):** 1 distinct story, the same interest story on all 14 nights. **This is a real gap.** The interest choice returns before the rotation runs. Fixing it needs more reviewed interest stories (about 7 per interest for a 14-night trial), or an owner decision to alternate with defaults (which still repeats the interest story 7 times). Not changed in this tranche.

## Safe, bounded personalisation (no AI service)

- The only personal fill is a nickname for `{hero}`, and only after `cleanNickname` accepts it. Checked: `Ada` and `  Ada  ` pass (trimmed). `Ada<script>`, a 60-letter name, empty, `123`, `Mrs. Maple` (the fallback name) and an SQL-style string are refused (null, so the generic "the explorer" is used). A newline becomes a space.
- Interests must match the curated list exactly. `ANIMALS`, `dinosaurs`, `space; rm` and empty are refused.
- Stories are fixed text. Nothing is generated at send time and no child data leaves the server.

## Candidate for editorial review (not approved)

Shortest default story (`default-slow-snail-race`, 127 words). Vocabulary: *determined*, *cautious*. Talk question: "What is something you were determined to finish, even when it took a long time?"

Title: **The Very Slow Snail Race**

On Saturday, the whole park gathered for the Snail Race. Rabbit zoomed to the start line and said, "I will win before the picnic is ready!"

{Hero} was not in a hurry, and was determined to finish the race. {Hero} was cautious, looking under each leaf and around each puddle, so nothing got squashed on the way.

Rabbit zoomed ahead, then stopped for a nap. When Rabbit woke up, the snails were still going, step by step, and {hero} had not stopped once.

Halfway along the path, a big drop of rain made everything slippery. Rabbit wobbled, and {hero} carefully showed the way around the wet stones.

They crossed the finish line together. The picnic was still being unpacked, and everyone cheered for the slow, steady winners.

## Owner-only gates

1. Editorial approval of each story. Set `approved` only after Sarah's review, never by a script.
2. Decision on the personalised-repeat gap: more interest stories, or an interleaving rule.
3. Keep `ALLOW_DRAFT_STORIES` unset for any release. It is a fixture switch only.
