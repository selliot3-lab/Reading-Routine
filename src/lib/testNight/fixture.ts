/**
 * Fixed sample for the staging-only "Test one night" walkthrough.
 *
 * Everything here is an ORIGINAL demo fixture written for this walkthrough.
 * It is not a library book, not a reviewed grown-up story, and not a child's
 * assigned level. The reader is locked to LOCKED_LEVEL for every visitor.
 */
import { coachingFor } from "../coaching";

export const PRETEND_CHILD = "Pat (pretend)";

/** The fixed reader level. It is the same for everyone and is never the pretend child's level. */
export const LOCKED_LEVEL = 4;

export const LOCKED_READER = {
  title: "Demo reader: The pup in the mud",
  sentences: ["The pup dug in the mud.", "The pup dug up a cup.", "The pup sat in the mud."],
};

export const DEMO_STORY = {
  title: "Demo story: A cozy night",
  paragraphs: [
    "Pat had a cozy blanket and a soft lamp. The room was quiet and warm.",
    "Outside, the wind was gentle. It moved the leaves, and the stars came out one by one.",
    "Pat snuggled up next to a grown-up. “Let's read,” said the grown-up. “The night is cozy, and we have time.”",
    "They read about a small fox who waited patiently for the moon to rise. At last, the moon came up, and the fox smiled.",
    "Pat yawned. The lamp glowed. The book was closed, and the night was cozy all the way to morning.",
  ],
  vocab: [
    { word: "cozy", meaning: "warm, comfortable and safe" },
    { word: "patiently", meaning: "waiting calmly without getting upset" },
  ],
  talkQuestion: "Why do you think the fox waited patiently for the moon? When have you had to wait for something good?",
};

/** The exact parent coaching cue for the locked reader. It comes from the real coaching code. */
export function lockedCoaching() {
  return coachingFor({
    hasBook: true,
    bookId: null,
    purpose: "Phonics",
    bookTitle: LOCKED_READER.title,
    bookAction: "send",
  });
}
