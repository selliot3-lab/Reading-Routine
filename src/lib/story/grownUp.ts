import storyData from "../../../content/grown-up-stories.json";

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

export const STORIES: GrownUpStory[] = (storyData as { stories: GrownUpStory[] }).stories;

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
  /** Preset interest id, or null. */
  interest: string | null;
  /** The child's nickname as stored, or null. */
  nickname: string | null;
  /** Ask for the personalised variant. Without an interest it falls back to the default. */
  personal: boolean;
  /** Stories this child has heard recently, most recent first. */
  recentIds: string[];
  /** Advances the default rotation when the parent asks for another story. */
  swap: number;
  /** A number that changes each day, so the rotation moves forward. */
  dayIndex: number;
  /** Test hook: use these stories instead of the shipped library. */
  pool?: GrownUpStory[];
  /** Development and tests only: allow unapproved stories. */
  allowDrafts?: boolean;
};

/**
 * Picks tonight's grown-up story. Order: a reviewed interest story when the
 * parent asked for the personalised variant, otherwise the reviewed default
 * rotation (defaults always use the generic words, never the nickname) (skipping the last five stories when possible). Throws when no
 * reviewed story exists, so an unreviewed story is never sent.
 */
export function chooseGrownUp(opts: ChoiceInput): ReturnType<typeof render> {
  const pool = (opts.pool ?? STORIES).filter((s) => s.approved || opts.allowDrafts);
  const hero = cleanNickname(opts.nickname) ?? GENERIC_HERO;
  const interest = opts.personal ? cleanInterest(opts.interest) : null;
  if (interest) {
    const personal = pool.find((s) => s.kind === "interest" && s.interest === interest);
    if (personal) return render(personal, hero, true);
  }
  const defaults = pool.filter((s) => s.kind === "default");
  if (defaults.length === 0) throw new Error("No reviewed grown-up stories are approved yet.");
  const recent = new Set(opts.recentIds.slice(0, 5));
  const n = defaults.length;
  const start = (((opts.dayIndex + opts.swap) % n) + n) % n;
  for (let k = 0; k < n; k++) {
    const s = defaults[(start + k) % n];
    if (!recent.has(s.id)) return render(s, GENERIC_HERO, false);
  }
  return render(defaults[start], GENERIC_HERO, false);
}
