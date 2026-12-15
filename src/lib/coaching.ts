/**
 * "Say this tonight": one short coaching action for each nightly email. It
 * uses only what the system knows for certain (the book's send-order purpose
 * and title, and whether tonight is a repeat or review). When that is not
 * known, it gives the safe shared-story cue and names no skill.
 */
export type Coaching = {
  title: "Say this tonight";
  /** One doable action for the grown-up. */
  action: string;
  /** Who reads what tonight, stated plainly. */
  roles: string;
  /** The book the example comes from, when there is one. */
  example: string | null;
  /** True only when the cue is tied to a known book purpose. False means the shared-story fallback. */
  skillKnown: boolean;
};

/**
 * Books whose printed reading roles are still under review. They never tell a
 * child to read on their own; the cue is read-together until the role is confirmed.
 */
export const ROLE_HELD_BOOKS: ReadonlySet<string> = new Set(["037"]);
export const HELD_ROLE_ACTION = "Read this page together. Point to each word, and take turns line by line: the grown-up reads a line, then your child reads the next one if they want to.";
export const HELD_ROLE_ROLES = "Grown-up and child read together for now. This book's printed reading roles are being checked, so it is not a child-only reading.";

export type CoachingInput = {
  hasBook: boolean;
  /** The book's send-order ID. Used to hold books whose roles are under review. */
  bookId?: string | null;
  /** Send-order purpose, e.g. "Phonics", "Heart Word", "Assisted story", "Child-read story". Null when unknown. */
  purpose: string | null;
  /** The book's title from the send order, for the example. */
  bookTitle: string | null;
  /** send | repeat | review, or null when there is no book. */
  bookAction: string | null;
  /** Reason a night has no book: not-placed, teacher-check, paused, or another reason. */
  hold?: string;
};

const SHARED: Omit<Coaching, "title"> = {
  action: "Read the grown-up story together. Ask the question, and let your child point to one word they can find.",
  roles: "The grown-up reads the story aloud. Your child listens, joins in on any repeated words, and answers.",
  example: null,
  skillKnown: false,
};

export function coachingFor(input: CoachingInput): Coaching {
  const shared = { title: "Say this tonight" as const, ...SHARED };
  if (!input.hasBook) return shared;
  if (input.bookId && ROLE_HELD_BOOKS.has(input.bookId)) {
    return { title: "Say this tonight", action: HELD_ROLE_ACTION, roles: HELD_ROLE_ROLES, example: input.bookTitle ? `Tonight's book: “${input.bookTitle}”.` : null, skillKnown: false };
  }
  const p = (input.purpose ?? "").toLowerCase();
  const example = input.bookTitle ? `Tonight's book: “${input.bookTitle}”.` : null;
  if (input.bookAction === "repeat" || input.bookAction === "review") {
    return {
      title: "Say this tonight",
      action: "Reread a page your child knows well, smoothly, then try the next line together.",
      roles: "Your child reads, pointing at each word. The grown-up helps only when your child is stuck.",
      example,
      skillKnown: true,
    };
  }
  if (p.includes("heart")) {
    return {
      title: "Say this tonight",
      action: "Point to the heart word, say it, and tell its tricky part. Then read the line together.",
      roles: "Your child points and reads the heart word. The grown-up reads the rest with them.",
      example,
      skillKnown: true,
    };
  }
  if (p.includes("phonics") || p.includes("sound")) {
    return {
      title: "Say this tonight",
      action: "Point at the spelling, say each sound, blend the sounds together, then reread the line. If it's still tricky, say the word together.",
      roles: "Your child says the sounds and blends. The grown-up points at the letters and models a blend if needed.",
      example,
      skillKnown: true,
    };
  }
  if (p.includes("assisted")) {
    return {
      title: "Say this tonight",
      action: "Point to each word as you read it aloud. Pause so your child can say the words that repeat.",
      roles: "The grown-up reads this page aloud. Your child joins on the repeated words.",
      example,
      skillKnown: true,
    };
  }
  if (p.includes("child")) {
    return {
      title: "Say this tonight",
      action: "Let your child read first, pointing at each word. Wait a few seconds before you help.",
      roles: "Your child reads this page to you. If your child is stuck, say the word together, then reread the sentence.",
      example,
      skillKnown: true,
    };
  }
  // Unknown purpose: do not name a skill. Give the shared cue.
  return { ...shared, example };
}
