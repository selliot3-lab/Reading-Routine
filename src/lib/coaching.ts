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

export type CoachingInput = {
  hasBook: boolean;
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
