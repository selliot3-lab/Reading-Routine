import storyData from "../../../content/grown-up-stories.json";
import syntheticData from "../../../tests/fixtures/grown-up-stories.synthetic.json";
import { env } from "../env";

/**
 * The grown-up read-aloud for the daily email. Prewritten, original and
 * reviewed. Nothing is generated at send time and no child data leaves the
 * server. A nickname only fills {hero}, and only after it passes the check.
 */
export type GrownUpStory = {
  id: string;
  kind: "default" | "interest";
  interest?: string;
  approved: boolean;
  title: string;
  vocab: { word: string; meaning: string }[];
  talkQuestion: string;
  paragraphs: string[];
};

export const GENERIC_HERO = "the explorer";

/** Preset interests a parent can pick. Each has one personalised story. */
export const PRESET_INTERESTS = [
  { id: "animals", label: "Animals" },
  { id: "art", label: "Art" },
  { id: "building", label: "Building" },
  { id: "sports", label: "Sports" },
  { id: "nature", label: "Nature" },
  { id: "space", label: "Space" },
  { id: "music", label: "Music" },
  { id: "cooking", label: "Cooking" },
] as const;

/**
 * The real bank. A synthetic fixture bank is used only for the local owner browser run:
 * STORY_BANK=fixture with pilot mode on and a localhost APP_URL. Production never reads it.
 */
const useSynthetic = env.STORY_BANK === "fixture" && env.PILOT_MODE && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(env.APP_URL);
export const STORIES: GrownUpStory[] = ((useSynthetic ? syntheticData : storyData) as { stories: GrownUpStory[] }).stories;

/** Words that must never appear in a story. Kept deliberately short and plain. */
const BANNED = /\b(stupid|idiot|dumb|hate|kill|killed|blood|bleed|gun|shoot|damn|hell|crap|sexy|drunk|naked)\b/i;
/** Themes kept out of the default stories. */
const SCARY = /\b(monster|ghost|haunted|nightmare|zombie|scream)\b/i;

export function checkGrownUpStory(s: GrownUpStory): string[] {
  const issues: string[] = [];
  const text = [s.title, s.talkQuestion, ...s.paragraphs].join(" ");
  if (s.vocab.length !== 2) issues.push("needs exactly two vocabulary words");
  for (const v of s.vocab) {
    const re = new RegExp(`\\b${v.word}\\b`, "i");
    if (!re.test(s.paragraphs.join(" "))) issues.push(`vocabulary word "${v.word}" is not used in the story`);
    if (!v.meaning) issues.push(`no meaning for "${v.word}"`);
  }
  if (!s.talkQuestion.trim().endsWith("?")) issues.push("talk prompt should be a question");
  for (const m of text.matchAll(/\{(\w+)\}/g)) if (m[1] !== "hero" && m[1] !== "Hero") issues.push(`unknown placeholder {${m[1]}}`);
  if (s.paragraphs.length < 4 || s.paragraphs.length > 7) issues.push(`${s.paragraphs.length} paragraphs (use 4 to 7)`);
  const words = render(s, GENERIC_HERO).paragraphs.join(" ").split(/\s+/).length;
  if (words < 120 || words > 260) issues.push(`${words} words (use 120 to 260 for a read-aloud)`);
  if (BANNED.test(text)) issues.push("contains a banned word");
  if (s.kind === "default" && SCARY.test(text)) issues.push("default stories must not use scary themes");
  if (s.kind === "interest" && !PRESET_INTERESTS.some((i) => i.id === s.interest)) issues.push("unknown interest");
  return [...new Set(issues)];
}

/**
 * A nickname is a first name or short name only: letters, spaces, apostrophes
 * and hyphens, 1 to 12 characters. Anything else is ignored and the generic
 * version is used. Nothing from it is echoed back except in the story text.
 */
export function cleanNickname(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim().replace(/\s+/g, " ");
  if (!v || v.length > 12) return null;
  return /^\p{L}[\p{L}'’ -]{0,11}$/u.test(v) ? v : null;
}

export function cleanInterest(raw: string | null | undefined): string | null {
  return PRESET_INTERESTS.some((i) => i.id === raw) ? (raw as string) : null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Fills {hero} and {Hero} with the nickname, or the generic words. Replacement is by function, so nothing is interpreted. */
export function render(story: GrownUpStory, hero: string, personalised = hero !== GENERIC_HERO) {
  const fill = (t: string) => t.replace(/\{(hero|Hero)\}/g, (_, k: string) => (k === "Hero" ? cap(hero) : hero));
  return {
    storyId: story.id,
    title: fill(story.title),
    paragraphs: story.paragraphs.map(fill),
    vocab: story.vocab,
    talkQuestion: fill(story.talkQuestion),
    personalised,
  };
}

export type ChoiceInput = {
  /** Stories to choose from. Only approved stories are ever used; drafts are never passed in. */
  pool?: GrownUpStory[];
  /** The child's chosen interest (only used when personal is on). */
  interest: string | null;
  /** Optional first name or short name for {hero}. Never required. */
  nickname: string | null;
  personal: boolean;
  /** Every story this child has already been sent, most recent first. */
  played: string[];
  swap: number;
  dayIndex: number;
};

const pickFrom = <T,>(list: T[], seed: number): T => list[((seed % list.length) + list.length) % list.length];

/**
 * Tonight's grown-up story. Order, for each child:
 *   1. an approved interest story for the child's own interest, if it has not been played yet;
 *   2. otherwise an approved general story that has not been played yet;
 *   3. only when every eligible approved story has been played, the least recently played one among
 *      the child's own interest stories and the general stories (never another interest).
 * A nickname fills {hero} when present; the generic hero is used otherwise. Throws when no approved story exists.
 */
export function chooseGrownUp(opts: ChoiceInput): ReturnType<typeof render> {
  const pool = (opts.pool ?? STORIES).filter((s) => s.approved === true);
  if (pool.length === 0) throw new Error("No reviewed grown-up stories are approved yet.");
  const hero = cleanNickname(opts.nickname) ?? GENERIC_HERO;
  const interest = opts.personal ? cleanInterest(opts.interest) : null;
  const seed = opts.dayIndex + opts.swap;
  const played = new Set(opts.played);
  const own = interest ? pool.filter((s) => s.kind === "interest" && s.interest === interest) : [];
  const general = pool.filter((s) => s.kind === "default");

  const unplayedOwn = own.filter((s) => !played.has(s.id));
  if (unplayedOwn.length > 0) return render(pickFrom(unplayedOwn, seed), hero, true);
  const unplayedGeneral = general.filter((s) => !played.has(s.id));
  if (unplayedGeneral.length > 0) return render(pickFrom(unplayedGeneral, seed), hero, false);

  // Every eligible approved story has been played: repeat the one played longest ago, never an unrelated interest.
  const eligible = [...own, ...general];
  if (eligible.length === 0) throw new Error("No reviewed grown-up stories are approved for this child yet.");
  const lastPlayed = (id: string) => opts.played.indexOf(id);
  const oldest = Math.max(...eligible.map((s) => lastPlayed(s.id)));
  const candidates = eligible.filter((s) => lastPlayed(s.id) === oldest);
  const chosen = pickFrom(candidates, seed);
  return render(chosen, hero, chosen.kind === "interest");
}
