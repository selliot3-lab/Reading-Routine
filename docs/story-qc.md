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

## Story choice (current rule)

For each night, for each child:
1. An **approved** interest story for the child's own interest, if it has not been played yet (personal variant on).
2. Otherwise an **approved** general story not yet played.
3. Only when every eligible approved story has been played: the one played longest ago, from the child's own interest or the general stories. Never another interest.

Drafts are never used. With nothing approved, nothing is sent. A nickname fills `{hero}` when it is clean; otherwise the generic hero is used. Nickname and interest are optional.

## Minimum editorial coverage (no repeats in a 14-night trial)

A child can get 14 different stories only if their eligible approved pool has at least 14 stories: general stories G plus, for an interest-personalised child, that interest's approved stories I.

| Trial | Approved needed for 14 distinct nights |
|---|---|
| No interest (any child) | **14 general** |
| Interest X, personalised | G + I(X) ≥ 14, so G ≥ 14 − I(X) |

Current bank: 0 approved, so no trial can run yet. If the 6 current general drafts were approved, a child with no interest would still need 8 more general stories. A child with one approved interest story (1 + 6 = 7) would still need 7 more general stories (13 in total). Below 14 usable stories, repeats are unavoidable, and the rule repeats the least recently played story from the child's own pool.

## Synthetic test bank

Unit tests and the local owner browser run use `tests/fixtures/grown-up-stories.synthetic.json`: 16 approved synthetic general stories, 2 approved synthetic stories per interest, and one synthetic draft that must never be served. It is selected only with `STORY_BANK=fixture`, pilot mode on, and a localhost APP_URL. None of it is a candidate for children.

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
2. Editorial coverage: at least 14 approved general stories before any trial can avoid repeats (see the table above).
3. `STORY_BANK=fixture` is a local test switch only and is ignored outside pilot mode on localhost.
