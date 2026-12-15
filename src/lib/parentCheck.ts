import { PLACEMENT_CHECKPOINTS, placeFromResults, placementWords } from "./curriculum";

/**
 * The parent-guided check. The grown-up reads the checkpoint words with the child and
 * taps "Got it" or "Not yet". Nothing is recorded, sent or assigned from this module.
 * It uses the existing scope & sequence rule: a child stops after two misses, and the
 * suggested starting point is the checkpoint before the one they missed.
 */
export type Marks = Record<number, boolean[]>;

export const WORDS_PER_CHECKPOINT = 5;

export const STOP_GUIDANCE =
  "Stop here for today. This is not a score, and nothing has been assigned. Practise the words from the level before with your child, then check again on another day, or share the result with a teacher.";

export const COMPLETE_GUIDANCE =
  "Your child got every word in these checks. This is a suggested starting point for a teacher to confirm. Nothing has been assigned.";

/** Two or more misses on a checkpoint means it is not secure yet (the same rule as placeFromResults). */
export function stoppedEarly(marks: boolean[]): boolean {
  return marks.filter((ok) => !ok).length >= 2;
}

export type CheckState =
  | { kind: "next"; level: number; words: string[] }
  | { kind: "stopped"; suggestedLevel: number; guidance: string }
  | { kind: "complete"; suggestedLevel: number; guidance: string };

/** Where the check is, given the marks so far. Marks are only read, never stored. */
export function checkState(marks: Marks): CheckState {
  for (const level of PLACEMENT_CHECKPOINTS) {
    const m = marks[level];
    // Stop as soon as the second miss is marked, even before all five words are read.
    if (m && stoppedEarly(m)) {
      return { kind: "stopped", suggestedLevel: placeFromResults(marks), guidance: STOP_GUIDANCE };
    }
    if (!m || m.length < WORDS_PER_CHECKPOINT) {
      return { kind: "next", level, words: placementWords(level) };
    }
  }
  return { kind: "complete", suggestedLevel: placeFromResults(marks), guidance: COMPLETE_GUIDANCE };
}
